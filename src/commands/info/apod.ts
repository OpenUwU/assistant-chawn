/**
 * Credits: The OpenUwU Project
 * Author:  @bre4d777 and collaborators
 * Project: Assistant Chawn
 * github.com/openUwU/assistant-chawn
 */

import { mediaGallery, slashCommand } from "../../discord/builders.js";
import type { BotClient } from "../../discord/client.js";
import { type APIInteraction, MessageFlags } from "../../discord/types.js";
import { MemoryCache } from "../../lib/cache.js";
import { resolveLocale, t } from "../../lib/i18n.js";
import { editReply } from "../../lib/interactions.js";
import type { Command } from "../../types/index.js";
import {
	ActionRow,
	baseContainer,
	Collapsible,
	errorContainer,
	linkButton,
	Separator,
	TextDisplay,
} from "../../utils/components.js";
import { fetchJson } from "../../utils/http.js";

interface ApodResponse {
	title?: string;
	date?: string;
	explanation?: string;
	media_type?: string;
	url?: string;
	hdurl?: string;
	copyright?: string;
}

const apodCache = new MemoryCache<ApodResponse>(60_000);

const command: Command = {
	data: slashCommand(
		["info", "apod"],
		"View NASA's Astronomy Picture of the Day.",
	),
	cooldown: 10_000,

	execute: async (interaction: APIInteraction, client: BotClient) => {
		const locale = resolveLocale(interaction);

		try {
			let data = apodCache.get("today");
			if (!data) {
				const apiKey = process.env.NASA_API_KEY?.trim() || "DEMO_KEY";
				data = await fetchJson<ApodResponse>(
					`https://api.nasa.gov/planetary/apod?api_key=${encodeURIComponent(apiKey)}`,
				);
				apodCache.set("today", data, 60 * 60_000);
			}

			if (!data.title) {
				throw new Error("No APOD data");
			}

			const meta = [
				data.date ? `\`${data.date}\`` : null,
				data.copyright ? `© ${data.copyright.trim()}` : null,
			]
				.filter(Boolean)
				.join(" · ");

			const children = [
				TextDisplay(`### ${data.title.slice(0, 200)}`),
				...(meta ? [TextDisplay(`-# ${meta}`)] : []),
			];

			const mediaUrl = data.hdurl || data.url;
			if (data.media_type === "image" && data.url) {
				children.push(mediaGallery([{ media: { url: data.url } }]));
			}

			if (data.explanation) {
				children.push(
					Collapsible([
						{
							label: t(locale, "info.apod.explanation"),
							expanded: false,
							components: [TextDisplay(data.explanation.slice(0, 1800))],
						},
					]),
				);
			} else {
				children.push(Separator());
			}

			if (
				mediaUrl &&
				/^https?:\/\//i.test(mediaUrl) &&
				mediaUrl.length <= 512
			) {
				children.push(
					ActionRow([linkButton(t(locale, "info.apod.openBtn"), mediaUrl)]),
				);
			}

			await editReply(interaction, client, {
				components: [baseContainer(children)],
				flags: MessageFlags.IsComponentsV2,
			});
		} catch {
			await editReply(interaction, client, {
				components: [errorContainer(t(locale, "info.apod.fetchError"), locale)],
				flags: MessageFlags.IsComponentsV2,
			});
		}
	},
};

export default command;
