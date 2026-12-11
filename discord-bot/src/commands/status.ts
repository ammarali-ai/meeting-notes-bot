import axios from 'axios';
import { ChatInputCommandInteraction, EmbedBuilder, SlashCommandBuilder } from 'discord.js';
import { config } from '../utils/config';

export const data = new SlashCommandBuilder()
  .setName('bot-status')
  .setDescription('Ping n8n, Discord, and Gemini to check service health.');

async function timed<T>(fn: () => Promise<T>): Promise<{ ok: boolean; ms: number; err?: string }> {
  const start = Date.now();
  try {
    await fn();
    return { ok: true, ms: Date.now() - start };
  } catch (e) {
    return { ok: false, ms: Date.now() - start, err: (e as Error).message };
  }
}

export async function execute(interaction: ChatInputCommandInteraction): Promise<void> {
  await interaction.deferReply({ ephemeral: true });

  const n8nCheck = await timed(() =>
    axios.get(`${config.N8N_BASE_URL ?? config.N8N_WEBHOOK_URL}/healthz`, { timeout: 5000 }).catch(() => null as never),
  );

  const geminiCheck = await timed(() =>
    axios.get('https://generativelanguage.googleapis.com/v1beta/models', {
      headers: { 'x-goog-api-key': config.GEMINI_API_KEY },
      timeout: 5000,
    }),
  );

  const discordPing = interaction.client.ws.ping;

  const embed = new EmbedBuilder()
    .setTitle('🩺 Bot Status')
    .setColor(0x57f287)
    .addFields(
      { name: 'Discord WS', value: `${Math.round(discordPing)} ms`, inline: true },
      {
        name: 'n8n',
        value: n8nCheck.ok ? `✅ ${n8nCheck.ms} ms` : `❌ ${n8nCheck.err ?? 'down'}`,
        inline: true,
      },
      {
        name: 'Gemini',
        value: geminiCheck.ok ? `✅ ${geminiCheck.ms} ms` : `❌ ${geminiCheck.err ?? 'down'}`,
        inline: true,
      },
    )
    .setTimestamp(new Date());

  await interaction.editReply({ embeds: [embed] });
}
