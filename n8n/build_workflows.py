"""Generate the n8n workflow JSON files from the prompt files in gemini/prompts/.

Run after editing a prompt:  python n8n/build_workflows.py
The prompts are embedded into Code nodes, so the files in gemini/prompts/ stay the single
source of truth (a test in discord-bot/test checks the workflows are up to date).

Targets n8n 2.x (tested with n8n 2.50.9). Node versions: Webhook 2, Code 2, IF 2.2,
HTTP Request 4.2, Google Sheets 4.5, Schedule Trigger 1.2, Error Trigger 1.
"""

from __future__ import annotations

import json
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "n8n" / "workflows"
SUMMARY_PROMPT = (ROOT / "gemini" / "prompts" / "meeting_summary.txt").read_text(encoding="utf-8")
DIGEST_PROMPT = (ROOT / "gemini" / "prompts" / "weekly_digest.txt").read_text(encoding="utf-8")

DISCORD = "($env.DISCORD_API_BASE || 'https://discord.com/api/v10')"
GEMINI_URL = (
    "={{ ($env.GEMINI_API_BASE || 'https://generativelanguage.googleapis.com') + '/v1beta/models/' + "
    "($env.GEMINI_MODEL || 'gemini-3.5-flash-lite') + ':generateContent' }}"
)
RETRY = {"retryOnFail": True, "maxTries": 3, "waitBetweenTries": 5000}


def code(node_id: str, name: str, js: str, pos: list[int]) -> dict:
    return {
        "parameters": {"jsCode": js.strip() + "\n"},
        "id": node_id,
        "name": name,
        "type": "n8n-nodes-base.code",
        "typeVersion": 2,
        "position": pos,
    }


def http(node_id: str, name: str, method: str, url: str, headers: list[tuple[str, str]],
         pos: list[int], body: str | None = None, query: list[tuple[str, str]] | None = None,
         extra: dict | None = None) -> dict:
    params: dict = {"method": method, "url": url, "sendHeaders": True,
                    "headerParameters": {"parameters": [{"name": k, "value": v} for k, v in headers]}}
    if query:
        params["sendQuery"] = True
        params["queryParameters"] = {"parameters": [{"name": k, "value": v} for k, v in query]}
    if body is not None:
        params.update({"sendBody": True, "contentType": "json", "specifyBody": "json", "jsonBody": body})
    params["options"] = {}
    node = {"parameters": params, "id": node_id, "name": name,
            "type": "n8n-nodes-base.httpRequest", "typeVersion": 4.2, "position": pos}
    node.update(extra or {})
    return node


DISCORD_AUTH = [("Authorization", "=Bot {{ $env.DISCORD_BOT_TOKEN }}")]
GEMINI_AUTH = [("x-goog-api-key", "={{ $env.GEMINI_API_KEY }}")]


def sheets_append(node_id: str, name: str, sheet: str, pos: list[int]) -> dict:
    return {
        "parameters": {
            "authentication": "serviceAccount",
            "operation": "append",
            "documentId": {"__rl": True, "mode": "id", "value": "={{ $env.GOOGLE_SHEETS_ID }}"},
            "sheetName": {"__rl": True, "mode": "name", "value": sheet},
            "columns": {"mappingMode": "autoMapInputData", "value": {}, "matchingColumns": [],
                        "schema": []},
            "options": {},
        },
        "id": node_id, "name": name, "type": "n8n-nodes-base.googleSheets", "typeVersion": 4.5,
        "position": pos,
        "credentials": {"googleApi": {"id": "googleServiceAccount", "name": "Google service account"}},
    }


def connect(*pairs: tuple[str, str] | tuple[str, str, int]) -> dict:
    out: dict = {}
    for pair in pairs:
        src, dst = pair[0], pair[1]
        branch = pair[2] if len(pair) > 2 else 0
        outputs = out.setdefault(src, {"main": []})["main"]
        while len(outputs) <= branch:
            outputs.append([])
        outputs[branch].append({"node": dst, "type": "main", "index": 0})
    return out


# ───────────────────────────── Main workflow ─────────────────────────────

