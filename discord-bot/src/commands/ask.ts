import { ChatInputCommandInteraction, SlashCommandBuilder } from 'discord.js';
import { sendToN8n } from '../services/webhookSender';
import { logger } from '../utils/logger';

export const data = new SlashCommandBuilder()
  .setName('ask')
  .setDescription('Ask a question about recent meetings.')
  .addStringOption((o) =>
    o.setName('question').setDescription('Natural language question').setRequired(true),
  );

export async function execute(interaction: ChatInputCommandInteraction): Promise<void> {
  await interaction.deferReply();
  const question = interaction.options.getString('question', true);

  try {
    await sendToN8n({
      channel_id: interaction.channelId,
      guild_id: interaction.guildId ?? '',
      trigger_type: 'slash_command',
      user_id: interaction.user.id,
      timestamp: new Date().toISOString(),
      question,
    });
    await interaction.editReply(`🔎 Looking through meeting notes for: _${question}_`);
  } catch (err) {
    logger.error('ask command failed', { err });
    await interaction.editReply('⚠️ Failed to dispatch question workflow.');
  }
}
