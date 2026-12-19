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

interface WeatherEntry {
	location?: { name?: string; degreetype?: string };
	current?: {
		temperature?: string;
		skytext?: string;
		feelslike?: string;
		humidity?: string;
		winddisplay?: string;
		imageUrl?: string;
		observationtime?: string;
	};
}

const command: Command = {
	data: slashCommand(["info", "weather"], "Check current weather for a city.", [
		stringOption("location", "City or location name", true, { maxLength: 100 }),
	]),
	cooldown: 8_000,

	execute: async (interaction, client) => {
		const locale = resolveLocale(interaction);
		const location = (getStringOption(interaction, "location") ?? "").trim();
		if (!location) {
			await editReply(interaction, client, {
				components: [
					errorContainer(t(locale, "info.weather.missingLocation"), locale),
				],
				flags: MessageFlags.IsComponentsV2,
			});
			return;
		}

		try {
			const list = await popcatJson<WeatherEntry[]>(
				`/weather?q=${encodeURIComponent(location)}`,
			);
			const first = Array.isArray(list) ? list[0] : undefined;
			if (!first?.current) {
				throw new Error("Weather not found");
			}

			const deg = first.location?.degreetype ?? "C";
			const locName = (first.location?.name || location).slice(0, 200);
			const cur = first.current;
			const unknown = t(locale, "info.weather.unknown");

			const header = TextDisplay(
				`### ${t(locale, "info.weather.title", { location: locName })}`.slice(
					0,
					4000,
				),
			);
			const detailsText = [
				`**${t(locale, "info.weather.condition")}:** ${cur.skytext ?? unknown}`,
				`**${t(locale, "info.weather.temperature")}:** ${cur.temperature ?? "?"}°${deg} ${t(locale, "info.weather.feelsLike", { feels: cur.feelslike ?? "?", deg })}`,
				`**${t(locale, "info.weather.humidity")}:** ${cur.humidity ?? "?"}%`,
				`**${t(locale, "info.weather.wind")}:** ${cur.winddisplay ?? unknown}`,
			]
				.join("\n")
				.slice(0, 3800);
			const details = TextDisplay(detailsText);

			const rawImage = cur.imageUrl?.trim();
			const imageUrl =
				rawImage &&
				/^https?:\/\/\S+$/i.test(rawImage) &&
				rawImage.length <= 2048
					? rawImage
					: null;
			const children = imageUrl
				? [
						baseSection(
							[header, details],
							Thumbnail("weather", imageUrl, ThumbnailSize.Small),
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
						t(locale, "info.weather.notFound", {
							location: location.slice(0, 64),
						}),
						locale,
					),
				],
				flags: MessageFlags.IsComponentsV2,
			});
		}
	},
};

export default command;
