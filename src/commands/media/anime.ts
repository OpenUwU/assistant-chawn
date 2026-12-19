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
	ActionRow,
	baseContainer,
	baseSection,
	Collapsible,
	errorContainer,
	linkButton,
	Separator,
	TextDisplay,
	Thumbnail,
	ThumbnailSize,
} from "../../utils/components.js";

const ANILIST_QUERY = `
query ($search: String, $type: MediaType) {
  Media(search: $search, type: $type) {
    title { romaji english }
    format
    status
    episodes
    chapters
    averageScore
    seasonYear
    genres
    description(asHtml: false)
    siteUrl
    coverImage { large }
  }
}
`;

interface AniListResponse {
	data?: {
		Media?: {
			title?: { romaji?: string | null; english?: string | null };
			format?: string | null;
			status?: string | null;
			episodes?: number | null;
			chapters?: number | null;
			averageScore?: number | null;
			seasonYear?: number | null;
			genres?: string[] | null;
			description?: string | null;
			siteUrl?: string | null;
			coverImage?: { large?: string | null };
		} | null;
	};
}

function cleanDescription(raw: string | null | undefined): string {
	if (!raw) return "";
	return raw
		.replace(/<br\s*\/?>/gi, "\n")
		.replace(/<[^>]+>/g, "")
		.replace(/\n{3,}/g, "\n\n")
		.trim()
		.slice(0, 1500);
}

const command: Command = {
	data: slashCommand(
		["media", "anime"],
		"Search an anime or manga on AniList.",
		[
			stringOption("query", "Anime or manga title", true),
			stringOption("type", "Media type", false, {
				choices: [
					{ name: "Anime", value: "ANIME" },
					{ name: "Manga", value: "MANGA" },
				],
			}),
		],
	),
	cooldown: 5_000,

	execute: async (interaction: APIInteraction, client: BotClient) => {
		const locale = resolveLocale(interaction);
		const query = (getStringOption(interaction, "query") ?? "").trim();
		const type = getStringOption(interaction, "type") ?? "ANIME";

		if (!query) {
			await editReply(interaction, client, {
				components: [
					errorContainer(t(locale, "info.anime.missingQuery"), locale),
				],
				flags: MessageFlags.IsComponentsV2,
			});
			return;
		}

		try {
			const res = await fetch("https://graphql.anilist.co", {
				method: "POST",
				headers: {
					"Content-Type": "application/json",
					Accept: "application/json",
				},
				body: JSON.stringify({
					query: ANILIST_QUERY,
					variables: { search: query, type },
				}),
				signal: AbortSignal.timeout(10_000),
			});
			if (!res.ok) {
				await res.body?.cancel().catch(() => {});
				throw new Error(`HTTP ${res.status}`);
			}
			const json = (await res.json()) as AniListResponse;
			const m = json.data?.Media;
			if (!m) {
				await editReply(interaction, client, {
					components: [
						errorContainer(
							t(locale, "info.anime.notFound", { query: query.slice(0, 64) }),
							locale,
						),
					],
					flags: MessageFlags.IsComponentsV2,
				});
				return;
			}

			const title = m.title?.english || m.title?.romaji || query;
			const na = t(locale, "info.anime.na");
			const metaLines = [
				`> **${t(locale, "info.anime.format")}:** ${m.format ?? na}${m.seasonYear ? ` (${m.seasonYear})` : ""}`,
				`> **${t(locale, "info.anime.status")}:** ${m.status ?? na}`,
				`> **${t(locale, "info.anime.score")}:** ${m.averageScore !== null && m.averageScore !== undefined ? `${m.averageScore}/100` : na}`,
				type === "MANGA"
					? `> **${t(locale, "info.anime.chapters")}:** ${m.chapters ?? na}`
					: `> **${t(locale, "info.anime.episodes")}:** ${m.episodes ?? na}`,
				m.genres?.length
					? `> **${t(locale, "info.anime.genres")}:** ${m.genres.slice(0, 5).join(", ")}`
					: null,
			]
				.filter(Boolean)
				.join("\n");

			const cover = m.coverImage?.large?.trim();
			const children = [
				cover
					? baseSection(
							[
								TextDisplay(`### ${title.slice(0, 200)}`),
								TextDisplay(metaLines),
							],
							Thumbnail("cover", cover, ThumbnailSize.Medium),
						)
					: TextDisplay(`### ${title.slice(0, 200)}\n${metaLines}`),
			];

			const synopsis = cleanDescription(m.description);
			if (synopsis) {
				children.push(
					Collapsible([
						{
							label: t(locale, "info.anime.synopsis"),
							expanded: false,
							components: [TextDisplay(synopsis)],
						},
					]),
				);
			}

			if (m.siteUrl && m.siteUrl.length <= 512) {
				if (!synopsis) children.push(Separator());
				children.push(
					ActionRow([linkButton(t(locale, "info.anime.openBtn"), m.siteUrl)]),
				);
			}

			await editReply(interaction, client, {
				components: [baseContainer(children)],
				flags: MessageFlags.IsComponentsV2,
			});
		} catch {
			await editReply(interaction, client, {
				components: [
					errorContainer(
						t(locale, "info.anime.notFound", { query: query.slice(0, 64) }),
						locale,
					),
				],
				flags: MessageFlags.IsComponentsV2,
			});
		}
	},
};

export default command;
