/**
 * Credits: The OpenUwU Project
 * Author:  @bre4d777 and collaborators
 * Project: Assistant Chawn
 * github.com/openUwU/assistant-chawn
 */

import { randomInt } from "node:crypto";
import { integerOption, slashCommand } from "../../discord/builders.js";
import type { Command } from "../../discord/client.js";
import { resolveLocale, t } from "../../lib/i18n.js";
import { editReply, getIntegerOption } from "../../lib/interactions.js";

const command: Command = {
	data: slashCommand(["fun", "coinflip"], "Flip one or more coins.", [
		integerOption(
			"count",
			"Number of coins to flip (1-10, default: 1)",
			false,
			{
				minValue: 1,
				maxValue: 10,
			},
		),
	]),

	execute: async (interaction, client) => {
		const locale = resolveLocale(interaction);
		const rawCount = getIntegerOption(interaction, "count") ?? 1;
		const safeCount = Number.isFinite(rawCount) ? Math.trunc(rawCount) : 1;
		const count = Math.max(1, Math.min(10, safeCount));

		if (count === 1) {
			const side =
				randomInt(2) === 0
					? t(locale, "fun.roll.heads")
					: t(locale, "fun.roll.tails");
			await editReply(interaction, client, {
				content: t(locale, "fun.roll.coin", { side }),
			});
			return;
		}

		let heads = 0;
		let tails = 0;
		const results: string[] = [];
		for (let i = 0; i < count; i++) {
			if (randomInt(2) === 0) {
				heads++;
				results.push(t(locale, "fun.roll.heads"));
			} else {
				tails++;
				results.push(t(locale, "fun.roll.tails"));
			}
		}

		await editReply(interaction, client, {
			content: t(locale, "fun.coinflip.multi", {
				count,
				heads,
				tails,
				results: results.join(", "),
			}),
		});
	},
};

export default command;
