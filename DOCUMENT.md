# DOCUMENT.md — Full Project Documentation

Master reference for every file and component in this repository.

## Table of contents

1. [Executive summary](#executive-summary)
2. [Tech stack](#tech-stack)
3. [Repository layout](#repository-layout)
4. [Component deep-dive](#component-deep-dive)
5. [Data models](#data-models)
6. [End-to-end flow](#end-to-end-flow)
7. [Operations](#operations)
8. [Reliability & rate limits](#reliability--rate-limits)
9. [Testing checklist](#testing-checklist)
10. [Roadmap](#roadmap)

---

## Executive summary

The AI Meeting Notes Bot converts Discord chat transcripts into structured
meeting notes using Google Gemini, orchestrated through self-hosted
n8n. It supports manual (slash command) and automatic (voice-channel end)
triggers, posts formatted embeds back to Discord, and archives everything
to Google Sheets. A daily digest workflow rolls up the last 7 days.

## Tech stack

| Layer | Tool | Version |
|-------|------|---------|
| Orchestration | n8n | 2.x (tested with 2.50.9, Docker) |
| Bot runtime | Node.js + TypeScript | 20 / 5 |
| Discord client | discord.js | 14.15 |
| HTTP client | axios | 1.7 |
| Env validation | zod | 3.23 |
| Logging | winston | 3.13 |
| LLM | Gemini | `gemini-3.5-flash-lite` |
| Archive | Google Sheets | via n8n node |
| Container | Docker + Compose | 24+ / 2.20+ |

## Repository layout

```
meeting-notes-bot/
├── CLAUDE.md                 AI pair-programmer ground rules
├── DOCUMENT.md               ← you are here
├── SKILLS.md                 Capabilities catalog
├── README.md                 Quickstart
├── .env.example              Full environment variable reference
├── docker-compose.yml        2-service stack (n8n, bot)
├── project.json              Machine-readable project manifest
│
├── n8n/
│   ├── workflows/
│   │   ├── meeting_notes_main.json   17-node main pipeline (generated)
│   │   ├── scheduled_digest.json     Daily 08:00 roll-up
│   │   └── error_handler.json        Error trigger → Discord alert
│   ├── credentials/credentials_template.json
│   └── README_n8n.md
│
├── discord-bot/
│   ├── package.json           discord.js 14, zod, winston, axios
│   ├── tsconfig.json          strict mode
│   ├── Dockerfile             multi-stage build
│   └── src/
│       ├── index.ts           Bot bootstrap + intents
│       ├── commands/          summarize, status, help
│       ├── events/            ready, interactionCreate, voiceStateUpdate
│       ├── services/          messageCollector, transcriptParser,
│       │                      embedBuilder, webhookSender
│       └── utils/             config (zod), logger (winston), rateLimiter
│
├── gemini/
│   ├── prompts/
│   │   ├── meeting_summary.txt
│   │   ├── action_items.txt
│   │   ├── weekly_digest.txt
│   │   └── follow_up_questions.txt
│   └── schemas/
│       └── meeting_output_schema.json
│
├── sheets/
│   ├── setup_script.js        Apps Script to bootstrap the spreadsheet
│   └── schema.md              Column definitions
│
├── docs/
│   ├── architecture.md
│   ├── n8n_workflow_guide.md
│   ├── discord_setup.md
│   └── gemini_prompts.md
│
└── roadmap/                   Future-work stubs with TODO comments
    ├── voice_transcription.md
    ├── multi_tenant_saas.md
    ├── notion_integration.md
    ├── slack_mirror.md
    ├── smart_reminders.md
    ├── analytics_dashboard.md
    └── semantic_search.md
```

## Component deep-dive

### Discord Bot (`discord-bot/`)

- **`utils/config.ts`** — zod-validated env. Fails fast if anything is missing.
- **`utils/logger.ts`** — Winston, pretty in dev / JSON in prod.
- **`utils/rateLimiter.ts`** — exponential backoff wrapper, 1 → 32 s.
- **`services/webhookSender.ts`** — axios POST with `X-Bot-Secret` header.
- **`services/messageCollector.ts`** — paginates channel history through discord.js.
- **`services/transcriptParser.ts`** — filters bots, sorts, formats `[HH:MM] Speaker: text`.
- **`services/embedBuilder.ts`** — produces the summary embed + full markdown body.
- **`commands/*.ts`** — each command exports `data` (builder) and `execute`.
- **`events/ready.ts`** — sets presence, bulk-registers slash commands via REST.
- **`events/interactionCreate.ts`** — routes to command registry with error safety net.
- **`events/voiceStateUpdate.ts`** — per-channel state machine for VC auto-trigger.
- **`index.ts`** — wires everything, logs in, registers crash guards.

### n8n (`n8n/workflows/`)

See [`docs/n8n_workflow_guide.md`](docs/n8n_workflow_guide.md) for node-by-node detail.

- `meeting_notes_main.json` — 13 nodes end to end.
- `scheduled_digest.json` — daily cron → reads MeetingLog → digest prompt → Discord post.
- `error_handler.json` — attaches via each workflow's **Settings → Error Workflow**.

### Gemini (`gemini/`)

Prompts are plain-text files so they can be version-controlled and diffed
independently. The main workflow inlines a compact version of
`meeting_summary.txt` — long prompts can be swapped in via n8n's expression editor.
`meeting_output_schema.json` is the contract for Gemini's structured JSON.

### Sheets (`sheets/`)

- `setup_script.js` — one-time Google Apps Script bootstrapper (headers,
  validation, banding).
- `schema.md` — human reference for column meanings.

## Data models

### Webhook payload (bot → n8n)

```ts
{
  channel_id: string;     // Discord snowflake
  guild_id: string;
  channel_name?: string; // shown in the notes title
  trigger_type: "slash_command" | "vc_end";
  user_id: string;
  timestamp: string;      // ISO-8601
  limit?: number;         // Max messages to summarize (capped at 100)
}
```

### Gemini output (n8n → Discord)

See `gemini/schemas/meeting_output_schema.json`. Mirrored as
`MeetingNotes` in `discord-bot/src/services/embedBuilder.ts`.

## End-to-end flow

See [`docs/architecture.md`](docs/architecture.md) for the full diagram.

Summary: **Discord → bot → n8n webhook → Discord API (fetch) → transcript
cleaner → Gemini → Discord post + thread + Sheets append.**

## Operations

| Task | Command |
|------|---------|
| Start stack | `docker-compose up -d` |
| Rebuild bot | `docker-compose build discord-bot && docker-compose up -d discord-bot` |
| Bot logs | `docker-compose logs -f discord-bot` |
| n8n logs | `docker-compose logs -f n8n` |
| Open n8n UI | http://localhost:5678 |
| Test webhook | `curl -X POST $N8N_WEBHOOK_URL -H "X-Bot-Secret: $N8N_WEBHOOK_SECRET" -H "Content-Type: application/json" -d '{"channel_id":"123","guild_id":"456","trigger_type":"slash_command","user_id":"789","timestamp":"2026-04-11T10:00:00Z"}'` |

## Reliability & rate limits

| Service | Limit | Mitigation |
|---------|-------|------------|
| Discord REST | 50 req/s | `withBackoff` wrapper, 1→32 s exponential |
| Discord interactions | 3 s response window | `deferReply()` immediately |
| Gemini | Free-tier limits vary by model; see Google's rate-limit page | n8n HTTP node retry 3× @ 5 s |
| Sheets API | Per-project quota | One MeetingLog append + one ActionItems append per meeting |

Failure recovery:

- n8n **Error Workflow** posts to `DISCORD_ERROR_CHANNEL_ID` with workflow + node name.
- The Parse Notes node has a JSON-parse fallback that emits a "manual review" placeholder rather than crashing.
- Discord interactions fail soft with an ephemeral error message.

## Testing checklist

1. `/help` renders an ephemeral embed.
2. `/bot-status` reports all three services green.
3. `/summarize` in a channel with ≥10 real messages produces a summary + thread.
4. `/summarize limit:50` respects the limit parameter.
5. The daily digest posts a roll-up to `DIGEST_CHANNEL_ID` at 08:00.
6. A channel with only bot messages gets a short "nothing to summarise" notice.
7. Joining + leaving a VC that lasts < 10 minutes does NOT trigger notes.
8. A VC that lasts > 10 minutes and empties auto-triggers after 60 s.
9. Passing an invalid `X-Bot-Secret` to the webhook returns 403 from n8n (checked by the e2e test).
10. Killing the n8n container and running `/summarize` produces a clean
    user-visible error message, not a crash.

## Roadmap

Placeholder files under `roadmap/`:

- Voice transcription (AssemblyAI / Whisper)
- Multi-tenant SaaS mode (Postgres + Stripe)
- Notion integration
- Slack mirror
- Smart reminders (daily DM for due action items)
- Analytics dashboard (Next.js)
- Semantic search over meeting notes (Pinecone / pgvector)
- `/ask` (questions over past notes) and on-demand `/digest`: removed from v1 on 11 Dec 2026
  because they were never wired to a workflow; planned for a later version
