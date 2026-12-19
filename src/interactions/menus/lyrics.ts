/**
 * Credits: The OpenUwU Project
 * Author:  @bre4d777 and collaborators
 * Project: Assistant Chawn
 * github.com/openUwU/assistant-chawn
 */

import {
	buildLyricsViewContainer,
	LYRICS_CACHE_TTL_MS,
	type LyricsMeta,
	lyricsCache,
	paginateLyrics,
	runOtherSourcesFlow,
} from "../../commands/utility/lyrics.js";
import { MessageFlags } from "../../discord/types.js";
import { resolveLocale, t } from "../../lib/i18n.js";
import {
	editReply,
	getInteractionUser,
	parseCustomId,
	replyExpiredInteraction,
} from "../../lib/interactions.js";
import { errorContainer } from "../../utils/components.js";
import { syncedToPlain } from "../../utils/lyrics.js";
import {
	getExpiredMsg,
	parseSessionAndIndex,
	replyEphemeralError,
} from "../helpers.js";
import type { InteractionHandler } from "../types.js";

const lyricsPickHandler: InteractionHandler = async (interaction, client) => {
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

	const session = lyricsCache.get(info.sessionId);
	const candidate = session?.scored?.[info.index];
	if (!session || !candidate) {
		await replyExpiredInteraction(
			interaction,
			client,
			errorContainer(expiredMsg, locale),
		);
		return;
	}

	const plain =
		(candidate.syncedLyrics ? syncedToPlain(candidate.syncedLyrics) : null) ||
		candidate.plainLyrics;

	if (!plain) {
		try {
			await runOtherSourcesFlow(
				interaction,
				client,
				session,
				info.sessionId,
				parsed.userId,
				["lrclib"],
			);
		} catch {
			await editReply(interaction, client, {
				components: [
					errorContainer(t(locale, "common.lyricsFetchError"), locale),
				],
				flags: MessageFlags.IsComponentsV2,
			});
		}
		return;
	}

	const pages = paginateLyrics(plain, locale);
	const meta: LyricsMeta = {
		title: candidate.trackName,
		artist: candidate.artistName,
		source: "lrclib",
		synced: Boolean(candidate.syncedLyrics),
	};

	if (pages.length > 1) {
		lyricsCache.set(
			info.sessionId,
			{ ...session, pages, meta },
			LYRICS_CACHE_TTL_MS,
		);
	}

	await editReply(interaction, client, {
		components: [
			buildLyricsViewContainer(
				pages,
				0,
				meta,
				parsed.userId,
				info.sessionId,
				false,
				locale,
			),
		],
		flags: MessageFlags.IsComponentsV2,
	});
};

const lyricsOtherHandler: InteractionHandler = async (interaction, client) => {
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
	if (!session) {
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
			["lrclib"],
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

export const lyricsMenuHandlers: Record<string, InteractionHandler> = {
	lyrics_pick: lyricsPickHandler,
	lyrics_other: lyricsOtherHandler,
};
