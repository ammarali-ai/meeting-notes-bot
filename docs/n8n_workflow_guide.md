# n8n Workflow Guide

The three workflow files in `n8n/workflows/` are **generated** by `n8n/build_workflows.py`
from the prompt files in `gemini/prompts/`. Do not edit the JSON by hand: edit the prompt or the
generator, then run `python n8n/build_workflows.py`. A unit test fails if the JSON is stale.

Tested with **n8n 2.50.9** (Node 24). Node versions used: Webhook 2, Code 2, IF 2.2,
HTTP Request 4.2, Google Sheets 4.5, Schedule Trigger 1.2, Error Trigger 1.

## Meeting Notes — Main (`meeting_notes_main.json`)

| # | Node | Type | Role |
|---|------|------|------|
| 1 | Webhook Trigger | Webhook | `POST /webhook/meeting-notes`, header auth on `X-Bot-Secret`, replies 200 at once |
| 2 | Validate Input | Code | Required fields, `trigger_type` is `slash_command` or `vc_end`, numeric IDs, limit capped at 100 |
| 3 | Fetch Discord Messages | HTTP Request | `GET /channels/{id}/messages?limit=…` (Discord returns at most 100), retry 3× / 5 s |
| 4 | Build Transcript | Code | Drops bot and system messages, sorts by time, `[HH:MM] Speaker: text`, keeps the last 100,000 characters, builds the Gemini request from `meeting_summary.txt` |
| 5 | Has Messages? | IF | No human messages → node 16 |
| 6 | Call Gemini | HTTP Request | `generateContent`, key in the `x-goog-api-key` header, JSON response, retry 3× / 5 s |
| 7 | Parse Notes | Code | Parses the JSON, enforces the output schema (safe defaults), builds the embed and the full notes split into ≤ 1,900-character parts |
| 8 | Post Summary | HTTP Request | Summary embed in the channel |
| 9 | Create Thread | HTTP Request | Thread on the summary message |
| 10 | Split Notes | Code | One item per notes part |
| 11 | Post Full Notes | HTTP Request | Each part in the thread |
| 12 | Prepare Log Row | Code | One `MeetingLog` row (keys = sheet headers) |
| 13 | Log to MeetingLog | Google Sheets | Append (service account) |
| 14 | Prepare Action Rows | Code | One `ActionItems` row per action item |
| 15 | Log to ActionItems | Google Sheets | Append (service account) |
| 16 | Nothing To Summarise | Code | Short notice payload |
| 17 | Post Nothing Message | HTTP Request | Posts the notice; Gemini is not called |

## Meeting Notes — Daily Digest (`scheduled_digest.json`)

Schedule (08:00 server time, `GENERIC_TIMEZONE`) → read `MeetingLog` → keep the last 7 days →
Gemini with `weekly_digest.txt` → format one message (≤ 2,000 characters) → post to
`DIGEST_CHANNEL_ID`.

## Meeting Notes — Error Handler (`error_handler.json`)

Error Trigger → format → post to `DISCORD_ERROR_CHANNEL_ID`. The main workflow's settings already
name it as the error workflow. In n8n 2.x an error workflow only runs when it is **published**.

## Setup in n8n

1. Import the three files (Workflows → Import from file).
2. Create two credentials:
   - **Header Auth** named `Bot secret header`: Name `X-Bot-Secret`, Value = `N8N_WEBHOOK_SECRET`.
   - **Google Service Account API** named `Google service account`, and share the spreadsheet
     with the service account's email.
3. Open each imported workflow and pick these credentials on the Webhook and Google Sheets nodes
   (n8n links them by name on import when they exist).
4. Publish **Main**, **Error Handler** and **Daily Digest**.

Discord and Gemini are called with environment variables (`DISCORD_BOT_TOKEN`, `GEMINI_API_KEY`),
so n8n must run with `N8N_BLOCK_ENV_ACCESS_IN_NODE=false` (set in `docker-compose.yml`).

## Testing

`n8n/e2e/run_e2e.mjs` imports the real files into a throwaway n8n, points Discord and Gemini at a
local mock (`DISCORD_API_BASE`, `GEMINI_API_BASE`), and checks 11 behaviours: auth, message fetch,
prompt, embed, thread, notes parts, empty channel, error workflow and digest. The Google Sheets nodes
are disabled in the test copy, so **the Sheets steps are not covered by this test**.

```bash
npm i n8n@2.50.9            # in any folder, needs Node 24+
N8N_BIN=/path/to/node_modules/.bin/n8n node n8n/e2e/run_e2e.mjs
```

## Adding a destination (Notion, Slack, email)

Add the new node after **Prepare Log Row** in `build_workflows.py` (it outputs exactly one item
per run), regenerate, and add a check to the e2e test.
