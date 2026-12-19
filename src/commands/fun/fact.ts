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
	data: slashCommand(["fun", "fact"], "Get a random fun fact."),
	cooldown: 8_000,

	execute: async (interaction, client) => {
		const locale = resolveLocale(interaction);
		try {
			const data = await popcatJson<{ fact?: string }>("/fact");
			const fact = typeof data.fact === "string" ? data.fact.trim() : "";
			if (!fact) throw new Error("Empty fact");

			await editReply(interaction, client, {
				content: fact.slice(0, 2000),
			});
		} catch {
			await editReply(interaction, client, {
				components: [errorContainer(t(locale, "fun.fact.failed"), locale)],
				flags: MessageFlags.IsComponentsV2,
			});
		}
	},
};

export default command;
