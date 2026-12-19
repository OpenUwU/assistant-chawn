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

function makeBar(percent: number): string {
	const filled = Math.round((percent / 100) * 10);
	return `${"█".repeat(filled)}${"░".repeat(10 - filled)}`;
}

const command: Command = {
	data: slashCommand(["fun", "rate"], "Rate someone or something.", [
		stringOption("thing", "Person or thing to rate", true),
		stringOption("category", "What to rate", false, {
			choices: [
				{ name: "Overall", value: "overall" },
				{ name: "IQ", value: "iq" },
				{ name: "Luck", value: "luck" },
				{ name: "Rizz", value: "rizz" },
				{ name: "Vibe", value: "vibe" },
			],
		}),
	]),

	cooldown: 3_000,
	execute: async (interaction: APIInteraction, client: BotClient) => {
		const locale = resolveLocale(interaction);
		const rawThing = (getStringOption(interaction, "thing") ?? "")
			.replace(/[\r\n]+/g, " ")
			.trim()
			.slice(0, 100);

		if (!rawThing) {
			await editReply(interaction, client, {
				components: [errorContainer(t(locale, "fun.rate.emptyThing"), locale)],
				flags: MessageFlags.IsComponentsV2,
			});
			return;
		}

		const category = getStringOption(interaction, "category") ?? "overall";
		const percent = Math.floor(Math.random() * 101);
		const valueText =
			category === "iq"
				? `${Math.floor(Math.random() * 141) + 60} IQ`
				: `${percent}%  \`[${makeBar(percent)}]\``;

		await editReply(interaction, client, {
			components: [
				baseContainer([
					TextDisplay(
						`### ${t(locale, "fun.rate.title", { category: t(locale, `fun.rate.cat_${category}`) })}`,
					),
					Separator(),
					TextDisplay(
						t(locale, "fun.rate.result", {
							thing: rawThing,
							score: valueText,
						}),
					),
				]),
			],
			flags: MessageFlags.IsComponentsV2,
		});
	},
};

export default command;
