import { Client, Events, ActivityType, REST, Routes } from 'discord.js';
import { commands } from '../commands';
import { config } from '../utils/config';
import { logger } from '../utils/logger';

export const name = Events.ClientReady;
export const once = true;

export async function execute(client: Client<true>): Promise<void> {
  logger.info(`Bot ready as ${client.user.tag}`, {
    guilds: client.guilds.cache.size,
    commandCount: commands.size,
  });

  client.user.setPresence({
    activities: [{ name: 'meetings | /help', type: ActivityType.Watching }],
    status: 'online',
  });

  // Register slash commands (guild-scoped if GUILD_ID set, else global).
  try {
    const rest = new REST({ version: '10' }).setToken(config.DISCORD_BOT_TOKEN);
    const body = commands.map((c) => c.data.toJSON());
    const route = config.DISCORD_GUILD_ID
      ? Routes.applicationGuildCommands(config.DISCORD_CLIENT_ID, config.DISCORD_GUILD_ID)
      : Routes.applicationCommands(config.DISCORD_CLIENT_ID);
    await rest.put(route, { body });
    logger.info(`Registered ${body.length} slash commands`);
  } catch (err) {
    logger.error('Failed to register slash commands', { err });
  }
}
