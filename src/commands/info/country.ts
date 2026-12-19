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
	baseSection,
	errorContainer,
	Separator,
	TextDisplay,
	Thumbnail,
	ThumbnailSize,
} from "../../utils/components.js";
import { popcatJson } from "../../utils/popcat.js";

interface CountryInfo {
	name?: string;
	capital?: string;
	region?: string;
	population?: string;
	area?: string;
	currency?: { name?: string; symbol?: string; short?: string };
	flag?: string;
	calling_code?: string;
	domain?: string;
}

const command: Command = {
	data: slashCommand(["info", "country"], "Look up country information.", [
		stringOption("name", "Country name", true, { maxLength: 80 }),
	]),
	cooldown: 8_000,

	execute: async (interaction, client) => {
		const locale = resolveLocale(interaction);
		const name = (getStringOption(interaction, "name") ?? "").trim();
		if (!name) {
			await editReply(interaction, client, {
				components: [
					errorContainer(t(locale, "info.country.missingName"), locale),
				],
				flags: MessageFlags.IsComponentsV2,
			});
			return;
		}

		try {
			const c = await popcatJson<CountryInfo>(
				`/countries/${encodeURIComponent(name)}`,
			);
			const unknown = t(locale, "info.country.unknown");

			const header = TextDisplay(`### ${(c.name || name).slice(0, 200)}`);
			const currencyStr = c.currency?.name
				? `${c.currency.name} (${c.currency.short ?? ""}${c.currency.symbol ? ` ${c.currency.symbol}` : ""})`
				: unknown;
			const detailsText = [
				`**${t(locale, "info.country.capital")}:** ${c.capital ?? unknown}`,
				`**${t(locale, "info.country.region")}:** ${c.region ?? unknown}`,
				`**${t(locale, "info.country.population")}:** ${c.population ?? unknown}`,
				`**${t(locale, "info.country.area")}:** ${c.area ?? unknown}`,
				`**${t(locale, "info.country.currency")}:** ${currencyStr}`,
				c.calling_code
					? `**${t(locale, "info.country.callingCode")}:** ${c.calling_code}`
					: null,
				c.domain ? `**${t(locale, "info.country.tld")}:** ${c.domain}` : null,
			]
				.filter(Boolean)
				.join("\n")
				.slice(0, 3800);
			const details = TextDisplay(detailsText || unknown);

			const rawFlag = c.flag?.trim();
			const flagUrl =
				rawFlag && /^https?:\/\/\S+$/i.test(rawFlag) && rawFlag.length <= 2048
					? rawFlag
					: null;
			const children = flagUrl
				? [
						baseSection(
							[header, details],
							Thumbnail("flag", flagUrl, ThumbnailSize.Medium),
						),
					]
				: [header, Separator(), details];

			await editReply(interaction, client, {
				components: [baseContainer(children)],
				flags: MessageFlags.IsComponentsV2,
			});
		} catch {
			await editReply(interaction, client, {
				components: [
					errorContainer(
						t(locale, "info.country.notFound", { name: name.slice(0, 64) }),
						locale,
					),
				],
				flags: MessageFlags.IsComponentsV2,
			});
		}
	},
};

export default command;
