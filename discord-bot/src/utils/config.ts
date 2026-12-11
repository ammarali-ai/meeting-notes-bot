import 'dotenv/config';
import { z } from 'zod';

/**
 * Runtime-validated environment configuration. Import `config` from
 * this module everywhere instead of reading `process.env` directly.
 */
const EnvSchema = z.object({
  DISCORD_BOT_TOKEN: z.string().min(10),
  DISCORD_CLIENT_ID: z.string().min(5),
  DISCORD_GUILD_ID: z.string().min(5).optional(),
  DISCORD_ERROR_CHANNEL_ID: z.string().optional(),

  N8N_WEBHOOK_URL: z.string().url(),
  N8N_WEBHOOK_SECRET: z.string().min(8),
  N8N_BASE_URL: z.string().url().optional(),

  GEMINI_API_KEY: z.string().min(10),
  GEMINI_MODEL: z.string().default('gemini-3.5-flash-lite'),

  LOG_LEVEL: z.enum(['debug', 'info', 'warn', 'error']).default('info'),
  MAX_MESSAGES: z.coerce.number().int().positive().max(100).default(100),
  VC_IDLE_TIMEOUT_SECONDS: z.coerce.number().int().positive().default(60),
  MIN_MEETING_DURATION: z.coerce.number().int().positive().default(10),
  NODE_ENV: z.enum(['development', 'production', 'test']).default('production'),
});

const parsed = EnvSchema.safeParse(process.env);

if (!parsed.success) {
  // Fail fast: do not boot a misconfigured bot.
  console.error('Invalid environment configuration:');
  console.error(parsed.error.flatten().fieldErrors);
  process.exit(1);
}

export const config = parsed.data;
export type AppConfig = typeof config;
