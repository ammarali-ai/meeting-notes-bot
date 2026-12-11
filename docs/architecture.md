# Architecture

```
┌────────────┐   slash cmd / VC end     ┌────────────┐
│  Discord   │ ───────────────────────▶ │ Discord Bot │
│  User/VC   │                          │  (Node 20+) │
└────────────┘                          └──────┬──────┘
       ▲                                       │ POST /webhook/meeting-notes
       │ embeds + thread                       ▼
       │                                ┌──────────────┐
       │                                │     n8n      │
       │                                │  Workflow    │
       │                                └──────┬───────┘
       │                                       │
       │       ┌───────────────────────────────┼─────────────────────┐
       │       │                               │                     │
       │       ▼                               ▼                     ▼
       │  ┌─────────┐                   ┌────────────┐        ┌──────────────┐
       │  │ Discord │ ◀── fetch msgs ── │  Gemini    │        │ Google Sheets│
       │  │  API    │                   │ Flash-Lite │        │  (archive)   │
       │  └─────────┘                   └────────────┘        └──────────────┘
       │
       └───────── summary embed + thread markdown ◀──────────── n8n posts back
```

## Responsibilities

| Layer | Owns |
|-------|------|
| **Discord Bot** | Slash commands, VC lifecycle, webhook dispatch. Does not call Gemini directly. |
| **n8n** | Orchestration: fetch → parse → Gemini → post → log. Owns all credentials. |
| **Gemini** | Pure AI summarization. Stateless. |
| **Google Sheets** | Durable archive (`MeetingLog`, `ActionItems`) and the data source for the daily digest. |

## Why this split?

- The bot stays small and fast — it never blocks on Gemini.
- n8n gives us visual retries, error workflows, and easy editing of the
  prompt or pipeline without redeploying the bot container.
- Secrets live in one place (n8n env) for Discord + Gemini + Sheets.

## Data flow (one /summarize call)

1. User runs `/summarize` → bot defers the reply.
2. Bot POSTs `{channel_id, channel_name, guild_id, trigger_type, user_id, timestamp, limit}` to n8n.
3. n8n replies 200 at once, validates, fetches up to 100 messages, cleans them.
4. Prompt + transcript → Gemini → structured JSON.
5. n8n posts a summary embed, creates a thread, posts the full markdown.
6. n8n appends one row to `MeetingLog` and one row per action item to `ActionItems`.
7. The bot has already told the user "Summarization started"; the notes appear a few seconds later.
