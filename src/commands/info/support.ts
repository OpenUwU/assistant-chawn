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
import { ActionRow, linkButton } from "../../utils/components.js";

const command: Command = {
	data: slashCommand(["info", "support"], "Get a link to the support server."),

	execute: async (interaction, client) => {
		const locale = resolveLocale(interaction);
		await editReply(interaction, client, {
			components: [
				ActionRow([
					linkButton(
						t(locale, "info.support.serverBtn"),
						"https://discord.gg/Ez4gCJQDxB",
					),
				]),
			],
			flags: MessageFlags.IsComponentsV2,
		});
	},
};

export default command;
