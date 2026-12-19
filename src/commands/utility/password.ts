/**
 * Credits: The OpenUwU Project
 * Author:  @bre4d777 and collaborators
 * Project: Assistant Chawn
 * github.com/openUwU/assistant-chawn
 */

import { randomInt, randomUUID } from "node:crypto";
import {
	booleanOption,
	integerOption,
	slashCommand,
} from "../../discord/builders.js";
import { MessageFlags } from "../../discord/types.js";
import { resolveLocale, t } from "../../lib/i18n.js";
import {
	editReply,
	getBooleanOption,
	getIntegerOption,
} from "../../lib/interactions.js";
import type { Command } from "../../types/index.js";
import {
	baseContainer,
	Separator,
	TextDisplay,
} from "../../utils/components.js";

const LOWER = "abcdefghijklmnopqrstuvwxyz";
const UPPER = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";
const DIGITS = "0123456789";
const SYMBOLS = "!@#$%^&*()-_=+[]{}";

function generatePassword(length: number, includeSymbols: boolean): string {
	const alphabet = includeSymbols
		? `${LOWER}${UPPER}${DIGITS}${SYMBOLS}`
		: `${LOWER}${UPPER}${DIGITS}`;
	let out = "";
	for (let i = 0; i < length; i++) {
		out += alphabet[randomInt(alphabet.length)];
	}
	return out;
}

const command: Command = {
	data: slashCommand(
		["utility", "password"],
		"Generate a cryptographically random password and UUID (ephemeral).",
		[
			integerOption("length", "Password length (8-64, default: 20)", false, {
				minValue: 8,
				maxValue: 64,
			}),
			booleanOption("symbols", "Include symbols (default: true)", false),
		],
	),
	ephemeral: true,

	execute: async (interaction, client) => {
		const locale = resolveLocale(interaction);
		const length = getIntegerOption(interaction, "length") ?? 20;
		const symbols = getBooleanOption(interaction, "symbols") ?? true;

		const pw = generatePassword(length, symbols);
		const uuid = randomUUID();

		await editReply(interaction, client, {
			components: [
				baseContainer([
					TextDisplay(`### ${t(locale, "utility.password.title")}`),
					Separator(),
					TextDisplay(
						`**${t(locale, "utility.password.passwordLabel", { length })}:** \`${pw}\`\n**${t(locale, "utility.password.uuidLabel")}:** \`${uuid}\``,
					),
				]),
			],
			flags: MessageFlags.IsComponentsV2 | MessageFlags.Ephemeral,
		});
	},
};

export default command;
