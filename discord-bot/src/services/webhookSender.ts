import axios, { AxiosError } from 'axios';
import { config } from '../utils/config';
import { logger } from '../utils/logger';

export type TriggerType = 'slash_command' | 'vc_end' | 'scheduled';

export interface MeetingWebhookPayload {
  channel_id: string;
  guild_id: string;
  trigger_type: TriggerType;
  user_id: string;
  timestamp: string;
  limit?: number;
  question?: string;
}

/**
 * POST a payload to the n8n meeting-notes webhook with the shared
 * X-Bot-Secret header. Returns the n8n response body on success.
 */
export async function sendToN8n(payload: MeetingWebhookPayload): Promise<unknown> {
  try {
    const res = await axios.post(config.N8N_WEBHOOK_URL, payload, {
      headers: {
        'Content-Type': 'application/json',
        'X-Bot-Secret': config.N8N_WEBHOOK_SECRET,
      },
      timeout: 15_000,
    });
    logger.info('n8n webhook accepted', { status: res.status, trigger: payload.trigger_type });
    return res.data;
  } catch (err) {
    const ax = err as AxiosError;
    logger.error('n8n webhook failed', {
      status: ax.response?.status,
      data: ax.response?.data,
      message: ax.message,
    });
    throw err;
  }
}
