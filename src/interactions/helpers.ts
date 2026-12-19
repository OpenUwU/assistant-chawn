/**
 * Credits: The OpenUwU Project
 * Author:  @bre4d777 and collaborators
 * Project: Assistant Chawn
 * github.com/openUwU/assistant-chawn
 */

import type { SupportedLocale } from "../db/users.js";
import type { BotClient } from "../discord/client.js";
import { type APIInteraction, MessageFlags } from "../discord/types.js";
import { t } from "../lib/i18n.js";
import { errorContainer } from "../utils/components.js";

export function getExpiredMsg(locale: SupportedLocale): string {
	return t(locale, "common.expired");
}

export async function replyEphemeralError(
	interaction: APIInteraction,
	client: BotClient,
	message: string,
	locale?: SupportedLocale,
): Promise<void> {
	await client.rest.createFollowupMessage(
		client.applicationId,
		interaction.token,
		{
			components: [errorContainer(message, locale)],
			flags: MessageFlags.IsComponentsV2 | MessageFlags.Ephemeral,
		},
	);
}

export function parseSessionAndIndex(data: string): {
	sessionId: string;
	index: number;
} | null {
	const colon = data.indexOf(":");
	if (colon === -1) return null;
	const sessionId = data.slice(0, colon);
	const rawIndex = data.slice(colon + 1);
	if (!sessionId || !/^\d+$/.test(rawIndex)) return null;
	const index = Number(rawIndex);
	if (!Number.isSafeInteger(index) || index < 0) return null;
	return { sessionId, index };
}
