/**
 * Credits: The OpenUwU Project
 * Author:  @bre4d777 and collaborators
 * Project: Assistant Chawn
 * github.com/openUwU/assistant-chawn
 */

import {
	buildBase64Content,
	buildBase64Row,
} from "../../commands/utility/base64.js";
import type { BotClient } from "../../discord/client.js";
import type { APIInteraction } from "../../discord/types.js";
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

export const base64PaginationHandler: InteractionHandler = async (
	interaction: APIInteraction,
	client: BotClient,
) => {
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

	const clicker = getInteractionUser(interaction);
	if (clicker.id !== parsed.userId) {
		await replyEphemeralError(
			interaction,
			client,
			t(locale, "common.notYourCommand"),
			locale,
		);
		return;
	}

	let payload: { pages?: unknown; index?: unknown };
	try {
		payload = JSON.parse(parsed.data);
	} catch {
		await replyExpiredInteraction(
			interaction,
			client,
			errorContainer(expiredMsg, locale),
		);
		return;
	}

	if (
		!Array.isArray(payload?.pages) ||
		payload.pages.length === 0 ||
		!payload.pages.every((p) => typeof p === "string") ||
		typeof payload?.index !== "number" ||
		!Number.isInteger(payload.index) ||
		payload.index < 0 ||
		payload.index >= payload.pages.length
	) {
		await replyExpiredInteraction(
			interaction,
			client,
			errorContainer(expiredMsg, locale),
		);
		return;
	}

	const targetIndex =
		parsed.action === "b64_prev" ? payload.index - 1 : payload.index + 1;
	const newIndex = Math.max(0, Math.min(payload.pages.length - 1, targetIndex));

	await editReply(interaction, client, {
		content: buildBase64Content(payload.pages, newIndex, locale),
		components: [
			buildBase64Row(payload.pages, newIndex, parsed.userId, false, locale),
		],
	});
};

export const base64ButtonHandlers: Record<string, InteractionHandler> = {
	b64_prev: base64PaginationHandler,
	b64_next: base64PaginationHandler,
};
