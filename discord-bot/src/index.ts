import { Client, GatewayIntentBits, Partials } from 'discord.js';
import { config } from './utils/config';
import { logger } from './utils/logger';
import * as ready from './events/ready';
import * as interactionCreate from './events/interactionCreate';
import * as voiceStateUpdate from './events/voiceStateUpdate';

const client = new Client({
  intents: [
    GatewayIntentBits.Guilds,
    GatewayIntentBits.GuildMessages,
    GatewayIntentBits.MessageContent,
    GatewayIntentBits.GuildVoiceStates,
  ],
  partials: [Partials.Channel, Partials.Message],
});

// Wire event handlers.
client.once(ready.name, (c) => ready.execute(c));
client.on(interactionCreate.name, (i) => interactionCreate.execute(i));
client.on(voiceStateUpdate.name, (o, n) => voiceStateUpdate.execute(o, n));

// Crash guards — log and keep running; Discord.js emits its own errors.
process.on('unhandledRejection', (reason) => logger.error('unhandledRejection', { reason }));
process.on('uncaughtException', (err) => logger.error('uncaughtException', { err }));

client.login(config.DISCORD_BOT_TOKEN).catch((err) => {
  logger.error('Discord login failed', { err });
  process.exit(1);
});
