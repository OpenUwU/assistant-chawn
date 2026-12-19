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
import { fetchJson } from "../../utils/http.js";

interface OpenLibrarySearchResponse {
	docs?: {
		key?: string;
		title?: string;
		author_name?: string[];
		first_publish_year?: number;
		number_of_pages_median?: number;
		cover_i?: number;
		subject?: string[];
		first_sentence?: string[];
	}[];
}

const command: Command = {
	data: slashCommand(["media", "book"], "Search a book on Open Library.", [
		stringOption("query", "Book title or author", true),
	]),
	cooldown: 5_000,

	execute: async (interaction: APIInteraction, client: BotClient) => {
		const locale = resolveLocale(interaction);
		const query = (getStringOption(interaction, "query") ?? "").trim();

		if (!query) {
			await editReply(interaction, client, {
				components: [
					errorContainer(t(locale, "info.book.missingQuery"), locale),
				],
				flags: MessageFlags.IsComponentsV2,
			});
			return;
		}

		try {
			const data = await fetchJson<OpenLibrarySearchResponse>(
				`https://openlibrary.org/search.json?q=${encodeURIComponent(query)}&limit=1`,
			);
			const doc = data.docs?.[0];
			if (!doc?.title) {
				await editReply(interaction, client, {
					components: [
						errorContainer(
							t(locale, "info.book.notFound", { query: query.slice(0, 64) }),
							locale,
						),
					],
					flags: MessageFlags.IsComponentsV2,
				});
				return;
			}

			const na = t(locale, "info.book.na");
			const authors = doc.author_name?.slice(0, 3).join(", ") || na;
			const metaLines = [
				`> **${t(locale, "info.book.author")}:** ${authors}`,
				`> **${t(locale, "info.book.published")}:** ${doc.first_publish_year ?? na}`,
				`> **${t(locale, "info.book.pages")}:** ${doc.number_of_pages_median ?? na}`,
			].join("\n");

			const coverUrl = doc.cover_i
				? `https://covers.openlibrary.org/b/id/${doc.cover_i}-M.jpg`
				: null;

			const children = [
				coverUrl
					? baseSection(
							[
								TextDisplay(`### ${doc.title.slice(0, 200)}`),
								TextDisplay(metaLines),
							],
							Thumbnail("cover", coverUrl, ThumbnailSize.Medium),
						)
					: TextDisplay(`### ${doc.title.slice(0, 200)}\n${metaLines}`),
			];

			const extraParts = [
				doc.first_sentence?.[0]
					? `>>> ${doc.first_sentence[0].slice(0, 600)}`
					: null,
				doc.subject?.length
					? `**${t(locale, "info.book.subjects")}:** ${doc.subject.slice(0, 6).join(", ")}`
					: null,
			].filter(Boolean);

			if (extraParts.length > 0) {
				children.push(
					Collapsible([
						{
							label: t(locale, "info.book.details"),
							expanded: false,
							components: [TextDisplay(extraParts.join("\n"))],
						},
					]),
				);
			}

			const openUrl = doc.key
				? `https://openlibrary.org${doc.key}`
				: `https://openlibrary.org/search?q=${encodeURIComponent(query)}`;
			if (openUrl.length <= 512) {
				if (extraParts.length === 0) children.push(Separator());
				children.push(
					ActionRow([linkButton(t(locale, "info.book.openBtn"), openUrl)]),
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
						t(locale, "info.book.notFound", { query: query.slice(0, 64) }),
						locale,
					),
				],
				flags: MessageFlags.IsComponentsV2,
			});
		}
	},
};

export default command;
