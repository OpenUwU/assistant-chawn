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

const command: Command = {
	data: slashCommand(
		["utility", "slugify"],
		"Convert any text or title into a clean URL slug.",
		[
			stringOption("text", "Text to slugify", true, { maxLength: 300 }),
			stringOption("separator", "Word separator", false, {
				choices: [
					{ name: "Hyphen (-)", value: "-" },
					{ name: "Underscore (_)", value: "_" },
				],
			}),
		],
	),
	cooldown: 2_000,

	execute: async (interaction: APIInteraction, client: BotClient) => {
		const locale = resolveLocale(interaction);
		const raw = (getStringOption(interaction, "text") ?? "").trim();
		const sep = getStringOption(interaction, "separator") === "_" ? "_" : "-";

		const slug = raw
			.normalize("NFKD")
			.replace(/[\u0300-\u036f]/g, "")
			.toLowerCase()
			.replace(/[^a-z0-9]+/g, sep)
			.replace(new RegExp(`^\\${sep}+|\\${sep}+$`, "g"), "");

		if (!slug) {
			await editReply(interaction, client, {
				components: [
					errorContainer(t(locale, "utility.slugify.empty"), locale),
				],
				flags: MessageFlags.IsComponentsV2,
			});
			return;
		}

		await editReply(interaction, client, {
			components: [
				baseContainer([
					TextDisplay(`### ${t(locale, "utility.slugify.title")}`),
					Separator(),
					TextDisplay(`\`${slug}\``),
				]),
			],
			flags: MessageFlags.IsComponentsV2,
		});
	},
};

export default command;
