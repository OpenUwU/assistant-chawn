/**
 * Credits: The OpenUwU Project
 * Author:  @bre4d777 and collaborators
 * Project: Assistant Chawn
 * github.com/openUwU/assistant-chawn
 */

import { slashCommand, stringOption } from "../../discord/builders.js";
import type { BotClient } from "../../discord/client.js";
import { type APIInteraction, MessageFlags } from "../../discord/types.js";
import { resolveLocale, t } from "../../lib/i18n.js";
import { editReply, getStringOption } from "../../lib/interactions.js";
import type { Command } from "../../types/index.js";
import {
	baseContainer,
	errorContainer,
	Separator,
	TextDisplay,
} from "../../utils/components.js";
import { fetchJson } from "../../utils/http.js";

interface DictDefinition {
	definition?: string;
	example?: string;
}

interface DictMeaning {
	partOfSpeech?: string;
	definitions?: DictDefinition[];
}

interface DictEntry {
	word?: string;
	phonetic?: string;
	meanings?: DictMeaning[];
}

const command: Command = {
	data: slashCommand(
		["utility", "define"],
		"Look up the English dictionary definition of a word.",
		[stringOption("word", "Word to define", true)],
	),

	cooldown: 5_000,
	execute: async (interaction: APIInteraction, client: BotClient) => {
		const locale = resolveLocale(interaction);
		const word = (getStringOption(interaction, "word") ?? "").trim();

		if (!word || word.length > 80) {
			await editReply(interaction, client, {
				components: [
					errorContainer(t(locale, "utility.define.emptyWord"), locale),
				],
				flags: MessageFlags.IsComponentsV2,
			});
			return;
		}

		try {
			const entries = await fetchJson<DictEntry[]>(
				`https://api.dictionaryapi.dev/api/v2/entries/en/${encodeURIComponent(word)}`,
			);

			const entry = Array.isArray(entries) ? entries[0] : undefined;
			const meanings = entry?.meanings?.slice(0, 3) ?? [];

			if (!entry || meanings.length === 0) {
				await editReply(interaction, client, {
					components: [
						errorContainer(
							t(locale, "utility.define.notFound", { word }),
							locale,
						),
					],
					flags: MessageFlags.IsComponentsV2,
				});
				return;
			}

			const header = entry.phonetic
				? `### ${entry.word ?? word}  \`${entry.phonetic}\``
				: `### ${entry.word ?? word}`;

			const lines: string[] = [];
			for (const meaning of meanings) {
				const pos = meaning.partOfSpeech ?? "-";
				const defs = meaning.definitions?.slice(0, 2) ?? [];
				if (defs.length === 0) continue;
				lines.push(`**${pos}**`);
				for (const d of defs) {
					if (!d.definition) continue;
					lines.push(`- ${d.definition.slice(0, 300)}`);
					if (d.example) {
						lines.push(`  > *${d.example.slice(0, 200)}*`);
					}
				}
			}

			const body =
				lines.join("\n") || t(locale, "utility.define.notFound", { word });

			await editReply(interaction, client, {
				components: [
					baseContainer([TextDisplay(header), Separator(), TextDisplay(body)]),
				],
				flags: MessageFlags.IsComponentsV2,
			});
		} catch {
			await editReply(interaction, client, {
				components: [
					errorContainer(
						t(locale, "utility.define.notFound", { word }),
						locale,
					),
				],
				flags: MessageFlags.IsComponentsV2,
			});
		}
	},
};

export default command;
