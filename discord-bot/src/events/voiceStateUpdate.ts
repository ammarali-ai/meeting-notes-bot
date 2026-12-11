import { Events, VoiceState, ChannelType } from 'discord.js';
import { config } from '../utils/config';
import { logger } from '../utils/logger';
import { sendToN8n } from '../services/webhookSender';

export const name = Events.VoiceStateUpdate;
export const once = false;

/**
 * Per-VC tracking of when the meeting started and the pending empty-channel
 * timeout. When everyone leaves a VC, we wait VC_IDLE_TIMEOUT_SECONDS in case
 * people rejoin, then trigger summarization of the linked text channel.
 */
interface MeetingState {
  startedAt: number;
  idleTimer?: NodeJS.Timeout;
}
const meetings = new Map<string, MeetingState>();

export async function execute(oldState: VoiceState, newState: VoiceState): Promise<void> {
  const channel = oldState.channel ?? newState.channel;
  if (!channel || channel.type !== ChannelType.GuildVoice) return;

  // Start tracking when the first member joins.
  if (!meetings.has(channel.id) && channel.members.size > 0) {
    meetings.set(channel.id, { startedAt: Date.now() });
    logger.debug(`Meeting started in VC ${channel.id}`);
    return;
  }

  const state = meetings.get(channel.id);
  if (!state) return;

  if (channel.members.size === 0) {
    // Everyone left — start a grace period before triggering notes.
    state.idleTimer = setTimeout(async () => {
      const latest = oldState.guild.channels.cache.get(channel.id);
      if (latest?.type !== ChannelType.GuildVoice) return;
      if (latest.members.size > 0) return; // someone rejoined

      const durationMin = (Date.now() - state.startedAt) / 60_000;
      meetings.delete(channel.id);

      if (durationMin < config.MIN_MEETING_DURATION) {
        logger.info(`VC ${channel.id} ended after ${durationMin.toFixed(1)}m — below threshold`);
        return;
      }

      logger.info(`Auto-triggering notes for VC ${channel.id} (${durationMin.toFixed(1)}m)`);
      try {
        await sendToN8n({
          channel_id: channel.id,
          channel_name: channel.name,
          guild_id: channel.guild.id,
          trigger_type: 'vc_end',
          user_id: 'system',
          timestamp: new Date().toISOString(),
        });
      } catch (err) {
        logger.error('VC auto-trigger failed', { err });
      }
    }, config.VC_IDLE_TIMEOUT_SECONDS * 1000);
  } else if (state.idleTimer) {
    // Someone rejoined before the timeout fired — cancel.
    clearTimeout(state.idleTimer);
    state.idleTimer = undefined;
  }
}
