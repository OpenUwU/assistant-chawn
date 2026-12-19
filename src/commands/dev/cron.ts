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

const DAY_NAMES = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const MONTH_NAMES = [
	"",
	"Jan",
	"Feb",
	"Mar",
	"Apr",
	"May",
	"Jun",
	"Jul",
	"Aug",
	"Sep",
	"Oct",
	"Nov",
	"Dec",
];

function parseField(raw: string, min: number, max: number): Set<number> | null {
	const out = new Set<number>();
	for (const part of raw.split(",")) {
		if (!part) return null;
		const [rangeRaw, stepRaw] = part.split("/");
		if (!rangeRaw) return null;
		const step = stepRaw === undefined ? 1 : Number(stepRaw);
		if (!stepRaw?.length && stepRaw !== undefined) return null;
		if (!Number.isInteger(step) || step < 1) return null;

		let start: number;
		let end: number;
		if (rangeRaw === "*") {
			start = min;
			end = max;
		} else if (rangeRaw.includes("-")) {
			const parts = rangeRaw.split("-");
			if (parts.length !== 2 || !parts[0] || !parts[1]) return null;
			const [a, b] = parts.map(Number);
			if (!Number.isInteger(a) || !Number.isInteger(b) || a > b) return null;
			start = a;
			end = b;
		} else {
			if (!/^\d+$/.test(rangeRaw)) return null;
			const val = Number(rangeRaw);
			if (!Number.isInteger(val)) return null;
			start = val;
			end = val;
		}

		if (start < min || end > max) return null;
		for (let v = start; v <= end; v += step) {
			out.add(v);
		}
	}
	return out.size > 0 ? out : null;
}

function describeField(
	raw: string,
	unit: string,
	names?: readonly string[],
): string {
	if (raw === "*") return `every ${unit}`;
	if (raw.startsWith("*/")) return `every ${raw.slice(2)} ${unit}(s)`;
	if (names && /^\d+$/.test(raw)) {
		const idx = Number(raw);
		if (names[idx]) return `${names[idx]}`;
	}
	return `${unit} ${raw}`;
}

function getNextRuns(
	mins: Set<number>,
	hours: Set<number>,
	doms: Set<number>,
	months: Set<number>,
	dows: Set<number>,
	domAny: boolean,
	dowAny: boolean,
	count = 5,
): number[] {
	const runs: number[] = [];
	const cur = new Date();
	cur.setUTCSeconds(0, 0);
	cur.setUTCMinutes(cur.getUTCMinutes() + 1);

	const limit = 525_600;
	for (let i = 0; i < limit && runs.length < count; i++) {
		const month = cur.getUTCMonth() + 1;
		const dom = cur.getUTCDate();
		const dow = cur.getUTCDay();
		const hour = cur.getUTCHours();
		const min = cur.getUTCMinutes();

		const domMatch = doms.has(dom);
		const dowMatch = dows.has(dow);
		const dayMatch =
			domAny && dowAny
				? true
				: domAny
					? dowMatch
					: dowAny
						? domMatch
						: domMatch || dowMatch;

		if (months.has(month) && dayMatch && hours.has(hour) && mins.has(min)) {
			runs.push(Math.floor(cur.getTime() / 1000));
		}
		cur.setUTCMinutes(cur.getUTCMinutes() + 1);
	}
	return runs;
}

const command: Command = {
	data: slashCommand(
		["dev", "cron"],
		"Explain a 5-field cron expression and show its next 5 run times.",
		[
			stringOption(
				"expression",
				"5-field cron expression (e.g. */15 * * * *)",
				true,
			),
		],
	),
	cooldown: 3_000,

	execute: async (interaction: APIInteraction, client: BotClient) => {
		const locale = resolveLocale(interaction);
		const expr = (getStringOption(interaction, "expression") ?? "")
			.trim()
			.replace(/\s+/g, " ");
		const parts = expr.split(" ");

		if (parts.length !== 5) {
			await editReply(interaction, client, {
				components: [errorContainer(t(locale, "utility.cron.invalid"), locale)],
				flags: MessageFlags.IsComponentsV2,
			});
			return;
		}

		const [minRaw, hourRaw, domRaw, monthRaw, dowRaw] = parts;
		const mins = parseField(minRaw, 0, 59);
		const hours = parseField(hourRaw, 0, 23);
		const doms = parseField(domRaw, 1, 31);
		const months = parseField(monthRaw, 1, 12);
		const dows = parseField(dowRaw, 0, 6);

		if (!mins || !hours || !doms || !months || !dows) {
			await editReply(interaction, client, {
				components: [errorContainer(t(locale, "utility.cron.invalid"), locale)],
				flags: MessageFlags.IsComponentsV2,
			});
			return;
		}

		const summary = [
			describeField(minRaw, "minute"),
			describeField(hourRaw, "hour"),
			describeField(domRaw, "day"),
			describeField(monthRaw, "month", MONTH_NAMES),
			describeField(dowRaw, "weekday", DAY_NAMES),
		].join(" · ");

		const runs = getNextRuns(
			mins,
			hours,
			doms,
			months,
			dows,
			domRaw === "*",
			dowRaw === "*",
			5,
		);

		const runsText =
			runs.length > 0
				? runs
						.map((sec, i) => `**${i + 1}.** <t:${sec}:f> (<t:${sec}:R>)`)
						.join("\n")
				: t(locale, "utility.cron.noRuns");

		await editReply(interaction, client, {
			components: [
				baseContainer([
					TextDisplay(`### ${t(locale, "utility.cron.title")}`),
					TextDisplay(`\`${expr}\` (UTC)\n-# ${summary}`),
					Separator(),
					TextDisplay(`**${t(locale, "utility.cron.nextRuns")}**\n${runsText}`),
				]),
			],
			flags: MessageFlags.IsComponentsV2,
		});
	},
};

export default command;
