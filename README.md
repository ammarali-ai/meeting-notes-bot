# AI Meeting Notes Bot

A Discord bot that turns a channel's recent chat into structured meeting notes. You type
`/summarize`, or a voice meeting ends. n8n fetches the messages, asks Google Gemini for a summary,
action items, decisions and open questions, and posts the result back to Discord as an embed and
a thread. Every run is logged to Google Sheets, and a daily digest rolls up the last 7 days.

**Stack:** Discord.js 14 (TypeScript) · n8n 2.x · Google Gemini (free tier) · Google Sheets · Docker

## Project status (11 December 2026)

| Item | Status |
|---|---|
| Bot unit tests | **10 of 10 pass** (`npm test`) |
| n8n workflows, end-to-end in a real n8n 2.50.9 with mock Discord and Gemini | **11 of 11 checks pass** (`n8n/e2e/run_e2e.mjs`) |
| Google Sheets logging | Not covered by the automated tests (needs a real Google account) |
| Run against real Discord and Gemini | **Not yet done.** Needs a bot token and a free Gemini key |
| Measured summary quality | None claimed; not measured |

**What changed on 11 December 2026:** the original n8n workflows (April 2026) could not run as
written. Their JSON bodies were ignored by n8n, they used the retired Function node, the "chunk
if long" step did not split anything, and the retry setting was in the wrong place. All three
workflows were rewritten, generated from the prompt files, and tested end to end. `/ask` and
on-demand `/digest` were removed, because they were never connected to a workflow. The scheduled
daily digest remains. Full write-up: [docs/PROJECT_REPORT.md](docs/PROJECT_REPORT.md).

## Features

