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
	ActionRow,
	baseContainer,
	baseSection,
	errorContainer,
	linkButton,
	Separator,
	TextDisplay,
	Thumbnail,
} from "../../utils/components.js";
import { popcatJson } from "../../utils/popcat.js";

interface ImdbMovie {
	title?: string;
	year?: string | number;
	rated?: string;
	runtime?: string;
	genres?: string;
	director?: string;
	actors?: string;
	plot?: string;
	poster?: string;
	imdburl?: string;
	rating?: string;
	ratings?: Array<{ source?: string; value?: string }>;
}

const command: Command = {
	data: slashCommand(["info", "imdb"], "Look up a movie or TV show on IMDb.", [
		stringOption("title", "Movie or TV show title", true, { maxLength: 100 }),
	]),
	cooldown: 8_000,

	execute: async (interaction, client) => {
		const locale = resolveLocale(interaction);
		const title = (getStringOption(interaction, "title") ?? "").trim();
		if (!title) {
			await editReply(interaction, client, {
				components: [
					errorContainer(t(locale, "info.imdb.missingTitle"), locale),
				],
				flags: MessageFlags.IsComponentsV2,
			});
			return;
		}

		try {
			const m = await popcatJson<ImdbMovie>(
				`/imdb?q=${encodeURIComponent(title)}`,
			);
			const na = t(locale, "info.imdb.na");

			const ratingText =
				m.ratings && m.ratings.length > 0
					? m.ratings
							.slice(0, 3)
							.map((r) => `${r.source}: ${r.value}`)
							.join(" | ")
					: m.rating
						? `IMDb: ${m.rating}`
						: na;

			const header = TextDisplay(
				`### ${m.title ?? title}${m.year ? ` (${m.year})` : ""}`,
			);
			const detailsText = [
				m.plot ? `> ${m.plot.slice(0, 400)}` : null,
				`**${t(locale, "info.imdb.rated")}:** ${m.rated ?? na} • **${t(locale, "info.imdb.runtime")}:** ${m.runtime ?? na}`,
				m.genres ? `**${t(locale, "info.imdb.genres")}:** ${m.genres}` : null,
				m.director
					? `**${t(locale, "info.imdb.director")}:** ${m.director}`
					: null,
				`**${t(locale, "info.imdb.ratings")}:** ${ratingText}`,
			]
				.filter(Boolean)
				.join("\n")
				.slice(0, 3800);
			const details = TextDisplay(detailsText);

			const posterUrl =
				m.poster && /^https?:\/\//i.test(m.poster) ? m.poster : null;
			const imdbUrl =
				m.imdburl && /^https?:\/\//i.test(m.imdburl) ? m.imdburl : null;
			const children = [
				posterUrl
					? baseSection([header, details], Thumbnail("poster", posterUrl))
					: header,
				...(!posterUrl ? [Separator(), details] : []),
				...(imdbUrl
					? [
							Separator(),
							ActionRow([linkButton(t(locale, "info.imdb.imdbBtn"), imdbUrl)]),
						]
					: []),
			];

			await editReply(interaction, client, {
				components: [baseContainer(children)],
				flags: MessageFlags.IsComponentsV2,
			});
		} catch {
			await editReply(interaction, client, {
				components: [
					errorContainer(
						t(locale, "info.imdb.notFound", { title: title.slice(0, 64) }),
						locale,
					),
				],
				flags: MessageFlags.IsComponentsV2,
			});
		}
	},
};

export default command;
