/**
 * Credits: The OpenUwU Project
 * Author:  @bre4d777 and collaborators
 * Project: Assistant Chawn
 * github.com/openUwU/assistant-chawn
 */

import {
	getUserTimezone,
	setUserTimezone,
	type SupportedLocale,
} from "../../db/users.js";
import {
	slashCommand,
	stringOption,
	subcommand,
	userOption,
} from "../../discord/builders.js";
import type { BotClient } from "../../discord/client.js";
import { type APIInteraction, MessageFlags } from "../../discord/types.js";
import { resolveLocale, t } from "../../lib/i18n.js";
import {
	editReply,
	getFocusedOption,
	getInteractionUser,
	getStringOption,
	getSubcommand,
	getUserOption,
	respondAutocomplete,
} from "../../lib/interactions.js";
import type { Command } from "../../types/index.js";
import {
	baseContainer,
	errorContainer,
	Separator,
	TextDisplay,
} from "../../utils/components.js";

const ALL_TIMEZONES: string[] = (() => {
	try {
		return Intl.supportedValuesOf("timeZone");
	} catch {
		return ["UTC", "America/New_York", "Europe/London", "Asia/Tokyo"];
	}
})();

const TZ_MAP = new Map<string, string>();
for (const tz of ALL_TIMEZONES) {
	TZ_MAP.set(tz.toLowerCase(), tz);
}

function resolveTimezone(raw: string): string | null {
	const trimmed = raw.trim();
	if (!trimmed) return null;
	const exact = TZ_MAP.get(trimmed.toLowerCase());
	if (exact) return exact;
	try {
		new Intl.DateTimeFormat("en-US", { timeZone: trimmed });
		return trimmed;
	} catch {
		return null;
	}
}

const INTL_LOCALE: Record<SupportedLocale, string> = {
	en: "en-US",
	es: "es-ES",
	fr: "fr-FR",
	pt: "pt-BR",
	de: "de-DE",
	ja: "ja-JP",
	hi: "hi-IN",
};

function formatInTimezone(tz: string, locale: SupportedLocale): string {
	const now = new Date();
	const loc = INTL_LOCALE[locale];
	const timeStr = new Intl.DateTimeFormat(loc, {
		timeZone: tz,
		hour: "2-digit",
		minute: "2-digit",
		second: "2-digit",
		hour12: true,
	}).format(now);
	const time24Str = new Intl.DateTimeFormat(loc, {
		timeZone: tz,
		hour: "2-digit",
		minute: "2-digit",
		hour12: false,
	}).format(now);
	const dateStr = new Intl.DateTimeFormat(loc, {
		timeZone: tz,
		weekday: "long",
		year: "numeric",
		month: "short",
		day: "numeric",
	}).format(now);
	const offsetParts = new Intl.DateTimeFormat("en-US", {
		timeZone: tz,
		timeZoneName: "shortOffset",
	}).formatToParts(now);
	const offset =
		offsetParts.find((p) => p.type === "timeZoneName")?.value ?? "";

	return [
		`### ${tz}${offset ? ` (${offset})` : ""}`,
		`- ${t(locale, "utility.timezone.timeLabel")}: **${timeStr}** (\`${time24Str}\`)`,
		`- ${t(locale, "utility.timezone.dateLabel")}: **${dateStr}**`,
	].join("\n");
}

const command: Command = {
	data: slashCommand(
		["utility", "timezone"],
		"Save your timezone and check local times.",
		[
			subcommand("set", "Set or clear your saved timezone", [
				stringOption(
					"zone",
					"IANA timezone (e.g. Asia/Kolkata, UTC) or 'clear'",
					true,
					{ autocomplete: true },
				),
			]),
			subcommand("view", "View current time for a timezone or user", [
				userOption("user", "User whose saved timezone to view", false),
				stringOption("zone", "IANA timezone to check directly", false, {
					autocomplete: true,
				}),
			]),
		],
	),

	autocomplete: async (interaction: APIInteraction, client: BotClient) => {
		const focused = getFocusedOption(interaction);
		const query = (focused?.value ?? "").trim().toLowerCase();

		const choices = ALL_TIMEZONES.filter(
			(tz) => !query || tz.toLowerCase().includes(query),
		)
			.slice(0, 25)
			.map((tz) => ({ name: tz, value: tz }));

		await respondAutocomplete(interaction, client, choices);
	},

	cooldown: 3_000,
	execute: async (interaction: APIInteraction, client: BotClient) => {
		const locale = resolveLocale(interaction);
		const caller = getInteractionUser(interaction);
		const sub = getSubcommand(interaction);

		if (sub === "set") {
			const rawZone = (getStringOption(interaction, "zone") ?? "").trim();
			if (
				rawZone.toLowerCase() === "clear" ||
				rawZone.toLowerCase() === "reset"
			) {
				setUserTimezone(caller.id, null);
				await editReply(interaction, client, {
					components: [
						baseContainer([TextDisplay(t(locale, "utility.timezone.cleared"))]),
					],
					flags: MessageFlags.IsComponentsV2,
				});
				return;
			}

			const tz = resolveTimezone(rawZone);
			if (!tz) {
				await editReply(interaction, client, {
					components: [
						errorContainer(
							t(locale, "utility.timezone.invalid", {
								zone: rawZone.slice(0, 50),
							}),
							locale,
						),
					],
					flags: MessageFlags.IsComponentsV2,
				});
				return;
			}

			setUserTimezone(caller.id, tz);
			await editReply(interaction, client, {
				components: [
					baseContainer([
						TextDisplay(t(locale, "utility.timezone.saved", { zone: tz })),
						Separator(),
						TextDisplay(formatInTimezone(tz, locale)),
					]),
				],
				flags: MessageFlags.IsComponentsV2,
			});
			return;
		}

		const rawZone = getStringOption(interaction, "zone");
		if (rawZone) {
			const tz = resolveTimezone(rawZone);
			if (!tz) {
				await editReply(interaction, client, {
					components: [
						errorContainer(
							t(locale, "utility.timezone.invalid", {
								zone: rawZone.slice(0, 50),
							}),
							locale,
						),
					],
					flags: MessageFlags.IsComponentsV2,
				});
				return;
			}

			await editReply(interaction, client, {
				components: [
					baseContainer([TextDisplay(formatInTimezone(tz, locale))]),
				],
				flags: MessageFlags.IsComponentsV2,
			});
			return;
		}

		const target = getUserOption(interaction, "user") ?? caller;
		const savedTz = getUserTimezone(target.id);
		if (!savedTz) {
			await editReply(interaction, client, {
				components: [
					errorContainer(
						t(
							locale,
							target.id === caller.id
								? "utility.timezone.notSetSelf"
								: "utility.timezone.notSetOther",
							{ user: target.username },
						),
						locale,
					),
				],
				flags: MessageFlags.IsComponentsV2,
			});
			return;
		}

		await editReply(interaction, client, {
			components: [
				baseContainer([
					TextDisplay(
						`-# ${target.username}\n${formatInTimezone(savedTz, locale)}`,
					),
				]),
			],
			flags: MessageFlags.IsComponentsV2,
		});
	},
};

export default command;
