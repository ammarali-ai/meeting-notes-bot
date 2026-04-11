import { logger } from './logger';

/**
 * Minimal exponential-backoff wrapper for Discord API calls. Retries on
 * HTTP 429 and 5xx up to `maxAttempts` times, doubling the delay each try
 * starting at 1s and capping at 32s.
 */
export async function withBackoff<T>(
  fn: () => Promise<T>,
  label = 'discord-call',
  maxAttempts = 6,
): Promise<T> {
  let delay = 1000;
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      return await fn();
    } catch (err: unknown) {
      const status = (err as { status?: number; code?: number })?.status
        ?? (err as { code?: number })?.code;
      const retriable = status === 429 || (typeof status === 'number' && status >= 500);
      if (!retriable || attempt === maxAttempts) throw err;
      logger.warn(`[${label}] retry ${attempt}/${maxAttempts} after ${delay}ms (status=${status})`);
      await new Promise((r) => setTimeout(r, delay));
      delay = Math.min(delay * 2, 32000);
    }
  }
  throw new Error(`withBackoff exhausted retries for ${label}`);
}
