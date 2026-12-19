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

interface PeriodicElement {
	name?: string;
	symbol?: string;
	atomic_number?: number;
	atomic_mass?: number;
	period?: number;
	phase?: string;
	discovered_by?: string;
	summary?: string;
	image?: string;
}

const command: Command = {
	data: slashCommand(["info", "element"], "Look up a periodic table element.", [
		stringOption("element", "Element name, symbol, or atomic number", true, {
			maxLength: 50,
		}),
	]),
	cooldown: 8_000,

	execute: async (interaction, client) => {
		const locale = resolveLocale(interaction);
		const query = (getStringOption(interaction, "element") ?? "").trim();
		if (!query) {
			await editReply(interaction, client, {
				components: [
					errorContainer(t(locale, "info.element.missingQuery"), locale),
				],
				flags: MessageFlags.IsComponentsV2,
			});
			return;
		}

		try {
			const el = await popcatJson<PeriodicElement>(
				`/periodic-table?element=${encodeURIComponent(query)}`,
			);

			const header = TextDisplay(
				`### ${(el.name || query).slice(0, 200)} (${(el.symbol || "?").slice(0, 20)})`,
			);
			const detailsText = [
				`**${t(locale, "info.element.atomicNumber")}:** ${el.atomic_number ?? "?"}`,
				`**${t(locale, "info.element.atomicMass")}:** ${el.atomic_mass ?? "?"}`,
				`**${t(locale, "info.element.period")}:** ${el.period ?? "?"} • **${t(locale, "info.element.phase")}:** ${el.phase ?? "?"}`,
				el.discovered_by
					? `**${t(locale, "info.element.discoveredBy")}:** ${el.discovered_by}`
					: null,
				el.summary ? `\n> ${el.summary.slice(0, 500)}` : null,
			]
				.filter(Boolean)
				.join("\n")
				.slice(0, 3800);
			const details = TextDisplay(detailsText);

			const rawImage = el.image?.trim();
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
							Thumbnail("element", imageUrl, ThumbnailSize.Small),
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
						t(locale, "info.element.notFound", { query: query.slice(0, 50) }),
						locale,
					),
				],
				flags: MessageFlags.IsComponentsV2,
			});
		}
	},
};

export default command;
