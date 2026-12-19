/**
 * Credits: The OpenUwU Project
 * Author:  @bre4d777 and collaborators
 * Project: Assistant Chawn
 * github.com/openUwU/assistant-chawn
 */

import { slashCommand, stringOption } from "../../discord/builders.js";
import type { BotClient } from "../../discord/client.js";
import { type APIInteraction, MessageFlags } from "../../discord/types.js";
import { resolveLocale, t } from "../../lib/i18n.js";
import { editReply, getStringOption } from "../../lib/interactions.js";
import type { Command } from "../../types/index.js";
import { errorContainer } from "../../utils/components.js";

const FONT: Record<string, readonly string[]> = {
	A: [" ███ ", "█   █", "█████", "█   █", "█   █"],
	B: ["████ ", "█   █", "████ ", "█   █", "████ "],
	C: [" ████", "█    ", "█    ", "█    ", " ████"],
	D: ["████ ", "█   █", "█   █", "█   █", "████ "],
	E: ["█████", "█    ", "████ ", "█    ", "█████"],
	F: ["█████", "█    ", "████ ", "█    ", "█    "],
	G: [" ████", "█    ", "█  ██", "█   █", " ████"],
	H: ["█   █", "█   █", "█████", "█   █", "█   █"],
	I: ["█████", "  █  ", "  █  ", "  █  ", "█████"],
	J: ["  ███", "    █", "    █", "█   █", " ███ "],
	K: ["█   █", "█  █ ", "███  ", "█  █ ", "█   █"],
	L: ["█    ", "█    ", "█    ", "█    ", "█████"],
	M: ["█   █", "██ ██", "█ █ █", "█   █", "█   █"],
	N: ["█   █", "██  █", "█ █ █", "█  ██", "█   █"],
	O: [" ███ ", "█   █", "█   █", "█   █", " ███ "],
	P: ["████ ", "█   █", "████ ", "█    ", "█    "],
	Q: [" ███ ", "█   █", "█   █", "█  ██", " ████"],
	R: ["████ ", "█   █", "████ ", "█  █ ", "█   █"],
	S: [" ████", "█    ", " ███ ", "    █", "████ "],
	T: ["█████", "  █  ", "  █  ", "  █  ", "  █  "],
	U: ["█   █", "█   █", "█   █", "█   █", " ███ "],
	V: ["█   █", "█   █", "█   █", " █ █ ", "  █  "],
	W: ["█   █", "█   █", "█ █ █", "██ ██", "█   █"],
	X: ["█   █", " █ █ ", "  █  ", " █ █ ", "█   █"],
	Y: ["█   █", " █ █ ", "  █  ", "  █  ", "  █  "],
	Z: ["█████", "   █ ", "  █  ", " █   ", "█████"],
	"0": [" ███ ", "█  ██", "█ █ █", "██  █", " ███ "],
	"1": ["  █  ", " ██  ", "  █  ", "  █  ", "█████"],
	"2": ["████ ", "    █", " ███ ", "█    ", "█████"],
	"3": ["████ ", "    █", " ███ ", "    █", "████ "],
	"4": ["█   █", "█   █", "█████", "    █", "    █"],
	"5": ["█████", "█    ", "████ ", "    █", "████ "],
	"6": [" ███ ", "█    ", "████ ", "█   █", " ███ "],
	"7": ["█████", "    █", "   █ ", "  █  ", "  █  "],
	"8": [" ███ ", "█   █", " ███ ", "█   █", " ███ "],
	"9": [" ███ ", "█   █", " ████", "    █", " ███ "],
	"!": ["  █  ", "  █  ", "  █  ", "     ", "  █  "],
	"?": [" ███ ", "█   █", "  ██ ", "     ", "  █  "],
	"-": ["     ", "     ", "█████", "     ", "     "],
	"+": ["     ", "  █  ", "█████", "  █  ", "     "],
	".": ["     ", "     ", "     ", "     ", "  █  "],
	":": ["     ", "  █  ", "     ", "  █  ", "     "],
	" ": ["   ", "   ", "   ", "   ", "   "],
};

function renderAscii(text: string): string {
	const rows = ["", "", "", "", ""];
	for (const ch of text.toUpperCase()) {
		const glyph = FONT[ch] ?? FONT["?"];
		for (let i = 0; i < 5; i++) {
			rows[i] += (rows[i] ? " " : "") + glyph[i];
		}
	}
	return rows.join("\n");
}

const command: Command = {
	data: slashCommand(["fun", "asciify"], "Convert text into ASCII art.", [
		stringOption("text", "Text to convert (max 16 chars)", true),
	]),

	cooldown: 3_000,
	execute: async (interaction: APIInteraction, client: BotClient) => {
		const locale = resolveLocale(interaction);
		const text = (getStringOption(interaction, "text") ?? "")
			.replace(/[\r\n]+/g, " ")
			.trim();

		if (!text || text.length > 16) {
			await editReply(interaction, client, {
				components: [
					errorContainer(t(locale, "fun.asciify.invalidText"), locale),
				],
				flags: MessageFlags.IsComponentsV2,
			});
			return;
		}

		const art = renderAscii(text);
		await editReply(interaction, client, {
			content: `\`\`\`\n${art}\n\`\`\``,
		});
	},
};

export default command;
