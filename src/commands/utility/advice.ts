/**
 * Credits: The OpenUwU Project
 * Author:  @bre4d777 and collaborators
 * Project: Assistant Chawn
 * github.com/openUwU/assistant-chawn
 */

import { slashCommand } from "../../discord/builders.js";
import type { Command } from "../../discord/client.js";
import { MessageFlags } from "../../discord/types.js";
import { resolveLocale, t } from "../../lib/i18n.js";
import { editReply } from "../../lib/interactions.js";
import { errorContainer } from "../../utils/components.js";

const command: Command = {
	data: slashCommand(["utility", "advice"], "Get a random piece of advice."),
	cooldown: 8_000,

	execute: async (interaction, client) => {
		const locale = resolveLocale(interaction);
		try {
			const res = await fetch("https://api.adviceslip.com/advice", {
				signal: AbortSignal.timeout(10_000),
			});
			if (!res.ok) {
				await res.body?.cancel().catch(() => {});
				throw new Error(`HTTP ${res.status}`);
			}

			const data = (await res.json()) as { slip?: { advice?: string } };
			const advice = data.slip?.advice?.trim();
			if (!advice) throw new Error("Empty advice");

			await editReply(interaction, client, {
				content: advice.slice(0, 2000),
			});
		} catch {
			await editReply(interaction, client, {
				components: [
					errorContainer(t(locale, "utility.advice.failed"), locale),
				],
				flags: MessageFlags.IsComponentsV2,
			});
		}
	},
};

export default command;
