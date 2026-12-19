/**
 * Credits: The OpenUwU Project
 * Author:  @bre4d777 and collaborators
 * Project: Assistant Chawn
 * github.com/openUwU/assistant-chawn
 */

import { slashCommand } from "../../discord/builders.js";
import { MessageFlags } from "../../discord/types.js";
import { resolveLocale, t } from "../../lib/i18n.js";
import { editReply } from "../../lib/interactions.js";
import type { Command } from "../../types/index.js";
import { errorContainer } from "../../utils/components.js";
import { popcatJson } from "../../utils/popcat.js";

const command: Command = {
	data: slashCommand(["fun", "showerthought"], "Get a random showerthought."),
	cooldown: 8_000,

	execute: async (interaction, client) => {
		const locale = resolveLocale(interaction);
		try {
			const data = await popcatJson<{ result?: string; author?: string }>(
				"/showerthoughts",
			);
			const thought = data.result?.trim();
			if (!thought) throw new Error("Empty showerthought");

			const author = data.author?.trim();
			const text = author
				? `${thought.slice(0, 1850)}\n-# ${t(locale, "fun.showerthought.by", { author: author.slice(0, 100) })}`.slice(
						0,
						2000,
					)
				: thought.slice(0, 2000);

			await editReply(interaction, client, {
				content: text,
			});
		} catch {
			await editReply(interaction, client, {
				components: [
					errorContainer(t(locale, "fun.showerthought.failed"), locale),
				],
				flags: MessageFlags.IsComponentsV2,
			});
		}
	},
};

export default command;
