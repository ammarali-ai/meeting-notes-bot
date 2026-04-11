import { ChatInputCommandInteraction, EmbedBuilder, SlashCommandBuilder } from 'discord.js';

export const data = new SlashCommandBuilder()
  .setName('help')
  .setDescription('Show available meeting-bot commands.');

export async function execute(interaction: ChatInputCommandInteraction): Promise<void> {
  const embed = new EmbedBuilder()
    .setTitle('🤖 Meeting Notes Bot — Help')
    .setColor(0x5865f2)
    .setDescription('AI-powered meeting summaries for Discord, via n8n + Gemini 1.5 Pro.')
    .addFields(
      { name: '/summarize [channel] [limit]', value: 'Generate notes from recent messages.' },
      { name: '/digest [period]', value: 'Roll up notes across today / this-week / last-week.' },
      { name: '/ask [question]', value: 'Ask a question about past meetings.' },
      { name: '/bot-status', value: 'Check Discord, n8n, and Gemini health.' },
    )
    .setFooter({ text: 'Auto-trigger: leaving a VC that lasted > 10 min generates notes.' });

  await interaction.reply({ embeds: [embed], ephemeral: true });
}
