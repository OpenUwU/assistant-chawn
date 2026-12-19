/**
 * Credits: The OpenUwU Project
 * Author:  @bre4d777 and collaborators
 * Project: Assistant Chawn
 * github.com/openUwU/assistant-chawn
 */

import { buildSetupPanel } from "../../commands/config/setup.js";
import { setUserColors } from "../../db/users.js";
import { MessageFlags } from "../../discord/types.js";
import { resolveLocale, t } from "../../lib/i18n.js";
import {
	editReply,
	getInteractionUser,
	getModalColorValue,
	parseCustomId,
	replyExpiredInteraction,
} from "../../lib/interactions.js";
import { errorContainer } from "../../utils/components.js";
import { getExpiredMsg, replyEphemeralError } from "../helpers.js";
import type { InteractionHandler } from "../types.js";

const setupColorsModalHandler: InteractionHandler = async (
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

	const brandColor = getModalColorValue(interaction, "brand_color");
	const errorColor = getModalColorValue(interaction, "error_color");

	setUserColors(user.id, { brandColor, errorColor });

	await editReply(interaction, client, {
		components: [
			buildSetupPanel(user.id, locale, client.applicationId, {
				ok: true,
				text: t(locale, "config.setup.colorsSaved"),
			}),
		],
		flags: MessageFlags.IsComponentsV2,
	});
};

export default {
	setup_colors_modal: setupColorsModalHandler,
};