VALIDATE_JS = r"""
// Validate the bot's webhook payload. Discord returns at most 100 messages per request,
// so the limit is capped at 100.
const raw = $input.first().json;
const body = raw.body ?? raw;
for (const k of ['channel_id', 'guild_id', 'trigger_type', 'user_id', 'timestamp']) {
  if (!body[k]) throw new Error('Missing field: ' + k);
}
if (!['slash_command', 'vc_end'].includes(body.trigger_type)) {
  throw new Error('Invalid trigger_type: ' + body.trigger_type);
}
for (const k of ['channel_id', 'guild_id']) {
  if (!/^[0-9]{5,25}$/.test(String(body[k]))) throw new Error('Invalid ' + k);
}
const limit = Math.min(100, Math.max(1, parseInt(body.limit, 10) || 100));
return [{ json: {
  channel_id: String(body.channel_id),
  channel_name: String(body.channel_name || body.channel_id).slice(0, 100),
  guild_id: String(body.guild_id),
  trigger_type: body.trigger_type,
  user_id: String(body.user_id),
  requested_at: String(body.timestamp),
  limit,
} }];
"""

BUILD_TRANSCRIPT_JS = r"""
// Turn Discord messages into a transcript and build the Gemini request.
const PROMPT = __PROMPT__;
const MAX_CHARS = 100000; // keep the most recent text if a channel is very long
const meta = $('Validate Input').first().json;
const msgs = $input.all().map((i) => i.json).filter((m) => m && m.author && typeof m.content === 'string');
const clean = msgs
  .filter((m) => !m.author.bot && (m.type === 0 || m.type === 19))
  .map((m) => ({
    speaker: m.author.global_name || m.author.username,
    content: m.content.trim(),
    timestamp: new Date(m.timestamp).toISOString(),
  }))
  .filter((x) => x.content.length > 0)
  .sort((a, b) => a.timestamp.localeCompare(b.timestamp));
let transcript = clean.map((c) => `[${c.timestamp.slice(11, 16)}] ${c.speaker}: ${c.content}`).join('\n');
const truncated = transcript.length > MAX_CHARS;
if (truncated) transcript = transcript.slice(transcript.length - MAX_CHARS);
const participants = [...new Set(clean.map((c) => c.speaker))];
const first = clean[0];
const last = clean[clean.length - 1];
const duration_minutes = first && last
  ? Math.max(1, Math.round((Date.parse(last.timestamp) - Date.parse(first.timestamp)) / 60000))
  : 0;
return [{ json: {
  ...meta,
  participants,
  participant_count: participants.length,
  duration_minutes,
  message_count: clean.length,
  truncated,
  gemini_request: {
    contents: [{ role: 'user', parts: [{ text: PROMPT.replace('{{TRANSCRIPT}}', transcript) }] }],
    generationConfig: { temperature: 0.2, maxOutputTokens: 4096, responseMimeType: 'application/json' },
  },
} }];
"""

NOTHING_JS = r"""
const meta = $('Build Transcript').first().json;
return [{ json: { channel_id: meta.channel_id, payload: {
  content: '📋 No messages to summarise in this channel (bot and system messages are skipped).',
} } }];
"""

