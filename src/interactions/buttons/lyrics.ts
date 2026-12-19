/**
 * Credits: The OpenUwU Project
 * Author:  @bre4d777 and collaborators
 * Project: Assistant Chawn
 * github.com/openUwU/assistant-chawn
 */

import {
	buildLyricsViewContainer,
	LYRICS_CACHE_TTL_MS,
	lyricsCache,
	runOtherSourcesFlow,
} from "../../commands/utility/lyrics.js";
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

async function handleLyricsPage(
	interaction: APIInteraction,
	client: BotClient,
	direction: -1 | 1,
): Promise<void> {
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

	const info = parseSessionAndIndex(parsed.data);
	if (!info) {
		await replyExpiredInteraction(
			interaction,
			client,
			errorContainer(expiredMsg, locale),
		);
		return;
	}

	const session = lyricsCache.get(info.sessionId);
	if (!session?.pages?.length || !session.meta) {
		await replyExpiredInteraction(
			interaction,
			client,
			errorContainer(expiredMsg, locale),
		);
		return;
	}

	lyricsCache.set(info.sessionId, session, LYRICS_CACHE_TTL_MS);
	const nextIndex = Math.max(
		0,
		Math.min(session.pages.length - 1, info.index + direction),
	);

	await editReply(interaction, client, {
		components: [
			buildLyricsViewContainer(
				session.pages,
				nextIndex,
				session.meta,
				parsed.userId,
				info.sessionId,
				Boolean(session.triedForMoreSources),
				locale,
			),
		],
		flags: MessageFlags.IsComponentsV2,
	});
}

const lyricsNextSourceHandler: InteractionHandler = async (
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
	const session = lyricsCache.get(sessionId);
	if (!session?.triedForMoreSources) {
		await replyExpiredInteraction(
			interaction,
			client,
			errorContainer(expiredMsg, locale),
		);
		return;
	}

	try {
		await runOtherSourcesFlow(
			interaction,
			client,
			session,
			sessionId,
			parsed.userId,
			session.triedForMoreSources,
		);
	} catch {
		await editReply(interaction, client, {
			components: [
				errorContainer(t(locale, "common.lyricsFetchError"), locale),
			],
			flags: MessageFlags.IsComponentsV2,
		});
	}
};

export const lyricsButtonHandlers: Record<string, InteractionHandler> = {
	lyrics_prev: (interaction, client) =>
		handleLyricsPage(interaction, client, -1),
	lyrics_next: (interaction, client) =>
		handleLyricsPage(interaction, client, 1),
	lyrics_next_src: lyricsNextSourceHandler,
};
