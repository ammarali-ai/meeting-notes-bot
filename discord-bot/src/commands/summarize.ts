import {
  ChatInputCommandInteraction,
  PermissionFlagsBits,
  SlashCommandBuilder,
  TextChannel,
} from 'discord.js';
import { sendToN8n } from '../services/webhookSender';
import { logger } from '../utils/logger';
import { config } from '../utils/config';

export const data = new SlashCommandBuilder()
  .setName('summarize')
  .setDescription('Summarize recent messages in a channel into AI meeting notes.')
  .addChannelOption((o) =>
    o.setName('channel').setDescription('Channel to summarize (defaults to current)').setRequired(false),
  )
  .addIntegerOption((o) =>
    o
      .setName('limit')
      .setDescription('Max messages to include (default and maximum 100)')
      .setMinValue(10)
      .setMaxValue(100)
      .setRequired(false),
  )
  .setDefaultMemberPermissions(PermissionFlagsBits.SendMessages);

export async function execute(interaction: ChatInputCommandInteraction): Promise<void> {
  await interaction.deferReply({ ephemeral: true });

  const channel = (interaction.options.getChannel('channel') ?? interaction.channel) as TextChannel | null;
  const limit = interaction.options.getInteger('limit') ?? config.MAX_MESSAGES;

  if (!channel || !('messages' in channel)) {
    await interaction.editReply('❌ Invalid channel.');
    return;
  }

  try {
    await sendToN8n({
      channel_id: channel.id,
      channel_name: channel.name,
      guild_id: interaction.guildId ?? '',
      trigger_type: 'slash_command',
      user_id: interaction.user.id,
      timestamp: new Date().toISOString(),
      limit,
    });
    await interaction.editReply(`✅ Summarization started for <#${channel.id}> — results will be posted shortly.`);
  } catch (err) {
    logger.error('summarize command failed', { err });
    await interaction.editReply('⚠️ Failed to trigger meeting notes workflow. Check bot logs.');
  }
}
