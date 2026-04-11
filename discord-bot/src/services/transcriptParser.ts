import { Message } from 'discord.js';

export interface ParsedMessage {
  speaker: string;
  content: string;
  timestamp: string;
  attachments: string[];
}

export interface Transcript {
  text: string;
  messages: ParsedMessage[];
  participants: string[];
  durationMinutes: number;
}

/**
 * Convert raw Discord.js messages into a cleaned transcript suitable
 * for Gemini. Filters bots and system messages, formats each line as
 * "[HH:MM] Speaker: content", and computes participants + duration.
 */
export function parseTranscript(messages: Message[]): Transcript {
  const filtered = messages.filter((m) => !m.author.bot && m.type === 0);

  const parsed: ParsedMessage[] = filtered.map((m) => ({
    speaker: m.author.globalName ?? m.author.username,
    content: m.content.trim(),
    timestamp: new Date(m.createdTimestamp).toISOString(),
    attachments: [...m.attachments.values()].map((a) => a.url),
  }));

  parsed.sort((a, b) => a.timestamp.localeCompare(b.timestamp));

  const text = parsed
    .filter((p) => p.content.length > 0)
    .map((p) => {
      const hhmm = p.timestamp.slice(11, 16);
      return `[${hhmm}] ${p.speaker}: ${p.content}`;
    })
    .join('\n');

  const participants = [...new Set(parsed.map((p) => p.speaker))];

  const first = parsed[0];
  const last = parsed[parsed.length - 1];
  const durationMinutes =
    first && last
      ? Math.max(
          1,
          Math.round(
            (new Date(last.timestamp).getTime() - new Date(first.timestamp).getTime()) / 60_000,
          ),
        )
      : 0;

  return { text, messages: parsed, participants, durationMinutes };
}
