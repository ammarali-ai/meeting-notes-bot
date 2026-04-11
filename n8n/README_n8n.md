# n8n Setup Guide

This directory contains three importable n8n workflows and a credentials
reference. After `docker-compose up -d`, n8n is available at
http://localhost:5678 (basic auth: see `.env`).

## Import workflows

1. Open **n8n UI → Workflows → Import from File**.
2. Import in this order:
   - `workflows/meeting_notes_main.json`
   - `workflows/scheduled_digest.json`
   - `workflows/error_handler.json`
3. For each workflow, open it and click **Save**, then toggle **Active**.

## Environment variables (set on the n8n container)

These are referenced inside nodes via `{{$env.VAR}}`:

| Variable | Purpose |
|----------|---------|
| `DISCORD_BOT_TOKEN` | Bot token used by HTTP Request nodes calling Discord |
| `DISCORD_ERROR_CHANNEL_ID` | Channel where error_handler posts failures |
| `DIGEST_CHANNEL_ID` | Channel where scheduled_digest posts the weekly roll-up |
| `GEMINI_API_KEY` | Google AI Studio API key |
| `GOOGLE_SHEETS_ID` | Spreadsheet ID for the MeetingLog sheet |

`docker-compose.yml` passes the root `.env` into the n8n container, so any
value set there is visible to workflow nodes.

## Credentials to create in the UI

See `credentials/credentials_template.json` for exact shapes.

- **HTTP Header Auth — X-Bot-Secret**: value must match `N8N_WEBHOOK_SECRET`.
- **Google Sheets OAuth2**: needed by Google Sheets nodes.

## Linking the error handler

n8n supports per-workflow error workflows:

1. Open `Meeting Notes — Main`.
2. **Settings → Error Workflow → Meeting Notes — Error Handler**.
3. Repeat for `Scheduled Digest`.

## Webhook URL

After activating `Meeting Notes — Main`, the public URL is:

```
{N8N_BASE_URL}/webhook/meeting-notes
```

Put this in the root `.env` as `N8N_WEBHOOK_URL` so the Discord bot can
reach it.
