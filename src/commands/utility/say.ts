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
import { errorContainer } from "../../utils/components.js";

const command: Command = {
	data: slashCommand(
		["utility", "say"],
		"Repeat text without pinging anyone.",
		[stringOption("text", "Text to send (max 2000 chars)", true)],
	),

	cooldown: 5_000,
	execute: async (interaction: APIInteraction, client: BotClient) => {
		const locale = resolveLocale(interaction);
		const text = (getStringOption(interaction, "text") ?? "").trim();

		if (!text) {
			await editReply(interaction, client, {
				components: [
					errorContainer(t(locale, "utility.say.emptyText"), locale),
				],
				flags: MessageFlags.IsComponentsV2,
			});
			return;
		}

		await editReply(interaction, client, {
			content: text.slice(0, 2000),
			allowed_mentions: { parse: [] },
		});
	},
};

export default command;
