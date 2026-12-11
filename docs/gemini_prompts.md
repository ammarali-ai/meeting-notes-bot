# Gemini Prompt Reference

All prompts live in [`gemini/prompts/`](../gemini/prompts/). The JSON
response schema is in [`gemini/schemas/meeting_output_schema.json`](../gemini/schemas/meeting_output_schema.json).

## Prompts at a glance

| File | Used by | Purpose |
|------|---------|---------|
| `meeting_summary.txt` | Main workflow, Build Transcript node | Produces the full structured meeting-notes JSON |
| `action_items.txt` | Not used in v1 (planned) | Just the action-item array with `source_quote` |
| `weekly_digest.txt` | Scheduled digest workflow | Roll-up across 7 days of notes |
| `follow_up_questions.txt` | Not used in v1 (planned `/ask`) | Grounded Q&A over recent notes |

## Placeholders

Prompts use `{{TRANSCRIPT}}`, `{{NOTES_ARRAY}}`, `{{NOTES_CONTEXT}}`, and
`{{QUESTION}}` as replacement tokens. `n8n/build_workflows.py` embeds the prompt files into
Code nodes, which replace the tokens at run time. Run it after editing a prompt.

## Tuning guidance

- **Temperature**: keep at `0.2` for extraction tasks; raise to `0.5` for
  digest narrative tone.
- **maxOutputTokens**: 4096 for summaries and digests.
- **responseMimeType**: always `application/json` for structured tasks to
  force JSON output and avoid markdown fences.
- **Safety settings**: Gemini's defaults are used. (An earlier draft set some
  categories to `BLOCK_NONE`; that was removed in the 11 Dec 2026 rewrite.)

## Adding a new prompt

1. Drop the new `.txt` file in `gemini/prompts/`.
2. Reference it from `n8n/build_workflows.py` and regenerate the workflows.
3. Document the placeholders above.
4. If it returns structured data, add a matching schema in `gemini/schemas/`.
