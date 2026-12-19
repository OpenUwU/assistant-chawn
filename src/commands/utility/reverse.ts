/**
 * Credits: The OpenUwU Project
 * Author:  @bre4d777 and collaborators
 * Project: Assistant Chawn
 * github.com/openUwU/assistant-chawn
 */

import { slashCommand, stringOption } from "../../discord/builders.js";
import type { Command } from "../../discord/client.js";
import { MessageFlags } from "../../discord/types.js";
import { resolveLocale, t } from "../../lib/i18n.js";
import { editReply, getStringOption } from "../../lib/interactions.js";
import { errorContainer } from "../../utils/components.js";

const command: Command = {
	data: slashCommand(["utility", "reverse"], "Reverse a string of text.", [
		stringOption("text", "Text to reverse", true, { maxLength: 1500 }),
	]),

	execute: async (interaction, client) => {
		const locale = resolveLocale(interaction);
		const text = getStringOption(interaction, "text") ?? "";
		if (!text.trim()) {
			await editReply(interaction, client, {
				components: [
					errorContainer(t(locale, "utility.reverse.emptyText"), locale),
				],
				flags: MessageFlags.IsComponentsV2,
			});
			return;
		}

		const reversed = Array.from(text).reverse().join("").slice(0, 2000);
		await editReply(interaction, client, {
			content: reversed,
		});
	},
};

export default command;
