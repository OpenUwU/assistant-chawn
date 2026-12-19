/**
 * Credits: The OpenUwU Project
 * Author:  @bre4d777 and collaborators
 * Project: Assistant Chawn
 * github.com/openUwU/assistant-chawn
 */
import { slashCommand } from "../../discord/builders.js";
import type { BotClient } from "../../discord/client.js";
import { type APIInteraction, MessageFlags } from "../../discord/types.js";
import { resolveLocale, t } from "../../lib/i18n.js";
import { editReply } from "../../lib/interactions.js";
import type { Command } from "../../types/index.js";
import {
	baseContainer,
	baseSection,
	Separator,
	TextDisplay,
	Thumbnail,
	ThumbnailSize,
} from "../../utils/components.js";

function formatUptime(ms: number): string {
	const totalSeconds = Math.floor(ms / 1000);
	const days = Math.floor(totalSeconds / 86400);
	const hours = Math.floor((totalSeconds % 86400) / 3600);
	const minutes = Math.floor((totalSeconds % 3600) / 60);
	const seconds = totalSeconds % 60;
	return `${days}d ${hours}h ${minutes}m ${seconds}s`;
}

const FALLBACK_AVATAR =
	"https://i.ibb.co/tpCGpJMs/c352f0bbe49e7326e92872669b5e9447.png";

const command: Command = {
	data: slashCommand(["info", "bot"], "Show information about the bot."),

	execute: async (interaction: APIInteraction, client: BotClient) => {
		const locale = resolveLocale(interaction);
		const uptime =
			typeof client.uptime === "number" && Number.isFinite(client.uptime)
				? formatUptime(Math.max(0, client.uptime))
				: t(locale, "info.botinfo.unknown");

		const avatarUrl = client.user?.avatar
			? `https://cdn.discordapp.com/avatars/${client.user.id}/${client.user.avatar}.${client.user.avatar.startsWith("a_") ? "gif" : "png"}`
			: FALLBACK_AVATAR;

		await editReply(interaction, client, {
			components: [
				baseContainer([
					TextDisplay(`### ${t(locale, "info.botinfo.title")}`),
					Separator(),
					baseSection(
						[
							TextDisplay(t(locale, "info.botinfo.what")),
							TextDisplay(`>>> ${t(locale, "info.botinfo.desc")}`),
						],
						Thumbnail("Thumbnail", avatarUrl, ThumbnailSize.Medium),
					),
					Separator(),
					TextDisplay(
						`- ${t(locale, "info.botinfo.commands")}: ${client.commands.size}\n` +
							`- ${t(locale, "info.botinfo.uptime")}: ${uptime}\n`,
					),
					TextDisplay(`-# ${t(locale, "info.botinfo.footer")}`),
				]),
			],
			flags: MessageFlags.IsComponentsV2,
		});
	},
};

export default command;
