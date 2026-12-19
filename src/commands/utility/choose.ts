/**
 * Credits: The OpenUwU Project
 * Author:  @bre4d777 and collaborators
 * Project: Assistant Chawn
 * github.com/openUwU/assistant-chawn
 */

import { randomInt } from "node:crypto";
import { slashCommand, stringOption } from "../../discord/builders.js";
import type { Command } from "../../discord/client.js";
import { MessageFlags } from "../../discord/types.js";
import { resolveLocale, t } from "../../lib/i18n.js";
import { editReply, getStringOption } from "../../lib/interactions.js";
import { errorContainer } from "../../utils/components.js";

const command: Command = {
	data: slashCommand(
		["utility", "choose"],
		"Pick a random option from a comma or pipe separated list.",
		[
			stringOption(
				"options",
				"Options separated by , or | (e.g. pizza, sushi)",
				true,
				{
					maxLength: 1000,
				},
			),
		],
	),

	execute: async (interaction, client) => {
		const locale = resolveLocale(interaction);
		const raw = getStringOption(interaction, "options") ?? "";
		const items = raw
			.split(/[,|]+/)
			.map((s) => s.trim())
			.filter((s) => s.length > 0);

		if (items.length < 2) {
			await editReply(interaction, client, {
				components: [
					errorContainer(t(locale, "utility.choose.needTwo"), locale),
				],
				flags: MessageFlags.IsComponentsV2,
			});
			return;
		}

		const picked = items[randomInt(items.length)]!;
		await editReply(interaction, client, {
			content: t(locale, "utility.choose.result", { choice: picked }).slice(
				0,
				2000,
			),
		});
	},
};

export default command;
