# Roadmap — Notion Integration

Mirror meeting notes into a Notion database as structured pages.

## TODO
- [ ] New Notion integration token + target database ID in env.
- [ ] In `meeting_notes_main.json`, add a parallel branch after Node 11:
      HTTP Request → `POST https://api.notion.com/v1/pages`.
- [ ] Map fields: summary → title, action_items → rollup, decisions →
      multi-select, participants → people property.
- [ ] Backlink the Discord thread URL as a property.
- [ ] Idempotency: use `channel_id + date` as an external ID to avoid dupes.
