# Gemini Prompt Reference

All prompts live in [`gemini/prompts/`](../gemini/prompts/). The JSON
response schema is in [`gemini/schemas/meeting_output_schema.json`](../gemini/schemas/meeting_output_schema.json).

## Prompts at a glance

| File | Used by | Purpose |
|------|---------|---------|
| `meeting_summary.txt` | Main workflow Node 6 | Produces the full structured meeting-notes JSON |
| `action_items.txt` | Future: dedicated extraction | Just the action-item array with `source_quote` |
| `weekly_digest.txt` | Scheduled digest workflow | Roll-up across 7 days of notes |
| `follow_up_questions.txt` | `/ask` command | Grounded Q&A over recent notes |

## Placeholders

Prompts use `{{TRANSCRIPT}}`, `{{NOTES_ARRAY}}`, `{{NOTES_CONTEXT}}`, and
`{{QUESTION}}` as replacement tokens. In the main workflow these are
inlined via n8n expressions inside the Call Gemini HTTP node's `jsonBody`.

## Tuning guidance

- **Temperature**: keep at `0.2` for extraction tasks; raise to `0.5` for
  digest narrative tone.
- **maxOutputTokens**: 2048 for summaries, 4096 for digests.
- **responseMimeType**: always `application/json` for structured tasks to
  force JSON output and avoid markdown fences.
- **Safety settings**: workplace chat can contain strong language — we set
  HARASSMENT and HATE_SPEECH thresholds to `BLOCK_NONE` so the model does
  not refuse to summarize valid discussions.

## Adding a new prompt

1. Drop the new `.txt` file in `gemini/prompts/`.
2. Reference it from an n8n node or a bot command.
3. Document the placeholders above.
4. If it returns structured data, add a matching schema in `gemini/schemas/`.
