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
	getFilteredCommands,
	PAGE_SIZE,
} from "../../commands/info/commands.js";
import type { BotClient } from "../../discord/client.js";
import { type APIInteraction, MessageFlags } from "../../discord/types.js";
import { resolveLocale, t } from "../../lib/i18n.js";
import {
	editReply,
	getInteractionUser,
	parseCustomId,
	replyExpiredInteraction,
} from "../../lib/interactions.js";
import { errorContainer } from "../../utils/components.js";
import {
	getExpiredMsg,
	parseSessionAndIndex,
	replyEphemeralError,
} from "../helpers.js";
import type { InteractionHandler } from "../types.js";

type PageAction = "first" | "prev" | "next" | "last";

async function handleCommandsPage(
	interaction: APIInteraction,
	client: BotClient,
	action: PageAction,
): Promise<void> {
	const locale = resolveLocale(interaction);
	const expiredMsg = getExpiredMsg(locale);
	const parsed = parseCustomId(interaction.data?.custom_id ?? "");
	if (!parsed) {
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

	const info = parseSessionAndIndex(parsed.data);
	if (!info) {
		await replyExpiredInteraction(
			interaction,
			client,
			errorContainer(expiredMsg, locale),
		);
		return;
	}

	const session = commandsCache.get(info.sessionId);
	if (!session) {
		await replyExpiredInteraction(
			interaction,
			client,
			errorContainer(expiredMsg, locale),
		);
		return;
	}

	commandsCache.set(info.sessionId, session, COMMANDS_CACHE_TTL_MS);

	const totalItems = getFilteredCommands(client, session.category).length;
	const totalPages = Math.max(1, Math.ceil(totalItems / PAGE_SIZE));

	let targetPage = info.index;
	if (action === "first") {
		targetPage = 0;
	} else if (action === "prev") {
		targetPage = Math.min(totalPages - 1, Math.max(0, info.index - 1));
	} else if (action === "next") {
		targetPage = Math.min(totalPages - 1, info.index + 1);
	} else if (action === "last") {
		targetPage = totalPages - 1;
	}

	await editReply(interaction, client, {
		components: buildCommandsBrowser(
			client,
			parsed.userId,
			info.sessionId,
			session.category,
			targetPage,
			locale,
		),
		flags: MessageFlags.IsComponentsV2,
	});
}

export const commandsButtonHandlers: Record<string, InteractionHandler> = {
	cmd_first: (interaction, client) =>
		handleCommandsPage(interaction, client, "first"),
	cmd_prev: (interaction, client) =>
		handleCommandsPage(interaction, client, "prev"),
	cmd_next: (interaction, client) =>
		handleCommandsPage(interaction, client, "next"),
	cmd_last: (interaction, client) =>
		handleCommandsPage(interaction, client, "last"),
};
