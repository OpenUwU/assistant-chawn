/**
 * Credits: The OpenUwU Project
 * Author:  @bre4d777 and collaborators
 * Project: Assistant Chawn
 * github.com/openUwU/assistant-chawn
 */

import {
	numberOption,
	slashCommand,
	stringOption,
	subcommand,
} from "../../discord/builders.js";
import type { BotClient } from "../../discord/client.js";
import { type APIInteraction, MessageFlags } from "../../discord/types.js";
import { resolveLocale, t } from "../../lib/i18n.js";
import {
	editReply,
	getFocusedOption,
	getIntegerOption,
	getStringOption,
	getSubcommand,
	respondAutocomplete,
} from "../../lib/interactions.js";
import type { Command } from "../../types/index.js";
import {
	baseContainer,
	baseSection,
	errorContainer,
	TextDisplay,
	Thumbnail,
	ThumbnailSize,
} from "../../utils/components.js";

type UnitCategory = "temp" | "length" | "weight" | "data";

interface UnitDef {
	id: string;
	label: string;
	cat: UnitCategory;
	factor: number; // multiplier to base unit (m, g, B)
}

const UNITS: UnitDef[] = [
	// Temperature
	{ id: "c", label: "Celsius (°C)", cat: "temp", factor: 1 },
	{ id: "f", label: "Fahrenheit (°F)", cat: "temp", factor: 1 },
	{ id: "k", label: "Kelvin (K)", cat: "temp", factor: 1 },
	// Length (base: m)
	{ id: "mm", label: "Millimeter (mm)", cat: "length", factor: 0.001 },
	{ id: "cm", label: "Centimeter (cm)", cat: "length", factor: 0.01 },
	{ id: "m", label: "Meter (m)", cat: "length", factor: 1 },
	{ id: "km", label: "Kilometer (km)", cat: "length", factor: 1000 },
	{ id: "in", label: "Inch (in)", cat: "length", factor: 0.0254 },
	{ id: "ft", label: "Foot (ft)", cat: "length", factor: 0.3048 },
	{ id: "yd", label: "Yard (yd)", cat: "length", factor: 0.9144 },
	{ id: "mi", label: "Mile (mi)", cat: "length", factor: 1609.344 },
	// Weight (base: g)
	{ id: "mg", label: "Milligram (mg)", cat: "weight", factor: 0.001 },
	{ id: "g", label: "Gram (g)", cat: "weight", factor: 1 },
	{ id: "kg", label: "Kilogram (kg)", cat: "weight", factor: 1000 },
	{ id: "oz", label: "Ounce (oz)", cat: "weight", factor: 28.349523125 },
	{ id: "lb", label: "Pound (lb)", cat: "weight", factor: 453.59237 },
	// Data (base: B)
	{ id: "b", label: "Byte (B)", cat: "data", factor: 1 },
	{ id: "kb", label: "Kilobyte (KB)", cat: "data", factor: 1024 },
	{ id: "mb", label: "Megabyte (MB)", cat: "data", factor: 1024 ** 2 },
	{ id: "gb", label: "Gigabyte (GB)", cat: "data", factor: 1024 ** 3 },
	{ id: "tb", label: "Terabyte (TB)", cat: "data", factor: 1024 ** 4 },
];

const ALIASES: Record<string, string> = {
	celsius: "c",
	fahrenheit: "f",
	kelvin: "k",
	meter: "m",
	meters: "m",
	kilometer: "km",
	kilometers: "km",
	inch: "in",
	inches: "in",
	foot: "ft",
	feet: "ft",
	yard: "yd",
	yards: "yd",
	mile: "mi",
	miles: "mi",
	gram: "g",
	grams: "g",
	kilogram: "kg",
	kilograms: "kg",
	ounce: "oz",
	ounces: "oz",
	pound: "lb",
	pounds: "lb",
	lbs: "lb",
	byte: "b",
	bytes: "b",
};

const UNIT_MAP = new Map<string, UnitDef>();
for (const u of UNITS) {
	UNIT_MAP.set(u.id, u);
}

function resolveUnit(raw: string): UnitDef | null {
	const key = raw.trim().toLowerCase();
	const mapped = ALIASES[key] ?? key;
	return UNIT_MAP.get(mapped) ?? null;
}

function convertTemp(value: number, from: string, to: string): number {
	const c =
		from === "c"
			? value
			: from === "f"
				? ((value - 32) * 5) / 9
				: value - 273.15;
	if (to === "c") return c;
	if (to === "f") return (c * 9) / 5 + 32;
	return c + 273.15;
}

function formatNum(n: number): string {
	const rounded = Number(n.toPrecision(10));
	return Number.isInteger(rounded)
		? rounded.toString()
		: rounded.toString().replace(/(\.\d*?[1-9])0+$/, "$1");
}

const DISCORD_EPOCH = 1420070400000n;

