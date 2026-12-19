/**
 * Credits: The OpenUwU Project
 * Author:  @bre4d777 and collaborators
 * Project: Assistant Chawn
 * github.com/openUwU/assistant-chawn
 */

import { buildCommandsView } from "../../commands/info/commands.js";
import { MessageFlags } from "../../discord/types.js";
import { resolveLocale, t } from "../../lib/i18n.js";
import {
	editReply,
	getInteractionUser,
	parseCustomId,
	replyExpiredInteraction,
} from "../../lib/interactions.js";
import { errorContainer } from "../../utils/components.js";
import { getExpiredMsg, replyEphemeralError } from "../helpers.js";
import type { InteractionHandler } from "../types.js";

const commandsCategorySelectHandler: InteractionHandler = async (
	interaction,
	client,
) => {
	const locale = resolveLocale(interaction);
	const parsed = parseCustomId(interaction.data?.custom_id ?? "");
	if (!parsed) {
		await replyExpiredInteraction(
			interaction,
			client,
			errorContainer(getExpiredMsg(locale), locale),
		);
		return;
	}

	const userId = getInteractionUser(interaction).id;
	if (userId !== parsed.userId) {
		await replyEphemeralError(
			interaction,
			client,
			t(locale, "common.notYourCommand"),
			locale,
		);
		return;
	}

	const selected = interaction.data?.values?.[0] ?? "overview";
	const view =
		selected === "overview"
			? ({ mode: "overview" } as const)
			: ({ mode: "category", category: selected, page: 0 } as const);

	await editReply(interaction, client, {
		components: buildCommandsView(client, userId, view, locale),
		flags: MessageFlags.IsComponentsV2,
	});
};

export default {
	cmd_cat: commandsCategorySelectHandler,
};
