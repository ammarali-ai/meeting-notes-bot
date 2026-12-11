import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { Message } from 'discord.js';
import { parseTranscript } from '../src/services/transcriptParser';

/** Minimal stand-in for a discord.js Message: only the fields the parser reads. */
function msg(
  username: string,
  content: string,
  isoTime: string,
  opts: { bot?: boolean; type?: number; globalName?: string | null } = {},
): Message {
  return {
    author: { bot: opts.bot ?? false, username, globalName: opts.globalName ?? null },
    type: opts.type ?? 0,
    content,
    createdTimestamp: Date.parse(isoTime),
    attachments: new Map(),
  } as unknown as Message;
}

test('drops bot and system messages', () => {
  const t = parseTranscript([
    msg('sara', 'Hello team', '2026-12-01T10:00:00Z'),
    msg('notesbot', 'I am a bot', '2026-12-01T10:01:00Z', { bot: true }),
    msg('ali', 'pinned a message', '2026-12-01T10:02:00Z', { type: 6 }),
  ]);
  assert.equal(t.messages.length, 1);
  assert.deepEqual(t.participants, ['sara']);
});

test('sorts by time and formats lines as [HH:MM] Speaker: text', () => {
  const t = parseTranscript([
    msg('ali', 'Second', '2026-12-01T10:05:00Z'),
    msg('sara', 'First', '2026-12-01T10:00:00Z', { globalName: 'Sara K' }),
  ]);
  assert.equal(t.text, '[10:00] Sara K: First\n[10:05] ali: Second');
});

test('skips empty lines but keeps the speaker as a participant', () => {
  const t = parseTranscript([
    msg('sara', '   ', '2026-12-01T10:00:00Z'),
    msg('ali', 'Agenda item one', '2026-12-01T10:01:00Z'),
  ]);
  assert.equal(t.text, '[10:01] ali: Agenda item one');
  assert.deepEqual(t.participants.sort(), ['ali', 'sara']);
});

test('duration is in minutes, at least 1, and 0 for an empty channel', () => {
  const t = parseTranscript([
    msg('sara', 'start', '2026-12-01T10:00:00Z'),
    msg('ali', 'end', '2026-12-01T10:42:00Z'),
  ]);
  assert.equal(t.durationMinutes, 42);
  assert.equal(parseTranscript([msg('a', 'x', '2026-12-01T10:00:00Z')]).durationMinutes, 1);
  assert.equal(parseTranscript([]).durationMinutes, 0);
});