const command: Command = {
	data: slashCommand(
		["utility", "convert"],
		"Convert units or resolve a Discord ID to a user.",
		[
			subcommand("unit", "Convert temperature, length, weight, or data", [
				numberOption("value", "Numeric value to convert", true),
				stringOption("from", "Source unit (e.g. km, lb, c, mb)", true, {
					autocomplete: true,
				}),
				stringOption("to", "Target unit (e.g. mi, kg, f, gb)", true, {
					autocomplete: true,
				}),
			]),
			subcommand("id2user", "Look up a Discord user by ID", [
				stringOption("id", "Discord User ID", true),
			]),
		],
	),

	autocomplete: async (interaction: APIInteraction, client: BotClient) => {
		const focused = getFocusedOption(interaction);
		const query = (focused?.value ?? "").trim().toLowerCase();

		const choices = UNITS.filter(
			(u) =>
				!query || u.id.includes(query) || u.label.toLowerCase().includes(query),
		)
			.slice(0, 25)
			.map((u) => ({ name: u.label, value: u.id }));

		await respondAutocomplete(interaction, client, choices);
	},

	cooldown: 3_000,
	execute: async (interaction: APIInteraction, client: BotClient) => {
		const locale = resolveLocale(interaction);
		const sub = getSubcommand(interaction);

		if (sub === "unit") {
			const value = getIntegerOption(interaction, "value");
			const fromRaw = getStringOption(interaction, "from") ?? "";
			const toRaw = getStringOption(interaction, "to") ?? "";

			if (value === null || !Number.isFinite(value)) {
				await editReply(interaction, client, {
					components: [
						errorContainer(t(locale, "utility.convert.invalidValue"), locale),
					],
					flags: MessageFlags.IsComponentsV2,
				});
				return;
			}

			const fromUnit = resolveUnit(fromRaw);
			const toUnit = resolveUnit(toRaw);
			if (!fromUnit || !toUnit) {
				await editReply(interaction, client, {
					components: [
						errorContainer(t(locale, "utility.convert.unknownUnit"), locale),
					],
					flags: MessageFlags.IsComponentsV2,
				});
				return;
			}

			if (fromUnit.cat !== toUnit.cat) {
				await editReply(interaction, client, {
					components: [
						errorContainer(
							t(locale, "utility.convert.incompatible", {
								from: fromUnit.id,
								to: toUnit.id,
							}),
							locale,
						),
					],
					flags: MessageFlags.IsComponentsV2,
				});
				return;
			}

			const result =
				fromUnit.cat === "temp"
					? convertTemp(value, fromUnit.id, toUnit.id)
					: (value * fromUnit.factor) / toUnit.factor;

			if (!Number.isFinite(result)) {
				await editReply(interaction, client, {
					components: [
						errorContainer(t(locale, "utility.convert.invalidValue"), locale),
					],
					flags: MessageFlags.IsComponentsV2,
				});
				return;
			}

			await editReply(interaction, client, {
				content: `\`${formatNum(value)} ${fromUnit.id.toUpperCase()}\` = **\`${formatNum(result)} ${toUnit.id.toUpperCase()}\`**`,
			});
			return;
		}

		if (sub === "id2user") {
			const id = (getStringOption(interaction, "id") ?? "").trim();
			if (!/^\d{17,22}$/.test(id)) {
				await editReply(interaction, client, {
					components: [
						errorContainer(t(locale, "utility.convert.invalidId"), locale),
					],
					flags: MessageFlags.IsComponentsV2,
				});
				return;
			}

			try {
				const user = await client.rest.getUser(id);
				const createdSec = Number(
					((BigInt(user.id) >> 22n) + DISCORD_EPOCH) / 1000n,
				);
				const avatarUrl = user.avatar
					? `https://cdn.discordapp.com/avatars/${user.id}/${user.avatar}.${user.avatar.startsWith("a_") ? "gif" : "png"}?size=512`
					: `https://cdn.discordapp.com/embed/avatars/${Number((BigInt(user.id) >> 22n) % 6n)}.png`;
				const displayName = user.global_name ?? user.username;

				await editReply(interaction, client, {
					components: [
						baseContainer([
							baseSection(
								[
									TextDisplay(`### ${displayName}`),
									TextDisplay(
										`- ${t(locale, "utility.convert.usernameLabel")}: \`@${user.username}\`\n` +
											`- ID: \`${user.id}\`\n` +
											`- ${t(locale, "utility.convert.botLabel")}: **${user.bot ? t(locale, "utility.convert.yes") : t(locale, "utility.convert.no")}**\n` +
											`- ${t(locale, "utility.convert.createdLabel")}: <t:${createdSec}:R>`,
									),
								],
								Thumbnail(user.username, avatarUrl, ThumbnailSize.Medium),
							),
						]),
					],
					flags: MessageFlags.IsComponentsV2,
				});
			} catch {
				await editReply(interaction, client, {
					components: [
						errorContainer(t(locale, "utility.convert.userNotFound"), locale),
					],
					flags: MessageFlags.IsComponentsV2,
				});
			}
		}
	},
};

export default command;