PARSE_JS = r"""
// Parse Gemini's JSON, enforce the output schema, and build the Discord messages.
const meta = $('Build Transcript').first().json;
const resp = $input.first().json;
const text = resp?.candidates?.[0]?.content?.parts?.map((p) => p.text || '').join('') || '';
let parsed = null;
try { parsed = JSON.parse(text.replace(/^```(?:json)?\s*|\s*```$/g, '')); } catch (e) { parsed = null; }
const ok = parsed && typeof parsed === 'object' && typeof parsed.summary === 'string';
const arr = (v) => (Array.isArray(v) ? v : []);
const str = (v, d = '') => (typeof v === 'string' && v.trim() ? v.trim() : d);
const PRIORITIES = ['high', 'medium', 'low'];
const SENTIMENTS = ['productive', 'mixed', 'tense', 'unclear'];
const notes = {
  summary: ok ? str(parsed.summary, 'No summary returned.') : 'The AI response could not be read. Please review the channel manually.',
  key_topics: arr(parsed?.key_topics).map((t) => str(t)).filter(Boolean),
  action_items: arr(parsed?.action_items).filter((a) => a && str(a.task)).map((a) => ({
    task: str(a.task),
    owner: str(a.owner, 'TBD'),
    due_date: str(a.due_date, 'No date mentioned'),
    priority: PRIORITIES.includes(a.priority) ? a.priority : 'medium',
  })),
  decisions: arr(parsed?.decisions).filter((d) => d && str(d.decision)).map((d) => ({
    decision: str(d.decision), rationale: str(d.rationale), decided_by: str(d.decided_by),
  })),
  open_questions: arr(parsed?.open_questions).map((q) => str(q)).filter(Boolean),
  next_meeting: str(parsed?.next_meeting) || null,
  sentiment: SENTIMENTS.includes(parsed?.sentiment) ? parsed.sentiment : 'unclear',
  participants: meta.participants,
  duration_estimate: `${meta.duration_minutes} minutes`,
};
const icon = { high: '🔴', medium: '🟡', low: '🟢' };
const cut = (s, n) => (s.length <= n ? s : s.slice(0, n - 1) + '…');
const actionText = notes.action_items.slice(0, 5)
  .map((a) => `• ${a.task} → **${a.owner}** · ${icon[a.priority]} ${a.priority} · ${a.due_date}`).join('\n') || '_None_';
const decisionText = notes.decisions.slice(0, 5).map((d) => `• ${d.decision}`).join('\n') || '_None_';
const date = new Date().toISOString().slice(0, 10);
const summary_payload = { embeds: [{
  title: cut(`📋 Meeting Notes — #${meta.channel_name}`, 256),
  description: cut(notes.summary, 300),
  color: 0x5865f2,
  fields: [
    { name: `🎯 Action Items (${notes.action_items.length})`, value: cut(actionText, 1024) },
    { name: `✅ Decisions (${notes.decisions.length})`, value: cut(decisionText, 1024) },
    { name: '👥 Participants', value: `${meta.participant_count} members`, inline: true },
    { name: '⏱ Duration', value: notes.duration_estimate, inline: true },
  ],
  footer: { text: `Generated by Meeting Notes Bot · ${date}` + (meta.truncated ? ' · long channel: latest messages only' : '') },
  timestamp: new Date().toISOString(),
}] };
const md = [];
md.push(`## 📋 Meeting Notes — #${meta.channel_name}`);
md.push(`**Date:** ${date} | **Duration:** ${notes.duration_estimate} | **Participants:** ${meta.participant_count}`, '');
md.push('### Summary', notes.summary, '');
if (notes.key_topics.length) { md.push('### Key Topics'); notes.key_topics.forEach((t) => md.push(`- ${t}`)); md.push(''); }
if (notes.action_items.length) {
  md.push('### 🎯 Action Items');
  notes.action_items.forEach((a) => md.push(`- ${a.task} — **${a.owner}** · ${icon[a.priority]} ${a.priority} · due ${a.due_date}`));
  md.push('');
}
if (notes.decisions.length) {
  md.push('### ✅ Decisions Made');
  notes.decisions.forEach((d, i) => md.push(`${i + 1}. ${d.decision}${d.rationale ? ` (${d.rationale})` : ''}${d.decided_by ? ` — _${d.decided_by}_` : ''}`));
  md.push('');
}
if (notes.open_questions.length) { md.push('### ❓ Open Questions'); notes.open_questions.forEach((q) => md.push(`- ${q}`)); md.push(''); }
if (notes.next_meeting) md.push('### 📅 Next Meeting', notes.next_meeting);
// Discord allows 2,000 characters per message: split on line breaks into parts of up to 1,900.
const parts = [];
let cur = '';
for (const line of md.join('\n').split('\n')) {
  const piece = line.length > 1900 ? line.slice(0, 1899) + '…' : line;
  if ((cur + '\n' + piece).length > 1900) { parts.push(cur); cur = piece; } else { cur = cur ? cur + '\n' + piece : piece; }
}
if (cur) parts.push(cur);
return [{ json: {
  ...meta,
  gemini_request: undefined,
  meeting_notes: notes,
  ai_output_valid: Boolean(ok),
  tokens_used: resp?.usageMetadata?.totalTokenCount || 0,
  summary_payload,
  notes_parts: parts,
} }];
"""

SPLIT_JS = r"""
const thread = $input.first().json;
const parts = $('Parse Notes').first().json.notes_parts;
return parts.map((content) => ({ json: { thread_id: thread.id, content } }));
"""

