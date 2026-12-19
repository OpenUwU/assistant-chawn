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
				s.developers?.length
					? `**${t(locale, "info.steam.developers")}:** ${s.developers.slice(0, 3).join(", ")}`
					: null,
				s.publishers?.length
					? `**${t(locale, "info.steam.publishers")}:** ${s.publishers.slice(0, 3).join(", ")}`
					: null,
			]
				.filter(Boolean)
				.join("\n");

			const thumbUrl =
				s.thumbnail && /^https?:\/\//i.test(s.thumbnail) ? s.thumbnail : null;
			const websiteUrl =
				s.website && /^https?:\/\//i.test(s.website) ? s.website : null;
			const children = [
				TextDisplay(`### ${s.name ?? game}`),
				Separator(),
				TextDisplay(lines.slice(0, 3800)),
				...(thumbUrl ? [mediaGallery([{ media: { url: thumbUrl } }])] : []),
				...(websiteUrl
					? [
							Separator(),
							ActionRow([
								linkButton(t(locale, "info.steam.websiteBtn"), websiteUrl),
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
