/**
 * Credits: The OpenUwU Project
 * Author:  @bre4d777 and collaborators
 * Project: Assistant Chawn
 * github.com/openUwU/assistant-chawn
 */

import {
	mediaGallery,
	slashCommand,
	userOption,
} from "../../discord/builders.js";
import type { BotClient } from "../../discord/client.js";
import { type APIInteraction, MessageFlags } from "../../discord/types.js";
import { resolveLocale, t } from "../../lib/i18n.js";
import {
	editReply,
	getInteractionUser,
	getUserOption,
} from "../../lib/interactions.js";
import type { Command } from "../../types/index.js";
import {
	ActionRow,
	baseContainer,
	errorContainer,
	linkButton,
	Separator,
	TextDisplay,
} from "../../utils/components.js";

const command: Command = {
	data: slashCommand(["utility", "banner"], "View a user's Discord banner.", [
		userOption("user", "Target user (defaults to you)", false),
	]),

	cooldown: 5_000,
	execute: async (interaction: APIInteraction, client: BotClient) => {
		const locale = resolveLocale(interaction);
		const target =
			getUserOption(interaction, "user") ?? getInteractionUser(interaction);

		try {
			const fullUser = await client.rest.getUser(target.id);
			if (!fullUser.banner) {
				const accentHex =
					typeof fullUser.accent_color === "number"
						? `#${fullUser.accent_color.toString(16).padStart(6, "0").toUpperCase()}`
						: null;
				const msg = accentHex
					? t(locale, "utility.banner.noBannerWithAccent", {
							user: fullUser.username,
							color: accentHex,
						})
					: t(locale, "utility.banner.noBanner", {
							user: fullUser.username,
						});

				await editReply(interaction, client, {
					components: [baseContainer([TextDisplay(msg)])],
					flags: MessageFlags.IsComponentsV2,
				});
				return;
			}

			const ext = fullUser.banner.startsWith("a_") ? "gif" : "png";
			const bannerUrl = `https://cdn.discordapp.com/banners/${fullUser.id}/${fullUser.banner}.${ext}?size=4096`;

			await editReply(interaction, client, {
				components: [
					baseContainer([
						TextDisplay(
							`### ${t(locale, "utility.banner.title", { user: fullUser.username })}`,
						),
						Separator(),
						mediaGallery([
							{ media: { url: bannerUrl }, description: fullUser.username },
						]),
						ActionRow([
							linkButton(t(locale, "utility.banner.openLink"), bannerUrl),
						]),
					]),
				],
				flags: MessageFlags.IsComponentsV2,
			});
		} catch {
			await editReply(interaction, client, {
				components: [
					errorContainer(t(locale, "utility.banner.failed"), locale),
				],
				flags: MessageFlags.IsComponentsV2,
			});
		}
	},
};

export default command;
