/**
 * Credits: The OpenUwU Project
 * Author:  @bre4d777 and collaborators
 * Project: Assistant Chawn
 * github.com/openUwU/assistant-chawn
 */

import { randomInt } from "node:crypto";
import { slashCommand, stringOption } from "../../discord/builders.js";
import { MessageFlags } from "../../discord/types.js";
import { resolveLocale, t } from "../../lib/i18n.js";
import { editReply, getStringOption } from "../../lib/interactions.js";
import type { Command } from "../../types/index.js";
import { errorContainer } from "../../utils/components.js";

const DICE_RE = /^(\d{1,2})d(\d{1,4})$/i;

const command: Command = {
	data: slashCommand(["fun", "roll"], "Roll dice (e.g. 2d20) or flip a coin.", [
		stringOption(
			"dice",
			"Dice notation (e.g. 1d6, 2d20, or 'coin', default: 1d6)",
			false,
		),
	]),

	execute: async (interaction, client) => {
		const locale = resolveLocale(interaction);
		const raw = (getStringOption(interaction, "dice") ?? "1d6")
			.trim()
			.toLowerCase();

		if (raw === "coin" || raw === "flip") {
			const side =
				randomInt(2) === 0
					? t(locale, "fun.roll.heads")
					: t(locale, "fun.roll.tails");
			await editReply(interaction, client, {
				content: t(locale, "fun.roll.coin", { side }),
			});
			return;
		}

		const match = DICE_RE.exec(raw);
		if (!match) {
			await editReply(interaction, client, {
				components: [
					errorContainer(t(locale, "fun.roll.invalidFormat"), locale),
				],
				flags: MessageFlags.IsComponentsV2,
			});
			return;
		}

		const count = Number(match[1]);
		const sides = Number(match[2]);
		if (count < 1 || count > 25 || sides < 2 || sides > 1000) {
			await editReply(interaction, client, {
				components: [errorContainer(t(locale, "fun.roll.outOfRange"), locale)],
				flags: MessageFlags.IsComponentsV2,
			});
			return;
		}

		const rolls: number[] = [];
		let total = 0;
		for (let i = 0; i < count; i++) {
			const n = randomInt(1, sides + 1);
			rolls.push(n);
			total += n;
		}

		const body =
			count === 1
				? t(locale, "fun.roll.single", { dice: raw, total })
				: t(locale, "fun.roll.multi", {
						dice: raw,
						rolls: rolls.join(", "),
						total,
					});

		await editReply(interaction, client, {
			content: body,
		});
	},
};

export default command;
