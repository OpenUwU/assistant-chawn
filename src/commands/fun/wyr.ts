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
import {
	baseContainer,
	errorContainer,
	Separator,
	TextDisplay,
} from "../../utils/components.js";
import { popcatJson } from "../../utils/popcat.js";

const command: Command = {
	data: slashCommand(["fun", "wyr"], "Get a random Would You Rather question."),
	cooldown: 8_000,

	execute: async (interaction, client) => {
		const locale = resolveLocale(interaction);
		try {
			const data = await popcatJson<{ ops1?: string; ops2?: string }>("/wyr");
			const ops1 = typeof data.ops1 === "string" ? data.ops1.trim() : "";
			const ops2 = typeof data.ops2 === "string" ? data.ops2.trim() : "";
			if (!ops1 || !ops2) throw new Error("Empty WYR");

			await editReply(interaction, client, {
				components: [
					baseContainer([
						TextDisplay(`### ${t(locale, "fun.wyr.title")}`),
						Separator(),
						TextDisplay(
							`**1.** ${ops1.slice(0, 1800)}\n**2.** ${ops2.slice(0, 1800)}`,
						),
					]),
				],
				flags: MessageFlags.IsComponentsV2,
			});
		} catch {
			await editReply(interaction, client, {
				components: [errorContainer(t(locale, "fun.wyr.failed"), locale)],
				flags: MessageFlags.IsComponentsV2,
			});
		}
	},
};

export default command;
