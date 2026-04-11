# Google Sheets Schema

The bot writes to two sheets inside a single Google Spreadsheet. Run
`setup_script.js` once via Apps Script to auto-create both with headers,
banding, and validation.

## Sheet: `MeetingLog`

One row per completed meeting summarization run.

| Col | Name | Type | Notes |
|-----|------|------|-------|
| A | Date (ISO) | string | `YYYY-MM-DDTHH:mm:ssZ` |
| B | Channel ID | string | Discord channel snowflake |
| C | Channel Name | string | Human-readable channel name |
| D | Guild ID | string | Discord guild snowflake |
| E | Trigger Type | enum | `slash_command` \| `vc_end` \| `scheduled` |
| F | Participant Count | int | Unique speakers |
| G | Duration (mins) | int | Computed from first/last message |
| H | Summary Snippet | string | First 150 chars of Gemini summary |
| I | Action Item Count | int | From Gemini output |
| J | Decision Count | int | From Gemini output |
| K | Open Question Count | int | From Gemini output |
| L | Gemini Tokens Used | int | `usageMetadata.totalTokenCount` |
| M | Thread URL | string | Discord thread deep link |
| N | Processed At | string | ISO timestamp when row was written |

## Sheet: `ActionItems`

Flattened rollup — one row per action item across all meetings.

| Col | Name | Type | Notes |
|-----|------|------|-------|
| A | Date | string | Meeting date |
| B | Channel Name | string | Source channel |
| C | Task | string | Action item text |
| D | Owner | string | Username or `TBD` |
| E | Priority | enum | `high` \| `medium` \| `low` |
| F | Due Date | string | `YYYY-MM-DD` or `No date mentioned` |
| G | Status | enum | `open` \| `in-progress` \| `done` |
| H | Meeting Thread URL | string | Discord thread link |

## Formatting rules (applied by setup_script.js)

- Row 1 frozen, bold, white text on dark background.
- Row banding: light grey alternating.
- Data validation dropdowns on `Trigger Type`, `Priority`, `Status`.
- Default column width 160 px.