LOG_ROW_JS = r"""
// One MeetingLog row. Keys must match the sheet headers created by sheets/setup_script.js.
const n = $('Parse Notes').first().json;
const thread = $('Create Thread').first().json;
const threadUrl = `https://discord.com/channels/${n.guild_id}/${thread.id}`;
return [{ json: {
  'Date (ISO)': n.requested_at,
  'Channel ID': n.channel_id,
  'Channel Name': n.channel_name,
  'Guild ID': n.guild_id,
  'Trigger Type': n.trigger_type,
  'Participant Count': n.participant_count,
  'Duration (mins)': n.duration_minutes,
  'Summary Snippet': n.meeting_notes.summary.slice(0, 150),
  'Action Item Count': n.meeting_notes.action_items.length,
  'Decision Count': n.meeting_notes.decisions.length,
  'Open Question Count': n.meeting_notes.open_questions.length,
  'Gemini Tokens Used': n.tokens_used,
  'Thread URL': threadUrl,
  'Processed At': new Date().toISOString(),
} }];
"""

ACTION_ROWS_JS = r"""
// One ActionItems row per action item (none: the workflow ends here).
const n = $('Parse Notes').first().json;
const thread = $('Create Thread').first().json;
const threadUrl = `https://discord.com/channels/${n.guild_id}/${thread.id}`;
return n.meeting_notes.action_items.map((a) => ({ json: {
  'Date': n.requested_at.slice(0, 10),
  'Channel Name': n.channel_name,
  'Task': a.task,
  'Owner': a.owner,
  'Priority': a.priority,
  'Due Date': a.due_date,
  'Status': 'open',
  'Meeting Thread URL': threadUrl,
} }));
"""


def main_workflow() -> dict:
    channel_messages = "={{ " + DISCORD + " + '/channels/' + $json.channel_id + '/messages' }}"
    nodes = [
        {
            "parameters": {"httpMethod": "POST", "path": "meeting-notes", "authentication": "headerAuth",
                           "responseMode": "onReceived", "options": {}},
            "id": "1", "name": "Webhook Trigger", "type": "n8n-nodes-base.webhook", "typeVersion": 2,
            "position": [0, 300], "webhookId": "5b0c2f9e-6d1a-4c55-9a51-3e6f0d1c2a77",
            "credentials": {"httpHeaderAuth": {"id": "botSecretHeader", "name": "Bot secret header"}},
        },
        code("2", "Validate Input", VALIDATE_JS, [220, 300]),
        http("3", "Fetch Discord Messages", "GET", channel_messages, DISCORD_AUTH, [440, 300],
             query=[("limit", "={{ $json.limit }}")], extra={**RETRY, "alwaysOutputData": True}),
        code("4", "Build Transcript",
             BUILD_TRANSCRIPT_JS.replace("__PROMPT__", json.dumps(SUMMARY_PROMPT)), [660, 300]),
        {
            "parameters": {
                "conditions": {
                    "options": {"caseSensitive": True, "leftValue": "", "typeValidation": "strict",
                                "version": 2},
                    "conditions": [{"id": "has-messages", "leftValue": "={{ $json.message_count }}",
                                    "rightValue": 0, "operator": {"type": "number", "operation": "gt"}}],
                    "combinator": "and",
                },
                "options": {},
            },
            "id": "5", "name": "Has Messages?", "type": "n8n-nodes-base.if", "typeVersion": 2.2,
            "position": [880, 300],
        },
        http("6", "Call Gemini", "POST", GEMINI_URL, GEMINI_AUTH, [1100, 200],
             body="={{ JSON.stringify($json.gemini_request) }}", extra=RETRY),
        code("7", "Parse Notes", PARSE_JS, [1320, 200]),
        http("8", "Post Summary", "POST",
             "={{ " + DISCORD + " + '/channels/' + $json.channel_id + '/messages' }}",
             DISCORD_AUTH, [1540, 200], body="={{ JSON.stringify($json.summary_payload) }}", extra=RETRY),
        http("9", "Create Thread", "POST",
             "={{ " + DISCORD + " + '/channels/' + $('Parse Notes').first().json.channel_id + "
             "'/messages/' + $json.id + '/threads' }}",
             DISCORD_AUTH, [1760, 200],
             body="={{ JSON.stringify({ name: 'Meeting notes ' + new Date().toISOString().slice(0, 10), "
                  "auto_archive_duration: 1440 }) }}", extra=RETRY),
        code("10", "Split Notes", SPLIT_JS, [1980, 200]),
        http("11", "Post Full Notes", "POST",
             "={{ " + DISCORD + " + '/channels/' + $json.thread_id + '/messages' }}",
             DISCORD_AUTH, [2200, 200], body="={{ JSON.stringify({ content: $json.content }) }}",
             extra=RETRY),
        code("12", "Prepare Log Row", LOG_ROW_JS, [2420, 200]),
        sheets_append("13", "Log to MeetingLog", "MeetingLog", [2640, 200]),
        code("14", "Prepare Action Rows", ACTION_ROWS_JS, [2860, 200]),
        sheets_append("15", "Log to ActionItems", "ActionItems", [3080, 200]),
        code("16", "Nothing To Summarise", NOTHING_JS, [1100, 420]),
        http("17", "Post Nothing Message", "POST",
             "={{ " + DISCORD + " + '/channels/' + $json.channel_id + '/messages' }}",
             DISCORD_AUTH, [1320, 420], body="={{ JSON.stringify($json.payload) }}", extra=RETRY),
    ]
    connections = connect(
        ("Webhook Trigger", "Validate Input"),
        ("Validate Input", "Fetch Discord Messages"),
        ("Fetch Discord Messages", "Build Transcript"),
        ("Build Transcript", "Has Messages?"),
        ("Has Messages?", "Call Gemini", 0),
        ("Has Messages?", "Nothing To Summarise", 1),
        ("Call Gemini", "Parse Notes"),
        ("Parse Notes", "Post Summary"),
        ("Post Summary", "Create Thread"),
        ("Create Thread", "Split Notes"),
        ("Split Notes", "Post Full Notes"),
        ("Post Full Notes", "Prepare Log Row"),
        ("Prepare Log Row", "Log to MeetingLog"),
        ("Log to MeetingLog", "Prepare Action Rows"),
        ("Prepare Action Rows", "Log to ActionItems"),
        ("Nothing To Summarise", "Post Nothing Message"),
    )
    return {"name": "Meeting Notes — Main", "nodes": nodes, "connections": connections,
            "settings": {"executionOrder": "v1", "errorWorkflow": "meetingNotesErrors"}, "active": False,
            "id": "meetingNotesMain", "tags": []}


