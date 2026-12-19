/**
 * Credits: The OpenUwU Project
 * Author:  @bre4d777 and collaborators
 * Project: Assistant Chawn
 * github.com/openUwU/assistant-chawn
 */

import type { BotClient } from "../../discord/client.js";
import { type APIInteraction, MessageFlags } from "../../discord/types.js";
import { resolveLocale, t } from "../../lib/i18n.js";
import {
	buildCustomId,
	editReply,
	getInteractionUser,
	parseCustomId,
	replyExpiredInteraction,
} from "../../lib/interactions.js";
import { errorContainer } from "../../utils/components.js";
import {
	buildContainer,
	CATEGORIES,
	randomNum,
} from "../../utils/roleplayData.js";
import { getExpiredMsg, replyEphemeralError } from "../helpers.js";
import type { InteractionHandler } from "../types.js";

export const roleplayRerollHandler: InteractionHandler = async (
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

	let payload: { text?: unknown; action?: unknown; num?: unknown };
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
		typeof payload?.text !== "string" ||
		typeof payload?.action !== "string" ||
		typeof payload?.num !== "number" ||
		!Number.isInteger(payload.num) ||
		!Object.hasOwn(CATEGORIES, payload.action) ||
		payload.num < 1 ||
		payload.num > CATEGORIES[payload.action]
	) {
		await replyExpiredInteraction(
			interaction,
			client,
			errorContainer(expiredMsg, locale),
		);
		return;
	}

	const nextNum = randomNum(payload.action, payload.num);
	if (nextNum <= 0) {
		await replyEphemeralError(
			interaction,
			client,
			t(locale, "common.noGifsAvailable"),
			locale,
		);
		return;
	}

	const nextCustomId = buildCustomId(
		"rp_reroll",
		parsed.userId,
		JSON.stringify({
			text: payload.text,
			action: payload.action,
			num: nextNum,
		}),
	);

	await editReply(interaction, client, {
		components: [
			buildContainer(
				payload.text,
				payload.action,
				nextNum,
				nextCustomId,
				false,
				t(locale, "fun.roleplay.reroll"),
			),
		],
		flags: MessageFlags.IsComponentsV2,
	});
};

export const roleplayButtonHandlers: Record<string, InteractionHandler> = {
	rp_reroll: roleplayRerollHandler,
};
