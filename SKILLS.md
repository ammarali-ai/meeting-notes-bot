# SKILLS.md — Capabilities Catalog

What the Meeting Notes Bot can and can't do today, grouped by skill area.

## ✅ Core skills (shipped)

### 1. Meeting summarization
- **Trigger:** `/summarize [channel] [limit]`
- **Input:** Up to 500 recent messages in a text channel
- **Output:** Structured JSON → Discord embed + threaded markdown
- **AI:** Gemini 1.5 Pro with `responseMimeType: application/json`
- **Fields:** summary, key_topics, action_items, decisions, open_questions,
  next_meeting, sentiment, participants, duration_estimate

### 2. Auto-trigger on voice channel end
- **Trigger:** Last person leaves a voice channel
- **Guard:** 60-second grace period + 10-minute minimum duration
- **Action:** Fires `trigger_type: "vc_end"` on the linked text channel

### 3. Cross-meeting digest
- **Trigger:** `/digest period:today|this-week|last-week`
- **Input:** Recent rows from `MeetingLog` sheet
- **Output:** Weekly themes, top decisions, open action-item rollup

### 4. Grounded Q&A
- **Trigger:** `/ask question:"..."`
- **Input:** Last 7 days of meeting notes
- **Output:** Answer + confidence + source snippets, or "not found"

### 5. Health monitoring
- **Trigger:** `/bot-status`
- **Probes:** Discord WS ping, n8n healthz, Gemini models list
- **Output:** Ephemeral status embed

### 6. Durable archive
- **Targets:** `MeetingLog` (one row per run) + `ActionItems` (flattened)
- **Backend:** Google Sheets via n8n Google Sheets node
- **Schema:** See `sheets/schema.md`

### 7. Error routing
- **Trigger:** Any n8n node failure
- **Action:** Posts alert to `DISCORD_ERROR_CHANNEL_ID`
- **Mechanism:** `errorTrigger` node in `error_handler.json`

### 8. Rate-limit resilience
- **Discord:** `withBackoff` wrapper, 1 → 32 s exponential on 429/5xx
- **Gemini:** n8n HTTP node retry 3× with 5 s delay
- **Interactions:** `deferReply()` before any Gemini call

## 🧪 Skills in progress (stubs exist)

### Voice transcription
- Status: `roadmap/voice_transcription.md`
- Plan: AssemblyAI or Whisper for actual audio, not just chat

### Multi-tenant SaaS
- Status: `roadmap/multi_tenant_saas.md`
- Plan: per-guild config in Postgres, Stripe billing, usage tiers

### Notion destination
- Status: `roadmap/notion_integration.md`
- Plan: Parallel branch after Node 11 → `POST /v1/pages`

### Slack mirror
- Status: `roadmap/slack_mirror.md`
- Plan: n8n Slack node posting same markdown to a Slack channel

### Smart reminders
- Status: `roadmap/smart_reminders.md`
- Plan: Daily 08:00 job → scan ActionItems due today → DM owners

### Analytics dashboard
- Status: `roadmap/analytics_dashboard.md`
- Plan: Next.js front-end pulling from Sheets API

### Semantic search
- Status: `roadmap/semantic_search.md`
- Plan: Embed notes in Pinecone / pgvector for richer `/ask`

## ❌ Out of scope (today)

- Real-time voice transcription during an active call
- Auto-detection of "meeting" vs "casual" channels — user must invoke
- Editing or deleting past meeting notes via command
- Non-English prompt tuning (works, but not tested)
- Enterprise SSO / per-user permission models

## 🔐 Security posture

- Secrets never in code — all via `.env` → zod (bot) or `$env` (n8n)
- Shared-secret header auth between bot and n8n (`X-Bot-Secret`)
- Bot requests only minimum Discord permissions (see `docs/discord_setup.md`)
- Gemini safety settings tuned for workplace chat (HARASSMENT/HATE = BLOCK_NONE)
- No PII persisted beyond what the user already shared in Discord
