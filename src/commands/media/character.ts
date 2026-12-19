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

const CHAR_QUERY = `
query ($search: String) {
  Character(search: $search) {
    name { full native }
    favourites
    description(asHtml: false)
    siteUrl
    image { large }
    media(perPage: 3, sort: POPULARITY_DESC) {
      nodes {
        title { english romaji }
      }
    }
  }
}
`;

interface AniListCharResponse {
	data?: {
		Character?: {
			name?: { full?: string | null; native?: string | null };
			favourites?: number | null;
			description?: string | null;
			siteUrl?: string | null;
			image?: { large?: string | null };
			media?: {
				nodes?: {
					title?: { english?: string | null; romaji?: string | null };
				}[];
			};
		} | null;
	};
}

function cleanBio(raw: string | null | undefined): string {
	if (!raw) return "";
	return raw
		.replace(/~!([\s\S]*?)!~/g, "[spoiler]")
		.replace(/<br\s*\/?>/gi, "\n")
		.replace(/<[^>]+>/g, "")
		.replace(/\n{3,}/g, "\n\n")
		.trim()
		.slice(0, 1400);
}

const command: Command = {
	data: slashCommand(
		["media", "character"],
		"Search an anime or manga character on AniList.",
		[stringOption("name", "Character name", true)],
	),
	cooldown: 5_000,

	execute: async (interaction: APIInteraction, client: BotClient) => {
		const locale = resolveLocale(interaction);
		const name = (getStringOption(interaction, "name") ?? "").trim();

		if (!name) {
			await editReply(interaction, client, {
				components: [
					errorContainer(t(locale, "info.character.missingName"), locale),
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
					query: CHAR_QUERY,
					variables: { search: name },
				}),
				signal: AbortSignal.timeout(10_000),
			});
			if (!res.ok) {
				await res.body?.cancel().catch(() => {});
				throw new Error(`HTTP ${res.status}`);
			}
			const json = (await res.json()) as AniListCharResponse;
			const c = json.data?.Character;
			if (!c) {
				await editReply(interaction, client, {
					components: [
						errorContainer(
							t(locale, "info.character.notFound", {
								name: name.slice(0, 64),
							}),
							locale,
						),
					],
					flags: MessageFlags.IsComponentsV2,
				});
				return;
			}

			const fullName = c.name?.full || name;
			const appearances = (c.media?.nodes ?? [])
				.map((m) => m.title?.english || m.title?.romaji)
				.filter(Boolean)
				.join(", ");

			const metaLines = [
				c.name?.native
					? `> **${t(locale, "info.character.native")}:** ${c.name.native}`
					: null,
				`> **${t(locale, "info.character.favorites")}:** ${(c.favourites ?? 0).toLocaleString()}`,
				appearances
					? `> **${t(locale, "info.character.appearances")}:** ${appearances}`
					: null,
			]
				.filter(Boolean)
				.join("\n");

			const avatar = c.image?.large?.trim();
			const children = [
				avatar
					? baseSection(
							[
								TextDisplay(`### ${fullName.slice(0, 200)}`),
								TextDisplay(metaLines),
							],
							Thumbnail("character", avatar, ThumbnailSize.Medium),
						)
					: TextDisplay(`### ${fullName.slice(0, 200)}\n${metaLines}`),
			];

			const bio = cleanBio(c.description);
			if (bio) {
				children.push(
					Collapsible([
						{
							label: t(locale, "info.character.bio"),
							expanded: false,
							components: [TextDisplay(bio)],
						},
					]),
				);
			}

			if (c.siteUrl && c.siteUrl.length <= 512) {
				if (!bio) children.push(Separator());
				children.push(
					ActionRow([
						linkButton(t(locale, "info.character.openBtn"), c.siteUrl),
					]),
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
						t(locale, "info.character.notFound", { name: name.slice(0, 64) }),
						locale,
					),
				],
				flags: MessageFlags.IsComponentsV2,
			});
		}
	},
};

export default command;
