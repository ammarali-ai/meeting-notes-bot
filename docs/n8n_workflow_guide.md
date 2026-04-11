# n8n Workflow Guide — Meeting Notes Main

Node-by-node reference for `n8n/workflows/meeting_notes_main.json`.

| # | Node | Type | Role |
|---|------|------|------|
| 1 | Webhook Trigger | webhook | Entry point, header-auth on `X-Bot-Secret` |
| 2 | Validate Input | function | Enforces required fields + trigger_type enum |
| 3 | Fetch Discord Messages | httpRequest | Paginated GET of channel history |
| 4 | Parse Transcript | function | Filters bots, formats `[HH:MM] Speaker: text` |
| 5 | Chunk If Long | if | Splits transcripts > 25 000 chars |
| 6 | Call Gemini 1.5 Pro | httpRequest | `generateContent` with JSON response schema |
| 7 | Parse Gemini Response | function | JSON.parse with safe fallback |
| 8 | Build Discord Embed | function | Produces embed payload |
| 9 | Post Summary to Discord | httpRequest | POST message to channel |
| 10 | Create Thread | httpRequest | Start thread under the summary message |
| 11 | Post Full Notes In Thread | httpRequest | Full markdown body |
| 12 | Log to Google Sheets | googleSheets | Append to MeetingLog |
| 13 | Confirmation | function | Returns `{status:'ok'}` to webhook caller |

## Editing the Gemini prompt

The prompt text is concatenated inline in **Node 6 (Call Gemini 1.5 Pro)**,
inside the `jsonBody` field. For longer prompts, copy the content of
`gemini/prompts/meeting_summary.txt` and paste into the node body —
remember to JSON-escape newlines (`\n`) and quotes.

The `responseMimeType: "application/json"` plus the response schema force
Gemini to return a strict JSON payload matching `gemini/schemas/meeting_output_schema.json`.

## Adding a new destination (Notion / Slack / Email)

After **Node 11 (Post Full Notes In Thread)**, fork the execution to a new
branch:

- **Notion:** HTTP Request node → `POST https://api.notion.com/v1/pages`
  with `Authorization: Bearer {{$env.NOTION_TOKEN}}`. Map the Gemini JSON
  into Notion properties.
- **Slack:** Slack node (Chat → Post Message) with channel ID from env.
- **Email:** Gmail or SMTP node with the markdown body.

All new branches should run in **parallel**, not sequentially, so a
transient failure in one destination does not block the others.

## Error workflow wiring

`error_handler.json` listens on an `errorTrigger` node. To attach it:

1. Open `Meeting Notes — Main`.
2. **Settings → Error Workflow → Meeting Notes — Error Handler**.
3. Repeat for `Scheduled Digest`.

On any node failure, the error workflow posts a formatted alert to the
channel in `DISCORD_ERROR_CHANNEL_ID`.

## Credentials

Created in the n8n UI:

- **HTTP Header Auth — X-Bot-Secret** (value = `N8N_WEBHOOK_SECRET`)
- **Google Sheets OAuth2** (client id/secret from Google Cloud Console)

Discord and Gemini are called via HTTP Request nodes using env vars, so no
credential objects are needed for them — just ensure the n8n container has
`DISCORD_BOT_TOKEN` and `GEMINI_API_KEY` in its environment via `.env`.
