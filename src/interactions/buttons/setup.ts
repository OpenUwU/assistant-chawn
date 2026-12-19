/**
 * Credits: The OpenUwU Project
 * Author:  @bre4d777 and collaborators
 * Project: Assistant Chawn
 * github.com/openUwU/assistant-chawn
 */

import { openColorPickerModal } from "../../commands/config/color.js";
import { buildSetupPanel } from "../../commands/config/setup.js";
import { setUserColors, setUserDmEnabled } from "../../db/users.js";
import { MessageFlags } from "../../discord/types.js";
import { resolveLocale, t } from "../../lib/i18n.js";
import {
	editReply,
	getInteractionUser,
	parseCustomId,
	replyExpiredInteraction,
	replyInteraction,
} from "../../lib/interactions.js";
import { errorContainer } from "../../utils/components.js";
import { getExpiredMsg, replyEphemeralError } from "../helpers.js";
import type { InteractionHandler } from "../types.js";

const setupDmVerifyHandler: InteractionHandler = async (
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

	let ok: boolean;
	try {
		await client.rest.sendDM(user.id, {
			content: t(locale, "config.setup.dmTestMessage"),
		});
		ok = true;
	} catch {
		ok = false;
	}

	setUserDmEnabled(user.id, ok);

	await editReply(interaction, client, {
		components: [
			buildSetupPanel(user.id, locale, client.applicationId, {
				ok,
				text: t(
					locale,
					ok ? "config.setup.dmVerifySuccess" : "config.setup.dmVerifyFailed",
				),
			}),
		],
		flags: MessageFlags.IsComponentsV2,
	});
};

const setupColorsHandler: InteractionHandler = {
	skipAutoDefer: true,
	execute: async (interaction, client) => {
		const locale = resolveLocale(interaction);
		const parsed = parseCustomId(interaction.data?.custom_id ?? "");
		if (!parsed) {
			await replyExpiredInteraction(
				interaction,
				client,
				errorContainer(getExpiredMsg(locale), locale),
				false,
			);
			return;
		}

		const user = getInteractionUser(interaction);
		if (user.id !== parsed.userId) {
			await replyInteraction(interaction, client, {
				components: [
					errorContainer(t(locale, "common.notYourCommand"), locale),
				],
				flags: MessageFlags.IsComponentsV2 | MessageFlags.Ephemeral,
			});
			return;
		}

		await openColorPickerModal(interaction, client, user.id, locale);
	},
};

const setupColorsResetHandler: InteractionHandler = async (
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

	setUserColors(user.id, { brandColor: null, errorColor: null });

	await editReply(interaction, client, {
		components: [
			buildSetupPanel(user.id, locale, client.applicationId, {
				ok: true,
				text: t(locale, "config.setup.colorsReset"),
			}),
		],
		flags: MessageFlags.IsComponentsV2,
	});
};

export default {
	setup_dm_verify: setupDmVerifyHandler,
	setup_colors: setupColorsHandler,
	setup_colors_reset: setupColorsResetHandler,
};
