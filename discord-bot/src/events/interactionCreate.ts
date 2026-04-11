import { Events, Interaction } from 'discord.js';
import { commands } from '../commands';
import { logger } from '../utils/logger';

export const name = Events.InteractionCreate;
export const once = false;

export async function execute(interaction: Interaction): Promise<void> {
  if (!interaction.isChatInputCommand()) return;

  const command = commands.get(interaction.commandName);
  if (!command) {
    logger.warn(`Unknown slash command: ${interaction.commandName}`);
    return;
  }

  try {
    await command.execute(interaction);
  } catch (err) {
    logger.error('Slash command execution failed', {
      command: interaction.commandName,
      user: interaction.user.id,
      channel: interaction.channelId,
      guild: interaction.guildId,
      err,
    });

    const payload = { content: '⚠️ Command failed. Please try again later.', ephemeral: true };
    if (interaction.replied || interaction.deferred) {
      await interaction.followUp(payload).catch(() => undefined);
    } else {
      await interaction.reply(payload).catch(() => undefined);
    }
  }
}
