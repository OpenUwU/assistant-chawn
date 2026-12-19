/**
 * Credits: The OpenUwU Project
 * Author:  @bre4d777 and collaborators
 * Project: Assistant Chawn
 * github.com/openUwU/assistant-chawn
 */

import {
	mediaGallery,
	slashCommand,
	stringOption,
} from "../../discord/builders.js";
import type { BotClient } from "../../discord/client.js";
import { type APIInteraction, MessageFlags } from "../../discord/types.js";
import { resolveLocale, t } from "../../lib/i18n.js";
import { editReply, getStringOption } from "../../lib/interactions.js";
import type { Command } from "../../types/index.js";
import {
	ActionRow,
	baseContainer,
	errorContainer,
	linkButton,
	Separator,
	TextDisplay,
} from "../../utils/components.js";
import { fetchJson } from "../../utils/http.js";

interface ITunesResult {
	wrapperType?: string;
	collectionName?: string;
	trackName?: string;
	artistName?: string;
	artworkUrl100?: string;
	collectionViewUrl?: string;
	trackViewUrl?: string;
	releaseDate?: string;
	primaryGenreName?: string;
}

interface ITunesResponse {
	resultCount?: number;
	results?: ITunesResult[];
}

const command: Command = {
	data: slashCommand(
		["info", "cover"],
		"Find high-res album or song cover art.",
		[stringOption("query", "Song or album name", true)],
	),

	cooldown: 5_000,
	execute: async (interaction: APIInteraction, client: BotClient) => {
		const locale = resolveLocale(interaction);
		const query = (getStringOption(interaction, "query") ?? "").trim();

		if (!query) {
			await editReply(interaction, client, {
				components: [
					errorContainer(t(locale, "info.cover.emptyQuery"), locale),
				],
				flags: MessageFlags.IsComponentsV2,
			});
			return;
		}

		try {
			const data = await fetchJson<ITunesResponse>(
				`https://itunes.apple.com/search?term=${encodeURIComponent(query)}&entity=album,song&limit=5`,
			);

			const match = data.results?.find(
				(item) =>
					typeof item.artworkUrl100 === "string" &&
					item.artworkUrl100.startsWith("https://"),
			);

			if (!match?.artworkUrl100) {
				await editReply(interaction, client, {
					components: [
						errorContainer(
							t(locale, "info.cover.notFound", { query: query.slice(0, 80) }),
							locale,
						),
					],
					flags: MessageFlags.IsComponentsV2,
				});
				return;
			}

			const coverUrl = match.artworkUrl100.replace(/100x100bb/i, "1000x1000bb");
			const title = (match.collectionName ?? match.trackName ?? query).slice(
				0,
				150,
			);
			const artist = (match.artistName ?? "-").slice(0, 100);
			const year = match.releaseDate ? match.releaseDate.slice(0, 4) : "";
			const genre = match.primaryGenreName
				? match.primaryGenreName.slice(0, 60)
				: "";
			const viewUrl = match.collectionViewUrl ?? match.trackViewUrl;

			const metaParts = [artist, genre, year].filter(Boolean).join(" • ");
			const items = [
				TextDisplay(`### ${title}\n-# ${metaParts}`),
				Separator(),
				mediaGallery([{ media: { url: coverUrl }, description: title }]),
			];

			if (
				viewUrl &&
				/^https?:\/\/\S+$/i.test(viewUrl) &&
				viewUrl.length <= 512
			) {
				items.push(
					ActionRow([linkButton(t(locale, "info.cover.openLink"), viewUrl)]),
				);
			}

			await editReply(interaction, client, {
				components: [baseContainer(items)],
				flags: MessageFlags.IsComponentsV2,
			});
		} catch {
			await editReply(interaction, client, {
				components: [errorContainer(t(locale, "info.cover.failed"), locale)],
				flags: MessageFlags.IsComponentsV2,
			});
		}
	},
};

export default command;
