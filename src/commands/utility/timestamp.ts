/**
 * Credits: The OpenUwU Project
 * Author:  @bre4d777 and collaborators
 * Project: Assistant Chawn
 * github.com/openUwU/assistant-chawn
 */

import { slashCommand, stringOption } from "../../discord/builders.js";
import { MessageFlags } from "../../discord/types.js";
import { resolveLocale, t } from "../../lib/i18n.js";
import { editReply, getStringOption } from "../../lib/interactions.js";
import type { Command } from "../../types/index.js";
import {
	baseContainer,
	errorContainer,
	Separator,
	TextDisplay,
} from "../../utils/components.js";

function parseTimeInput(raw: string): number | null {
	const input = raw.trim().toLowerCase();
	if (!input || input === "now") return Math.floor(Date.now() / 1000);

	if (/^\d{10}$/.test(input)) return Number(input);
	if (/^\d{13}$/.test(input)) return Math.floor(Number(input) / 1000);

	const relMatch = /^([+-]?\d+(?:\.\d+)?)\s*([smhdw])$/.exec(input);
	if (relMatch) {
		const amount = Number(relMatch[1]);
		const unit = relMatch[2];
		const mult: Record<string, number> = {
			s: 1,
			m: 60,
			h: 3600,
			d: 86400,
			w: 604800,
		};
		return Math.floor(Date.now() / 1000 + amount * mult[unit]);
	}

	const parsed = Date.parse(raw.trim());
	if (!Number.isNaN(parsed)) return Math.floor(parsed / 1000);
	return null;
}

const FORMAT_CODES = ["R", "t", "T", "d", "D", "f", "F"] as const;

const command: Command = {
	data: slashCommand(
		["utility", "timestamp"],
		"Generate copyable Discord timestamp tags.",
		[
			stringOption(
				"time",
				"Date, unix timestamp, or relative (e.g. now, +2h, -1d, 2026-12-25)",
				false,
			),
		],
	),

	execute: async (interaction, client) => {
		const locale = resolveLocale(interaction);
		const raw = getStringOption(interaction, "time") ?? "now";
		const unix = parseTimeInput(raw);

		if (
			unix === null ||
			!Number.isSafeInteger(unix) ||
			Math.abs(unix) > 8_640_000_000_000
		) {
			await editReply(interaction, client, {
				components: [
					errorContainer(t(locale, "utility.timestamp.parseError"), locale),
				],
				flags: MessageFlags.IsComponentsV2,
			});
			return;
		}

		const lines = FORMAT_CODES.map(
			(code) =>
				`**${t(locale, `utility.timestamp.formats.${code}`)}:** \`<t:${unix}:${code}>\` -> <t:${unix}:${code}>`,
		);

		await editReply(interaction, client, {
			components: [
				baseContainer([
					TextDisplay(`### ${t(locale, "utility.timestamp.title", { unix })}`),
					Separator(),
					TextDisplay(lines.join("\n")),
				]),
			],
			flags: MessageFlags.IsComponentsV2,
		});
	},
};

export default command;
