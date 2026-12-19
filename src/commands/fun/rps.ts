/**
 * Credits: The OpenUwU Project
 * Author:  @bre4d777 and collaborators
 * Project: Assistant Chawn
 * github.com/openUwU/assistant-chawn
 */

import { randomInt } from "node:crypto";
import { slashCommand, stringOption } from "../../discord/builders.js";
import type { Command } from "../../discord/client.js";
import { resolveLocale, t } from "../../lib/i18n.js";
import { editReply, getStringOption } from "../../lib/interactions.js";

const MOVES = ["rock", "paper", "scissors"] as const;
type Move = (typeof MOVES)[number];

const command: Command = {
	data: slashCommand(
		["fun", "rps"],
		"Play Rock Paper Scissors against the bot.",
		[
			stringOption("choice", "Your move", true, {
				choices: [
					{ name: "Rock", value: "rock" },
					{ name: "Paper", value: "paper" },
					{ name: "Scissors", value: "scissors" },
				],
			}),
		],
	),

	execute: async (interaction, client) => {
		const locale = resolveLocale(interaction);
		const raw = getStringOption(interaction, "choice") ?? "rock";
		const player: Move = MOVES.includes(raw as Move) ? (raw as Move) : "rock";
		const bot: Move = MOVES[randomInt(MOVES.length)]!;

		let outcomeKey: "win" | "lose" | "tie";
		if (player === bot) {
			outcomeKey = "tie";
		} else if (
			(player === "rock" && bot === "scissors") ||
			(player === "paper" && bot === "rock") ||
			(player === "scissors" && bot === "paper")
		) {
			outcomeKey = "win";
		} else {
			outcomeKey = "lose";
		}

		await editReply(interaction, client, {
			content: t(locale, `fun.rps.${outcomeKey}`, {
				player: t(locale, `fun.rps.moves.${player}`),
				bot: t(locale, `fun.rps.moves.${bot}`),
			}),
		});
	},
};

export default command;
