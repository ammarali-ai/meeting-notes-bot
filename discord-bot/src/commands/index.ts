import {
  ChatInputCommandInteraction,
  Collection,
  SlashCommandBuilder,
  SlashCommandOptionsOnlyBuilder,
} from 'discord.js';
import * as summarize from './summarize';
import * as digest from './digest';
import * as ask from './ask';
import * as status from './status';
import * as help from './help';

export interface SlashCommand {
  data: SlashCommandBuilder | SlashCommandOptionsOnlyBuilder;
  execute: (interaction: ChatInputCommandInteraction) => Promise<void>;
}

export const commands: Collection<string, SlashCommand> = new Collection();
for (const cmd of [summarize, digest, ask, status, help] as SlashCommand[]) {
  commands.set(cmd.data.name, cmd);
}
