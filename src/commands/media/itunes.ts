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
	errorContainer,
	linkButton,
	Separator,
	TextDisplay,
	Thumbnail,
	ThumbnailSize,
} from "../../utils/components.js";
import { fetchJson } from "../../utils/http.js";

interface ITunesSearchResponse {
	results?: {
		trackName?: string;
		collectionName?: string;
		artistName?: string;
		primaryGenreName?: string;
		releaseDate?: string;
		trackTimeMillis?: number;
		artworkUrl100?: string;
		trackViewUrl?: string;
		collectionViewUrl?: string;
	}[];
}

function formatDuration(ms?: number): string | null {
	if (!ms || ms <= 0) return null;
	const sec = Math.floor(ms / 1000);
	const m = Math.floor(sec / 60);
	const s = sec % 60;
	return `${m}:${String(s).padStart(2, "0")}`;
}

const command: Command = {
	data: slashCommand(
		["media", "itunes"],
		"Search tracks or albums on iTunes.",
		[
			stringOption("query", "Song or album title", true),
			stringOption("type", "Search type", false, {
				choices: [
					{ name: "Song", value: "song" },
					{ name: "Album", value: "album" },
				],
			}),
		],
	),
	cooldown: 5_000,

	execute: async (interaction: APIInteraction, client: BotClient) => {
		const locale = resolveLocale(interaction);
		const query = (getStringOption(interaction, "query") ?? "").trim();
		const entity =
			getStringOption(interaction, "type") === "album" ? "album" : "song";

		if (!query) {
			await editReply(interaction, client, {
				components: [
					errorContainer(t(locale, "info.itunes.missingQuery"), locale),
				],
				flags: MessageFlags.IsComponentsV2,
			});
			return;
		}

		try {
			const data = await fetchJson<ITunesSearchResponse>(
				`https://itunes.apple.com/search?term=${encodeURIComponent(query)}&entity=${entity}&limit=1`,
			);
			const item = data.results?.[0];
			if (!item) {
				await editReply(interaction, client, {
					components: [
						errorContainer(
							t(locale, "info.itunes.notFound", { query: query.slice(0, 64) }),
							locale,
						),
					],
					flags: MessageFlags.IsComponentsV2,
				});
				return;
			}

			const title =
				entity === "album"
					? item.collectionName || query
					: item.trackName || item.collectionName || query;
			const duration = formatDuration(item.trackTimeMillis);
			const releaseSec = item.releaseDate
				? Math.floor(Date.parse(item.releaseDate) / 1000)
				: null;

			const lines = [
				item.artistName
					? `> **${t(locale, "info.itunes.artist")}:** ${item.artistName}`
					: null,
				entity === "song" && item.collectionName
					? `> **${t(locale, "info.itunes.album")}:** ${item.collectionName}`
					: null,
				item.primaryGenreName
					? `> **${t(locale, "info.itunes.genre")}:** ${item.primaryGenreName}`
					: null,
				duration
					? `> **${t(locale, "info.itunes.duration")}:** \`${duration}\``
					: null,
				releaseSec && Number.isFinite(releaseSec)
					? `> **${t(locale, "info.itunes.released")}:** <t:${releaseSec}:D>`
					: null,
			]
				.filter(Boolean)
				.join("\n");

			const artUrl = item.artworkUrl100
				? item.artworkUrl100.replace("100x100bb", "512x512bb")
				: null;
			const viewUrl = item.trackViewUrl || item.collectionViewUrl;

			const children = [
				artUrl
					? baseSection(
							[TextDisplay(`### ${title.slice(0, 200)}`), TextDisplay(lines)],
							Thumbnail("artwork", artUrl, ThumbnailSize.Medium),
						)
					: TextDisplay(`### ${title.slice(0, 200)}\n${lines}`),
			];

			if (viewUrl && viewUrl.length <= 512) {
				children.push(
					Separator(),
					ActionRow([linkButton(t(locale, "info.itunes.openBtn"), viewUrl)]),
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
						t(locale, "info.itunes.notFound", { query: query.slice(0, 64) }),
						locale,
					),
				],
				flags: MessageFlags.IsComponentsV2,
			});
		}
	},
};

export default command;
