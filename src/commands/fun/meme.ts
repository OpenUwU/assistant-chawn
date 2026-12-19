/**
 * Credits: The OpenUwU Project
 * Author:  @bre4d777 and collaborators
 * Project: Assistant Chawn
 * github.com/openUwU/assistant-chawn
 */

import { mediaGallery, slashCommand } from "../../discord/builders.js";
import { MessageFlags } from "../../discord/types.js";
import { resolveLocale, t } from "../../lib/i18n.js";
import { editReply } from "../../lib/interactions.js";
import type { Command } from "../../types/index.js";
import {
	ActionRow,
	baseContainer,
	errorContainer,
	linkButton,
	Separator,
	TextDisplay,
} from "../../utils/components.js";
import { popcatJson } from "../../utils/popcat.js";

interface PopcatMeme {
	title?: string;
	author?: string;
	link?: string;
	subreddit?: string;
	content?: { image?: string; upvotes?: number };
}

const command: Command = {
	data: slashCommand(["fun", "meme"], "Get a random Reddit meme."),
	cooldown: 8_000,

	execute: async (interaction, client) => {
		const locale = resolveLocale(interaction);
		try {
			const m = await popcatJson<PopcatMeme>("/meme");
			const imageUrl =
				typeof m.content?.image === "string" ? m.content.image.trim() : "";
			if (
				!imageUrl ||
				!/^https?:\/\/\S+$/i.test(imageUrl) ||
				imageUrl.length > 2048
			) {
				throw new Error("Missing meme image");
			}

			const sub = m.subreddit?.trim() ? `r/${m.subreddit.trim()}` : "Reddit";
			const author = m.author?.trim();
			const footer = [
				sub,
				author ? `u/${author}` : null,
				m.content?.upvotes !== undefined
					? t(locale, "fun.meme.upvotes", { count: m.content.upvotes })
					: null,
			]
				.filter(Boolean)
				.join(" • ")
				.slice(0, 300);

			const rawLink = typeof m.link === "string" ? m.link.trim() : "";
			const hasValidLink =
				/^https?:\/\//i.test(rawLink) && rawLink.length <= 512;
			const title = (
				m.title?.trim() || t(locale, "fun.meme.fallbackTitle")
			).slice(0, 200);

			const children = [
				TextDisplay(`### ${title}`),
				mediaGallery([{ media: { url: imageUrl } }]),
				TextDisplay(`-# ${footer}`),
				...(hasValidLink
					? [
							Separator(),
							ActionRow([linkButton(t(locale, "fun.meme.openPost"), rawLink)]),
						]
					: []),
			];

			await editReply(interaction, client, {
				components: [baseContainer(children)],
				flags: MessageFlags.IsComponentsV2,
			});
		} catch {
			await editReply(interaction, client, {
				components: [errorContainer(t(locale, "fun.meme.failed"), locale)],
				flags: MessageFlags.IsComponentsV2,
			});
		}
	},
};

export default command;