- `/summarize [channel] [limit]`: notes from up to the last 100 messages (Discord's limit per request)
- **Voice auto-trigger:** when the last person leaves a voice channel after a meeting of 10+ minutes,
  notes are generated from that channel's text chat (60-second grace period)
- Summary embed in the channel, plus the full notes in a thread (split into Discord-sized parts)
- Google Sheets archive: `MeetingLog` (one row per run) and `ActionItems` (one row per action item)
- Daily digest at 08:00 (n8n server time) to a digest channel
- `/bot-status` health check (Discord, n8n, Gemini) and `/help`
- Error workflow: any n8n failure is posted to an error channel

The bot only reads **text** messages. It does not record or transcribe voice.

## How it works

```
Discord ──/summarize──▶ Bot ──POST /webhook/meeting-notes (X-Bot-Secret)──▶ n8n
                                                                            │
   Validate → Fetch messages (Discord API) → Build transcript → Has messages? ─no─▶ post notice
                                                                            │yes
   Call Gemini (key in header, JSON output) → Parse + check schema → Post embed
   → Create thread → Post full notes → Log MeetingLog → Log ActionItems
```

Node-by-node details: [docs/n8n_workflow_guide.md](docs/n8n_workflow_guide.md).

## Setup (step by step)

You need Docker, a Discord application, a free Gemini API key and a Google service account.

1. **Get the code**
   ```bash
   git clone https://github.com/ammarali-ai/meeting-notes-bot.git
   cd meeting-notes-bot
   copy .env.example .env      # Windows (cp on macOS/Linux), then fill in the values
   ```
2. **Discord:** at https://discord.com/developers/applications create an application. On the Bot tab,
   reset the token (`DISCORD_BOT_TOKEN`) and turn on **Message Content Intent**. Copy the Application
   ID (`DISCORD_CLIENT_ID`) and your server ID (`DISCORD_GUILD_ID`). Create two channels for errors and
   the digest and copy their IDs.
3. **Gemini:** at https://aistudio.google.com/ get an API key (`GEMINI_API_KEY`). The free tier is fine
   for a demo, but Google may use free-tier prompts to improve its products, so don't send private or
   client conversations through it.
4. **Google Sheet:** create a sheet and copy its ID into `GOOGLE_SHEETS_ID`. In Extensions → Apps Script,
   paste `sheets/setup_script.js` and run `setupSheets` (it creates `MeetingLog` and `ActionItems`).
   Share the sheet with your service account's email.
5. **Start:** `docker compose up -d`. n8n opens at http://localhost:5678; create the owner account on
   first visit.
6. **n8n:** import the three files in `n8n/workflows/`, create the two credentials (Header Auth
   `Bot secret header` and Google service account), and publish all three workflows. Steps:
   [docs/n8n_workflow_guide.md](docs/n8n_workflow_guide.md#setup-in-n8n).
7. **Invite the bot** with the OAuth2 URL generator (scopes `bot`, `applications.commands`;
   permissions Send Messages, Embed Links, Read Message History, Create Public Threads,
   Send Messages in Threads).
8. **Test:** type `/summarize` in a channel with a few messages. The notes should appear within
   seconds.

## Which approach is best, and why

The bot has not been run against real Discord and Gemini yet, so there is **no measured comparison**
of approaches. These are design decisions, each with its reason:

| Question | Options considered | Chosen | Why |
|---|---|---|---|
| Where the AI logic lives | Inside the bot code, or in an n8n workflow | **n8n** | Prompts and steps can be changed in the n8n editor without rebuilding the bot, and every run is visible in n8n's execution log. |
| LLM | Gemini Flash-Lite (free tier), GPT-4o (paid), a local open model | **Gemini Flash-Lite** | Free, fast and supports JSON output, which keeps the notes in a fixed format. The model name is one setting (`GEMINI_MODEL`). |
| Input | Voice recording + speech-to-text, or text chat | **Text chat only** | No recording consent issues and no transcription cost. Voice is a possible later step. |
| Archive | Database, or Google Sheets | **Google Sheets** | Free and readable by non-technical team members. |

What would change the choice: if summaries from Flash-Lite turn out weak in a real test, the next
model to try is a larger Gemini model, then GPT-4o.

## Requirements

- Docker (for n8n), Node.js 20 or newer (for the bot), a Discord application, a free Gemini API
  key and a Google service account.
- Bot packages are pinned in `discord-bot/package.json` and `package-lock.json`
  (`npm ci` installs the exact versions). This project has no Python code.

## Tests

```bash
cd discord-bot && npm install && npm test     # 10 unit tests, no keys needed
npm run lint                                  # TypeScript strict type check
```

End-to-end (imports the real workflows into a throwaway n8n with mock Discord and Gemini):

```bash
npm i n8n@2.50.9                              # in any folder; needs Node 24+
N8N_BIN=/path/to/node_modules/.bin/n8n node n8n/e2e/run_e2e.mjs
```

## Troubleshooting

| Problem | Fix |
|---|---|
| `Invalid environment configuration` on boot | A `.env` value is missing; the log lists which one. |
| Slash commands don't appear | Set `DISCORD_GUILD_ID` (guild commands appear at once; global ones can take up to an hour). |
| Webhook returns 403 | `X-Bot-Secret` doesn't match the `Bot secret header` credential in n8n. |
| Webhook returns 404 | The Main workflow isn't published. |
| Workflow error mentions `$env` | n8n must run with `N8N_BLOCK_ENV_ACCESS_IN_NODE=false` (set in `docker-compose.yml`). |
| Gemini returns 429 | Free-tier rate limit; n8n retries 3 times, 5 seconds apart. |
| Sheets append fails | The sheet isn't shared with the service account's email. |

## Use of AI tools

The April 2026 scaffold was built with AI coding assistance (see `CLAUDE.md`). On 11 December 2026,
Claude (acting as AdlNexa's CTO assistant) rewrote the n8n workflows, wrote the generator, the unit
tests and the end-to-end test, removed the two unconnected commands, and updated these docs.
The author is responsible for the project and should be able to explain each part.

## Project layout

See [DOCUMENT.md](DOCUMENT.md) for the file-by-file map.

## License

MIT.
