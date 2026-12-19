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
import { MessageFlags } from "../../discord/types.js";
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
import { popcatJson } from "../../utils/popcat.js";

interface SteamGame {
	name?: string;
	thumbnail?: string;
	description?: string;
	website?: string;
	developers?: string[];
	publishers?: string[];
	price?: string;
}

const command: Command = {
	data: slashCommand(["info", "steam"], "Look up a game on Steam.", [
		stringOption("game", "Game title", true, { maxLength: 100 }),
	]),
	cooldown: 8_000,

	execute: async (interaction, client) => {
		const locale = resolveLocale(interaction);
		const game = (getStringOption(interaction, "game") ?? "").trim();
		if (!game) {
			await editReply(interaction, client, {
				components: [
					errorContainer(t(locale, "info.steam.missingGame"), locale),
				],
				flags: MessageFlags.IsComponentsV2,
			});
			return;
		}

		try {
			const s = await popcatJson<SteamGame>(
				`/steam?q=${encodeURIComponent(game)}`,
			);

			const lines = [
				s.description ? `> ${s.description.slice(0, 400)}` : null,
				`**${t(locale, "info.steam.price")}:** ${s.price ?? t(locale, "info.steam.freeOrUnknown")}`,
				Array.isArray(s.developers) && s.developers.length > 0
					? `**${t(locale, "info.steam.developers")}:** ${s.developers.slice(0, 3).join(", ")}`
					: null,
				Array.isArray(s.publishers) && s.publishers.length > 0
					? `**${t(locale, "info.steam.publishers")}:** ${s.publishers.slice(0, 3).join(", ")}`
					: null,
			]
				.filter(Boolean)
				.join("\n");

			const rawThumb = s.thumbnail?.trim();
			const thumbUrl =
				rawThumb &&
				/^https?:\/\/\S+$/i.test(rawThumb) &&
				rawThumb.length <= 2048
					? rawThumb
					: null;
			const rawWebsite = s.website?.trim();
			const websiteUrl =
				rawWebsite &&
				/^https?:\/\/\S+$/i.test(rawWebsite) &&
				rawWebsite.length <= 512
					? rawWebsite
					: null;
			const children = [
				TextDisplay(`### ${(s.name || game).slice(0, 200)}`),
				Separator(),
				TextDisplay(lines.slice(0, 3800)),
				...(thumbUrl ? [mediaGallery([{ media: { url: thumbUrl } }])] : []),
				...(websiteUrl
					? [
							Separator(),
							ActionRow([
								linkButton(
									t(locale, "info.steam.websiteBtn").slice(0, 80),
									websiteUrl,
								),
							]),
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
						t(locale, "info.steam.notFound", { game: game.slice(0, 64) }),
						locale,
					),
				],
				flags: MessageFlags.IsComponentsV2,
			});
		}
	},
};

export default command;
