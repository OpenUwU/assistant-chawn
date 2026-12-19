/**
 * Credits: The OpenUwU Project
 * Author:  @bre4d777 and collaborators
 * Project: Assistant Chawn
 * github.com/openUwU/assistant-chawn
 */

import { slashCommand, stringOption } from "../../discord/builders.js";
import { MessageFlags } from "../../discord/types.js";
import { resolveLocale, t } from "../../lib/i18n.js";
import { editReply, getStringOption } from "../../lib/interactions.js";
import type { Command } from "../../types/index.js";
import { errorContainer } from "../../utils/components.js";
import { popcatJson } from "../../utils/popcat.js";

const command: Command = {
	data: slashCommand(
		["fun", "mock"],
		"Convert text into mocking SpongeBob case.",
		[stringOption("text", "Text to mock", true, { maxLength: 1000 })],
	),
	cooldown: 8_000,

	execute: async (interaction, client) => {
		const locale = resolveLocale(interaction);
		const text = (getStringOption(interaction, "text") ?? "").trim();
		if (!text) {
			await editReply(interaction, client, {
				components: [errorContainer(t(locale, "fun.mock.emptyText"), locale)],
				flags: MessageFlags.IsComponentsV2,
			});
			return;
		}

		try {
			const data = await popcatJson<{ text?: string }>(
				`/mock?text=${encodeURIComponent(text)}`,
			);
			const mocked = typeof data.text === "string" ? data.text.trim() : "";
			if (!mocked) throw new Error("Empty mock result");

			await editReply(interaction, client, {
				content: mocked.slice(0, 2000),
			});
		} catch {
			await editReply(interaction, client, {
				components: [errorContainer(t(locale, "fun.mock.failed"), locale)],
				flags: MessageFlags.IsComponentsV2,
			});
		}
	},
};

export default command;
