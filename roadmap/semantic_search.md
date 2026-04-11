# Roadmap — Semantic Search (/ask v2)

Today `/ask` scans the last 7 days of raw rows. Upgrade to embedding search
for longer memory and better recall.

## TODO
- [ ] Choose vector DB: Pinecone (managed) or Supabase pgvector (self-host).
- [ ] After each successful summarization, embed the full markdown notes
      via Gemini `embedContent` and upsert with `meeting_id`, `channel`,
      `date`, `participants` metadata.
- [ ] New `/ask` path: embed the question → top-K search → pass hits as
      context to `follow_up_questions.txt`.
- [ ] Expose a `since:` filter (`/ask question:"..." since:30d`).
- [ ] Re-index backfill script for existing MeetingLog rows.
