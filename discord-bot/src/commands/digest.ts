import { ChatInputCommandInteraction, SlashCommandBuilder } from 'discord.js';
import { sendToN8n } from '../services/webhookSender';
import { logger } from '../utils/logger';

export const data = new SlashCommandBuilder()
  .setName('digest')
  .setDescription('Aggregate a digest of recent meeting notes.')
  .addStringOption((o) =>
    o
      .setName('period')
      .setDescription('Time window')
      .addChoices(
        { name: 'Today', value: 'today' },
        { name: 'This week', value: 'this-week' },
        { name: 'Last week', value: 'last-week' },
      )
      .setRequired(true),
  );

export async function execute(interaction: ChatInputCommandInteraction): Promise<void> {
  await interaction.deferReply();
  const period = interaction.options.getString('period', true);

  try {
    await sendToN8n({
      channel_id: interaction.channelId,
      guild_id: interaction.guildId ?? '',
      trigger_type: 'scheduled',
      user_id: interaction.user.id,
      timestamp: new Date().toISOString(),
      question: `digest:${period}`,
    });
    await interaction.editReply(`🗞 Digest for **${period}** is being generated — stand by.`);
  } catch (err) {
    logger.error('digest command failed', { err });
    await interaction.editReply('⚠️ Failed to trigger digest workflow.');
  }
}
