import { ChatInputCommandInteraction, EmbedBuilder, SlashCommandBuilder } from 'discord.js';

export const data = new SlashCommandBuilder()
  .setName('help')
  .setDescription('Show available meeting-bot commands.');

export async function execute(interaction: ChatInputCommandInteraction): Promise<void> {
  const embed = new EmbedBuilder()
    .setTitle('🤖 Meeting Notes Bot — Help')
    .setColor(0x5865f2)
    .setDescription('AI-powered meeting summaries for Discord, via n8n + Gemini.')
    .addFields(
      { name: '/summarize [channel] [limit]', value: 'Generate notes from the last 100 messages (or fewer).' },
      { name: 'Daily digest', value: 'A weekly roll-up is posted every day at 08:00 UTC to the digest channel.' },
      { name: '/bot-status', value: 'Check Discord, n8n, and Gemini health.' },
    )
    .setFooter({ text: 'Auto-trigger: leaving a VC that lasted > 10 min generates notes.' });

  await interaction.reply({ embeds: [embed], ephemeral: true });
}
