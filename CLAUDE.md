# CLAUDE.md

Guidance for Claude Code (or any AI pair-programmer) working in this repo.

## Project snapshot

AI Meeting Notes Bot — a three-tier system that turns Discord channel chat
into structured AI-generated meeting notes:

1. **discord-bot/** — TypeScript Discord.js v14 bot. Dispatches webhooks.
2. **n8n/** — Orchestrates Fetch → Gemini → Post back → Log.
3. **gemini/** — Prompt templates + JSON schema used by the n8n HTTP node.

## Project status and honesty rules

- As of December 2026: 10 bot unit tests and 11 end-to-end n8n checks (mock Discord and Gemini)
  pass. The bot has **not yet been run against real Discord and Gemini**, and summary quality has
  not been measured. Never describe it as "live", "working in production" or "fully tested".
- Keep the AI-use section in the README and reports, and keep the "not yet run live" line in the
  status table and abstracts. Polishing must never soften these.
- Dependencies: Node 20+ packages are pinned in `discord-bot/package.json` / `package-lock.json`;
  n8n runs from `docker-compose.yml`. There is no Python code, so there is no `requirements.txt`.

## Ground rules when editing

- **Do not move secrets into code.** Every credential flows through `.env`
  → `zod`-validated `config.ts` (bot) or `$env` (n8n nodes).
- **The bot never calls Gemini directly.** All AI calls go through n8n so
  prompts can be iterated without redeploying containers.
- **Prompts live in `gemini/prompts/`.** If you edit one, also update the
  matching inline prompt in `n8n/workflows/meeting_notes_main.json` (Node 6
  `Call Gemini`). Keep them in sync.
- **Output schema is the contract.** `gemini/schemas/meeting_output_schema.json`
  is mirrored by the `MeetingNotes` TypeScript interface in
  `discord-bot/src/services/embedBuilder.ts`. Change both together.
- **Logger over console.** Import `logger` from `utils/logger.ts`; never
  `console.log` in committed code.
- **Rate limits:** wrap every Discord API call in `withBackoff` from
  `utils/rateLimiter.ts`. Gemini retry is handled by n8n's HTTP node retry
  option (3×, 5 s).
- **No `any`.** tsconfig has `strict: true`; keep it that way.

## Key files to know

| Concern | File |
|---------|------|
| Env validation | `discord-bot/src/utils/config.ts` |
| Bot entry point | `discord-bot/src/index.ts` |
| Command registry | `discord-bot/src/commands/index.ts` |
| VC auto-trigger | `discord-bot/src/events/voiceStateUpdate.ts` |
| Transcript → string | `discord-bot/src/services/transcriptParser.ts` |
| Embed rendering | `discord-bot/src/services/embedBuilder.ts` |
| n8n main workflow | `n8n/workflows/meeting_notes_main.json` |
| Gemini response schema | `gemini/schemas/meeting_output_schema.json` |
| Sheets bootstrap | `sheets/setup_script.js` |

## Typical changes

- **New slash command** → add `commands/<name>.ts`, export `data` + `execute`,
  register it in `commands/index.ts`. No REST call needed — `ready.ts`
  auto-re-registers.
- **Change summary style** → edit `gemini/prompts/meeting_summary.txt` AND
  the inline prompt text in n8n Node 6. Update schema if fields change.
- **New destination (Notion, Slack)** → add an HTTP Request node in parallel
  to Node 11 in `meeting_notes_main.json`. Document in `docs/n8n_workflow_guide.md`.
- **New Sheets column** → update `sheets/setup_script.js`, `sheets/schema.md`,
  and n8n Node 12's append range.

## Testing quickly

```bash
# Bot only (assumes n8n already running somewhere)
cd discord-bot
cp .env.example .env  # fill values
npm install
npm run dev
```

Type `/help` in Discord. If the bot responds, commands are registered.

## Do NOT

- Commit `.env` or any token.
- Skip zod validation — if a new env var is introduced, add it to `EnvSchema`.
- Call `interaction.reply()` after a Gemini call — you will blow past the
  3-second window. Always `deferReply()` first.
- Add `console.log` in committed source.
- Introduce `--no-verify`, `--force`, or other bypass flags without user consent.
