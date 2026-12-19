/**
 * Credits: The OpenUwU Project
 * Author:  @bre4d777 and collaborators
 * Project: Assistant Chawn
 * github.com/openUwU/assistant-chawn
 */

import {
	buildCommandsBrowser,
	COMMANDS_CACHE_TTL_MS,
	commandsCache,
	isCommandCategory,
} from "../../commands/info/commands.js";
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

const commandsCategoryHandler: InteractionHandler = async (
	interaction,
	client,
) => {
	const locale = resolveLocale(interaction);
	const expiredMsg = getExpiredMsg(locale);
	const parsed = parseCustomId(interaction.data?.custom_id ?? "");
	if (!parsed || !parsed.data) {
		await replyExpiredInteraction(
			interaction,
			client,
			errorContainer(expiredMsg, locale),
		);
		return;
	}

	const user = getInteractionUser(interaction);
	if (user.id !== parsed.userId) {
		await replyEphemeralError(
			interaction,
			client,
			t(locale, "common.notYourCommand"),
			locale,
		);
		return;
	}

	const sessionId = parsed.data;
	const session = commandsCache.get(sessionId);
	if (!session) {
		await replyExpiredInteraction(
			interaction,
			client,
			errorContainer(expiredMsg, locale),
		);
		return;
	}

	const selected = interaction.data?.values?.[0] ?? "";
	const category = isCommandCategory(selected) ? selected : session.category;

	commandsCache.set(sessionId, { category }, COMMANDS_CACHE_TTL_MS);

	await editReply(interaction, client, {
		components: buildCommandsBrowser(
			client,
			parsed.userId,
			sessionId,
			category,
			0,
			locale,
		),
		flags: MessageFlags.IsComponentsV2,
	});
};

export const commandsMenuHandlers: Record<string, InteractionHandler> = {
	cmd_cat: commandsCategoryHandler,
};
