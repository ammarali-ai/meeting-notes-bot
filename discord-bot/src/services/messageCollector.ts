import { ChannelType, Collection, Message, TextBasedChannel } from 'discord.js';
import { withBackoff } from '../utils/rateLimiter';
import { logger } from '../utils/logger';

const DISCORD_PAGE_LIMIT = 100;

/**
 * Paginate a Discord text channel's history via discord.js and return
 * messages in chronological order (oldest first). Caps at `max` messages.
 */
export async function collectMessages(
  channel: TextBasedChannel,
  max = 200,
): Promise<Message[]> {
  if (!('messages' in channel) || channel.type === ChannelType.DM) {
    throw new Error('Channel does not support message history fetch');
  }

  const all: Message[] = [];
  let before: string | undefined;

  while (all.length < max) {
    const batch: Collection<string, Message> = await withBackoff(
      () =>
        channel.messages.fetch({
          limit: Math.min(DISCORD_PAGE_LIMIT, max - all.length),
          before,
        }),
      'messages.fetch',
    );

    if (batch.size === 0) break;

    const ordered = [...batch.values()];
    all.push(...ordered);
    before = ordered[ordered.length - 1]?.id;

    if (batch.size < DISCORD_PAGE_LIMIT) break;
  }

  logger.debug(`Collected ${all.length} messages from channel ${channel.id}`);
  return all.reverse(); // oldest -> newest
}