# ───────────────────────────── Daily digest ─────────────────────────────

DIGEST_BUILD_JS = r"""
// Keep MeetingLog rows from the last 7 days and build the Gemini digest request.
const PROMPT = __PROMPT__;
const cutoff = Date.now() - 7 * 24 * 60 * 60 * 1000;
const rows = $input.all().map((i) => i.json).filter((r) => Date.parse(r['Date (ISO)']) >= cutoff);
const notes = rows.map((r) => ({
  date: r['Date (ISO)'], channel: r['Channel Name'], summary: r['Summary Snippet'],
  action_items: r['Action Item Count'], decisions: r['Decision Count'], open_questions: r['Open Question Count'],
}));
return [{ json: {
  meeting_count: notes.length,
  gemini_request: {
    contents: [{ role: 'user', parts: [{ text: PROMPT.replace('{{NOTES_ARRAY}}', JSON.stringify(notes, null, 2)) }] }],
    generationConfig: { temperature: 0.2, maxOutputTokens: 4096, responseMimeType: 'application/json' },
  },
} }];
"""

DIGEST_FORMAT_JS = r"""
// Turn the digest JSON into one readable Discord message (max 2,000 characters).
const resp = $input.first().json;
const text = resp?.candidates?.[0]?.content?.parts?.map((p) => p.text || '').join('') || '';
let d = null;
try { d = JSON.parse(text.replace(/^```(?:json)?\s*|\s*```$/g, '')); } catch (e) { d = null; }
const count = $('Build Digest Request').first().json.meeting_count;
const lines = ['🗞 **Weekly Digest**'];
if (!d) {
  lines.push('The AI response could not be read, so no digest was generated this time.');
} else {
  lines.push(`_${count} meeting(s) logged in the last 7 days._`, '', d.highlights || '');
  const sec = (title, items, fmt) => { if (Array.isArray(items) && items.length) { lines.push('', `**${title}**`); items.slice(0, 8).forEach((x) => lines.push('• ' + fmt(x))); } };
  sec('Themes', d.themes, (t) => `${t.theme}: ${t.context || ''}`);
  sec('Top decisions', d.top_decisions, (x) => String(x));
  sec('Open action items', d.open_action_items, (a) => `${a.task} → ${a.owner || 'TBD'} (${a.priority || 'medium'})`);
  sec('Blockers', d.blockers, (x) => String(x));
}
let content = lines.join('\n');
if (content.length > 2000) content = content.slice(0, 1999) + '…';
return [{ json: { payload: { content } } }];
"""


