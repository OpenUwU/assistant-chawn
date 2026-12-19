/**
 * Credits: The OpenUwU Project
 * Author:  @bre4d777 and collaborators
 * Project: Assistant Chawn
 * github.com/openUwU/assistant-chawn
 */

import { slashCommand } from "../../discord/builders.js";
import type { Command } from "../../discord/client.js";
import { MessageFlags } from "../../discord/types.js";
import { resolveLocale, t } from "../../lib/i18n.js";
import { editReply } from "../../lib/interactions.js";
import {
	ActionRow,
	baseContainer,
	Collapsible,
	linkButton,
	Separator,
	TextDisplay,
} from "../../utils/components.js";

const SUPPORT_URL = "https://discord.gg/nEbRPnxWtT";

const command: Command = {
	data: slashCommand(
		["info", "help"],
		"Learn what the bot does and how to get started.",
	),

	execute: async (interaction, client) => {
		const locale = resolveLocale(interaction);
		const infoId = client.commandIds.get("info");
		const commandsMention = infoId
			? `</info commands:${infoId}>`
			: "`/info commands`";
		const inviteUrl = `https://discord.com/oauth2/authorize?client_id=${client.applicationId}&integration_type=1&scope=applications.commands`;

		await editReply(interaction, client, {
			components: [
				baseContainer([
					TextDisplay(`### ${t(locale, "info.help.title")}`),
					Separator(),
					TextDisplay(
						`**${t(locale, "info.help.whatTitle")}**\n` +
							t(locale, "info.help.whatBody"),
					),
					Collapsible([
						{
							label: t(locale, "info.help.startTitle"),
							expanded: true,
							components: [
								TextDisplay(
									`- ${t(locale, "info.help.startLine1")}\n` +
										`- ${t(locale, "info.help.startLine2")}\n` +
										`- ${t(locale, "info.help.startLine3", { commands: commandsMention })}`,
								),
							],
						},
					]),
					ActionRow([
						linkButton(t(locale, "info.help.installBtn"), inviteUrl),
						linkButton(t(locale, "info.help.supportBtn"), SUPPORT_URL),
					]),
				]),
			],
			flags: MessageFlags.IsComponentsV2,
		});
	},
};

export default command;
