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
	data: slashCommand(["fun", "quote"], "Get a random inspirational quote."),
	cooldown: 8_000,

	execute: async (interaction, client) => {
		const locale = resolveLocale(interaction);
		try {
			const res = await fetch("https://zenquotes.io/api/random", {
				signal: AbortSignal.timeout(10_000),
			});
			if (!res.ok) {
				await res.body?.cancel().catch(() => {});
				throw new Error(`HTTP ${res.status}`);
			}

			const data = (await res.json()) as Array<{ q?: string; a?: string }>;
			const item = Array.isArray(data) ? data[0] : undefined;
			const quoteText = item?.q?.trim();
			if (!quoteText) throw new Error("Empty quote");

			const author = (item?.a?.trim() || "Unknown").slice(0, 150);
			const text = `"${quoteText.slice(0, 1800)}"\n-# — ${author}`;
			await editReply(interaction, client, {
				content: text,
			});
		} catch {
			await editReply(interaction, client, {
				components: [errorContainer(t(locale, "fun.quote.failed"), locale)],
				flags: MessageFlags.IsComponentsV2,
			});
		}
	},
};

export default command;