def digest_workflow() -> dict:
    nodes = [
        {
            "parameters": {"rule": {"interval": [{"field": "days", "triggerAtHour": 8}]}},
            "id": "1", "name": "Daily 08:00 Trigger", "type": "n8n-nodes-base.scheduleTrigger",
            "typeVersion": 1.2, "position": [0, 300],
        },
        {
            "parameters": {
                "authentication": "serviceAccount",
                "documentId": {"__rl": True, "mode": "id", "value": "={{ $env.GOOGLE_SHEETS_ID }}"},
                "sheetName": {"__rl": True, "mode": "name", "value": "MeetingLog"},
                "options": {},
            },
            "id": "2", "name": "Read MeetingLog", "type": "n8n-nodes-base.googleSheets",
            "typeVersion": 4.5, "position": [220, 300], "alwaysOutputData": True,
            "credentials": {"googleApi": {"id": "googleServiceAccount", "name": "Google service account"}},
        },
        code("3", "Build Digest Request", DIGEST_BUILD_JS.replace("__PROMPT__", json.dumps(DIGEST_PROMPT)),
             [440, 300]),
        http("4", "Call Gemini", "POST", GEMINI_URL, GEMINI_AUTH, [660, 300],
             body="={{ JSON.stringify($json.gemini_request) }}", extra=RETRY),
        code("5", "Format Digest", DIGEST_FORMAT_JS, [880, 300]),
        http("6", "Post Digest", "POST",
             "={{ " + DISCORD + " + '/channels/' + $env.DIGEST_CHANNEL_ID + '/messages' }}",
             DISCORD_AUTH, [1100, 300], body="={{ JSON.stringify($json.payload) }}", extra=RETRY),
    ]
    connections = connect(
        ("Daily 08:00 Trigger", "Read MeetingLog"),
        ("Read MeetingLog", "Build Digest Request"),
        ("Build Digest Request", "Call Gemini"),
        ("Call Gemini", "Format Digest"),
        ("Format Digest", "Post Digest"),
    )
    return {"name": "Meeting Notes — Daily Digest", "nodes": nodes, "connections": connections,
            "settings": {"executionOrder": "v1"}, "active": False, "id": "meetingNotesDigest", "tags": []}


# ───────────────────────────── Error handler ─────────────────────────────

ERROR_JS = r"""
const e = $input.first().json;
let content = `🚨 **n8n workflow error**\n**Workflow:** ${e.workflow?.name ?? 'unknown'}\n` +
  `**Node:** ${e.execution?.lastNodeExecuted ?? 'unknown'}\n**Error:** ${e.execution?.error?.message ?? 'unknown'}`;
if (content.length > 2000) content = content.slice(0, 1999) + '…';
return [{ json: { payload: { content } } }];
"""


def error_workflow() -> dict:
    nodes = [
        {"parameters": {}, "id": "1", "name": "Error Trigger", "type": "n8n-nodes-base.errorTrigger",
         "typeVersion": 1, "position": [0, 300]},
        code("2", "Format Error", ERROR_JS, [220, 300]),
        http("3", "Notify Discord", "POST",
             "={{ " + DISCORD + " + '/channels/' + $env.DISCORD_ERROR_CHANNEL_ID + '/messages' }}",
             DISCORD_AUTH, [440, 300], body="={{ JSON.stringify($json.payload) }}"),
    ]
    connections = connect(("Error Trigger", "Format Error"), ("Format Error", "Notify Discord"))
    return {"name": "Meeting Notes — Error Handler", "nodes": nodes, "connections": connections,
            "settings": {"executionOrder": "v1"}, "active": False, "id": "meetingNotesErrors", "tags": []}


def render() -> dict[str, str]:
    return {
        "meeting_notes_main.json": json.dumps(main_workflow(), indent=2, ensure_ascii=False) + "\n",
        "scheduled_digest.json": json.dumps(digest_workflow(), indent=2, ensure_ascii=False) + "\n",
        "error_handler.json": json.dumps(error_workflow(), indent=2, ensure_ascii=False) + "\n",
    }


if __name__ == "__main__":
    for name, text in render().items():
        (OUT / name).write_text(text, encoding="utf-8")
        print("wrote", OUT / name)
