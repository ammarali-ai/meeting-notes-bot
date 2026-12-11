# 🤖 AI Meeting Notes Bot

> An intelligent Discord bot that listens to meeting channels, calls Google
> Gemini via n8n, and posts beautifully formatted meeting notes —
> summary, action items, decisions, owners — back into Discord as a threaded
> embed, while logging everything to Google Sheets.

**Stack:** n8n · Discord.js v14 · Google Gemini · Google Sheets · Docker

---

## ✨ Features

- `/summarize` — generate notes from any channel's recent messages
- `/digest` — roll up meetings across today / this week / last week
- `/ask` — natural-language Q&A over the last 7 days of meetings
- `/bot-status` — health probes for Discord, n8n, Gemini
- **Auto-trigger:** summarizes when everyone leaves a VC lasting > 10 min
- Archives every run to a Google Sheet (MeetingLog + ActionItems)
- Daily 08:00 weekly-digest workflow with cross-meeting themes

---

## 📋 Prerequisites

| Tool | Version |
|------|---------|
| Docker + Docker Compose | 24+ |
| Node.js (dev) | 20+ |
| A Discord application + bot | — |
| Google Gemini API key | From [Google AI Studio](https://aistudio.google.com/) |
| Google service account or OAuth | For Sheets access |

---

## 🚀 Setup (step by step)

1. **Clone the repo**
   ```bash
   git clone <your-remote>/meeting-notes-bot.git
   cd meeting-notes-bot
   ```

2. **Create a Discord application**
   - https://discord.com/developers/applications → New Application
   - Bot tab → Reset Token → copy into `DISCORD_BOT_TOKEN`
   - OAuth2 → copy Application ID into `DISCORD_CLIENT_ID`

3. **Enable intents**
   On the Bot tab, enable **MESSAGE CONTENT INTENT** and **SERVER MEMBERS**;
   voice-state events are included in the default Guilds intent.

4. **Get a Gemini API key**
   https://aistudio.google.com/ → **Get API Key** → paste into `GEMINI_API_KEY`.

5. **Create the Google Sheet**
   - New Sheet → copy Sheet ID from URL into `GOOGLE_SHEETS_ID`.
   - `Extensions → Apps Script` → paste `sheets/setup_script.js` → run `setupSheets`.
   - Share the sheet with your service account email.

6. **Configure environment**
   ```bash
   cp .env.example .env
   # Fill in every value
   ```

7. **Start the stack**
   ```bash
   docker-compose up -d
   ```
   n8n UI: http://localhost:5678 (basic auth admin / $N8N_ADMIN_PASSWORD)

8. **Import n8n workflows**
   In the n8n UI, import the three files under `n8n/workflows/`, wire the
   error handler via `Settings → Error Workflow`, and activate all three.

9. **Invite the bot to your server**
   Use the OAuth2 URL generator. Scopes: `bot`, `applications.commands`.
   Permissions: `Send Messages`, `Embed Links`, `Read Message History`,
   `Create Public Threads`, `Send Messages in Threads`, `Connect` (for VC).

10. **Test**
    Type `/summarize` in any channel with recent messages. A summary embed
    plus a threaded full markdown note should appear within ~10 seconds.

---

## 🎮 Slash command reference

| Command | Options | Description |
|---------|---------|-------------|
| `/summarize` | `[channel]` `[limit]` | Generate notes for the current or chosen channel. |
| `/digest` | `period: today\|this-week\|last-week` | Cross-meeting digest. |
| `/ask` | `question` | Ask about the last 7 days of meetings. |
| `/bot-status` | — | Health check for Discord, n8n, Gemini. |
| `/help` | — | Show this table inside Discord. |

---

## 🗺 n8n workflow map (Main)

```
Webhook Trigger ─▶ Validate Input ─▶ Fetch Discord Messages
      │
      ▼
Parse Transcript ─▶ Chunk-if-Long ─▶ Call Gemini
      │
      ▼
Parse Gemini ─▶ Build Embed ─▶ Post Summary ─▶ Create Thread
      │
      ▼
Post Full Notes ─▶ Log to Google Sheets ─▶ ✅ Confirmation
```

Full node-by-node breakdown in [`docs/n8n_workflow_guide.md`](docs/n8n_workflow_guide.md).

---

## 🆘 Troubleshooting

| Problem | Fix |
|---------|-----|
| `Invalid environment configuration` on boot | A `.env` value is missing — check zod error block in logs. |
| Slash commands don't appear | Ensure `DISCORD_GUILD_ID` is set (guild commands register instantly; global takes up to 1 h). |
| n8n webhook 401 | `X-Bot-Secret` header doesn't match `N8N_WEBHOOK_SECRET`. |
| Gemini returns 429 | You hit free-tier limits (60 rpm); workflow will retry 3× with 5 s backoff. |
| Sheets append fails | Service account email not shared on the sheet. |

---

## ❓ FAQ

1. **How much data does Gemini see?** Only the cleaned transcript text.
2. **Does the bot record voice audio?** No — text chat only for v1. Voice transcription is in the roadmap.
3. **Which Gemini model does it use?** `gemini-3.5-flash-lite` by default (free tier, no billing). Set `GEMINI_MODEL` to use another current model. Google retired the Gemini 1.5 models in 2025.
4. **Is Redis required?** No — included only for future deduplication.
5. **How do I change the prompt?** Edit `gemini/prompts/meeting_summary.txt` and update the Call Gemini node.
6. **Can it post to Slack/Notion?** Roadmap — see `roadmap/`.
7. **Per-server config?** Single-tenant today; multi-tenant SaaS in the roadmap.
8. **How large can a meeting be?** The workflow chunks > 25 000 chars automatically; practical upper bound is ~500 messages.

---

## 📁 Project layout

See [`DOCUMENT.md`](DOCUMENT.md) for the full file-by-file map.

## 📜 License

MIT.
