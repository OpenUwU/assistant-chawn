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
import {
	baseContainer,
	errorContainer,
	Separator,
	TextDisplay,
} from "../../utils/components.js";

function digitToSymbolic(d: number): string {
	return `${d & 4 ? "r" : "-"}${d & 2 ? "w" : "-"}${d & 1 ? "x" : "-"}`;
}

function symbolicToDigit(triplet: string): number | null {
	if (!/^[r-][w-][x-]$/.test(triplet)) return null;
	return (
		(triplet[0] === "r" ? 4 : 0) +
		(triplet[1] === "w" ? 2 : 0) +
		(triplet[2] === "x" ? 1 : 0)
	);
}

function describeDigit(d: number): string {
	const parts: string[] = [];
	if (d & 4) parts.push("Read");
	if (d & 2) parts.push("Write");
	if (d & 1) parts.push("Execute");
	return parts.length > 0 ? parts.join(", ") : "None";
}

const command: Command = {
	data: slashCommand(
		["utility", "chmod"],
		"Convert and explain Unix chmod permissions (e.g. 755 or rwxr-xr-x).",
		[stringOption("mode", "Octal (755) or symbolic (rwxr-xr-x)", true)],
	),
	cooldown: 2_000,

	execute: async (interaction: APIInteraction, client: BotClient) => {
		const locale = resolveLocale(interaction);
		const raw = (getStringOption(interaction, "mode") ?? "").trim();

		let digits: [number, number, number] | null = null;
		const octalMatch = raw.match(/^0?([0-7]{3})$/);
		if (octalMatch) {
			const s = octalMatch[1];
			digits = [Number(s[0]), Number(s[1]), Number(s[2])];
		} else {
			const sym =
				raw.length === 10 && /^[d\-lcbps]/.test(raw) ? raw.slice(1) : raw;
			if (sym.length === 9) {
				const a = symbolicToDigit(sym.slice(0, 3));
				const b = symbolicToDigit(sym.slice(3, 6));
				const c = symbolicToDigit(sym.slice(6, 9));
				if (a !== null && b !== null && c !== null) {
					digits = [a, b, c];
				}
			}
		}

		if (!digits) {
			await editReply(interaction, client, {
				components: [
					errorContainer(t(locale, "utility.chmod.invalid"), locale),
				],
				flags: MessageFlags.IsComponentsV2,
			});
			return;
		}

		const [owner, group, pub] = digits;
		const octal = `${owner}${group}${pub}`;
		const symbolic = `${digitToSymbolic(owner)}${digitToSymbolic(group)}${digitToSymbolic(pub)}`;

		await editReply(interaction, client, {
			components: [
				baseContainer([
					TextDisplay(`### ${t(locale, "utility.chmod.title")}`),
					TextDisplay(
						`\`${octal}\` · \`${symbolic}\` · \`chmod ${octal} <file>\``,
					),
					Separator(),
					TextDisplay(
						[
							`- **${t(locale, "utility.chmod.owner")} (\`${owner}\`):** ${describeDigit(owner)}`,
							`- **${t(locale, "utility.chmod.group")} (\`${group}\`):** ${describeDigit(group)}`,
							`- **${t(locale, "utility.chmod.public")} (\`${pub}\`):** ${describeDigit(pub)}`,
						].join("\n"),
					),
				]),
			],
			flags: MessageFlags.IsComponentsV2,
		});
	},
};

export default command;
