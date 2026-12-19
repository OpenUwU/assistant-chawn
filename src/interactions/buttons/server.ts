/**
 * Credits: The OpenUwU Project
 * Author:  @bre4d777 and collaborators
 * Project: Assistant Chawn
 * github.com/openUwU/assistant-chawn
 */

import {
	buildServerFeaturesContainer,
	buildServerInfoContainer,
	SERVER_CACHE_TTL_MS,
	serverCache,
} from "../../commands/utility/server.js";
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
import { getExpiredMsg, replyEphemeralError } from "../helpers.js";
import type { InteractionHandler } from "../types.js";

async function handleServerToggle(
	interaction: APIInteraction,
	client: BotClient,
	view: "info" | "features",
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

	const session = serverCache.get(parsed.data);
	if (!session) {
		await replyExpiredInteraction(
			interaction,
			client,
			errorContainer(expiredMsg, locale),
		);
		return;
	}

	serverCache.set(parsed.data, session, SERVER_CACHE_TTL_MS);

	const container =
		view === "features"
			? buildServerFeaturesContainer(
					session,
					parsed.userId,
					parsed.data,
					locale,
				)
			: buildServerInfoContainer(session, parsed.userId, parsed.data, locale);

	await editReply(interaction, client, {
		components: [container],
		flags: MessageFlags.IsComponentsV2,
	});
}

export const serverButtonHandlers: Record<string, InteractionHandler> = {
	server_features: (interaction, client) =>
		handleServerToggle(interaction, client, "features"),
	server_info: (interaction, client) =>
		handleServerToggle(interaction, client, "info"),
};
