/**
 * Credits: The OpenUwU Project
 * Author:  @bre4d777 and collaborators
 * Project: Assistant Chawn
 * github.com/openUwU/assistant-chawn
 */

import { createHash } from "node:crypto";
import { slashCommand, stringOption } from "../../discord/builders.js";
import { MessageFlags } from "../../discord/types.js";
import { resolveLocale, t } from "../../lib/i18n.js";
import { editReply, getStringOption } from "../../lib/interactions.js";
import type { Command } from "../../types/index.js";
import { errorContainer } from "../../utils/components.js";

const ALGORITHMS = ["md5", "sha1", "sha256", "sha512"] as const;

const command: Command = {
	data: slashCommand(["utility", "hash"], "Hash text using MD5 or SHA.", [
		stringOption("text", "Text to hash", true, { maxLength: 2000 }),
		stringOption("algorithm", "Hash algorithm (default: all)", false, {
			choices: [
				{ name: "All (MD5, SHA-1, SHA-256, SHA-512)", value: "all" },
				{ name: "MD5", value: "md5" },
				{ name: "SHA-1", value: "sha1" },
				{ name: "SHA-256", value: "sha256" },
				{ name: "SHA-512", value: "sha512" },
			],
		}),
	]),

	execute: async (interaction, client) => {
		const locale = resolveLocale(interaction);
		const text = getStringOption(interaction, "text") ?? "";
		const alg = getStringOption(interaction, "algorithm") ?? "all";
		if (!text) {
			await editReply(interaction, client, {
				components: [
					errorContainer(t(locale, "utility.hash.emptyText"), locale),
				],
				flags: MessageFlags.IsComponentsV2,
			});
			return;
		}

		const targets =
			alg === "all" ? ALGORITHMS : ALGORITHMS.filter((item) => item === alg);
		const lines = targets.map((item) => {
			const digest = createHash(item).update(text, "utf8").digest("hex");
			return `**${item.toUpperCase()}:** \`${digest}\``;
		});

		await editReply(interaction, client, {
			content: lines.join("\n").slice(0, 2000),
		});
	},
};

export default command;
