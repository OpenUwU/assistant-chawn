/**
 * Credits: The OpenUwU Project
 * Author:  @bre4d777 and collaborators
 * Project: Assistant Chawn
 * github.com/openUwU/assistant-chawn
 */

import {
	buildUdContainer,
	UD_CACHE_TTL_MS,
	udCache,
} from "../../commands/utility/dictionary.js";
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

async function handleUdPage(
	interaction: APIInteraction,
	client: BotClient,
	direction: -1 | 1,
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

	const entries = udCache.get(info.sessionId);
	if (!entries || entries.length === 0) {
		await replyExpiredInteraction(
			interaction,
			client,
			errorContainer(expiredMsg, locale),
		);
		return;
	}

	udCache.set(info.sessionId, entries, UD_CACHE_TTL_MS);
	const nextIndex = Math.max(
		0,
		Math.min(entries.length - 1, info.index + direction),
	);

	await editReply(interaction, client, {
		components: [
			buildUdContainer(
				entries,
				nextIndex,
				parsed.userId,
				info.sessionId,
				locale,
			),
		],
		flags: MessageFlags.IsComponentsV2,
	});
}

export const dictionaryButtonHandlers: Record<string, InteractionHandler> = {
	ud_prev: (interaction, client) => handleUdPage(interaction, client, -1),
	ud_next: (interaction, client) => handleUdPage(interaction, client, 1),
};
