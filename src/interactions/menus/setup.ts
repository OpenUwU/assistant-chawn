/**
 * Credits: The OpenUwU Project
 * Author:  @bre4d777 and collaborators
 * Project: Assistant Chawn
 * github.com/openUwU/assistant-chawn
 */

import { buildSetupPanel } from "../../commands/config/setup.js";
import {
	setUserLanguage,
	setUserSteamRegion,
	type SupportedLocale,
} from "../../db/users.js";
import { MessageFlags } from "../../discord/types.js";
import { LANGUAGE_NAMES, resolveLocale, t } from "../../lib/i18n.js";
import {
	editReply,
	getInteractionUser,
	parseCustomId,
	replyExpiredInteraction,
} from "../../lib/interactions.js";
import { errorContainer } from "../../utils/components.js";
import { STEAM_REGION_MAP } from "../../utils/steam.js";
import { getExpiredMsg, replyEphemeralError } from "../helpers.js";
import type { InteractionHandler } from "../types.js";

const setupLangHandler: InteractionHandler = async (interaction, client) => {
	const currentLocale = resolveLocale(interaction);
	const parsed = parseCustomId(interaction.data?.custom_id ?? "");
	if (!parsed) {
		await replyExpiredInteraction(
			interaction,
			client,
			errorContainer(getExpiredMsg(currentLocale), currentLocale),
		);
		return;
	}

	const user = getInteractionUser(interaction);
	if (user.id !== parsed.userId) {
		await replyEphemeralError(
			interaction,
			client,
			t(currentLocale, "common.notYourCommand"),
			currentLocale,
		);
		return;
	}

	const rawChoice = interaction.data?.values?.[0];
	const choice: SupportedLocale | "auto" =
		rawChoice === "en" ||
		rawChoice === "es" ||
		rawChoice === "fr" ||
		rawChoice === "pt" ||
		rawChoice === "de" ||
		rawChoice === "ja" ||
		rawChoice === "hi"
			? rawChoice
			: "auto";

	setUserLanguage(user.id, choice);
	const activeLocale = resolveLocale(interaction);
	const text =
		choice === "auto"
			? t(activeLocale, "config.language.reset")
			: t(activeLocale, "config.language.set", {
					name: LANGUAGE_NAMES[choice],
				});

	await editReply(interaction, client, {
		components: [
			buildSetupPanel(user.id, activeLocale, client.applicationId, {
				ok: true,
				text,
			}),
		],
		flags: MessageFlags.IsComponentsV2,
	});
};

const setupSteamRegionHandler: InteractionHandler = async (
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

	const chosen = interaction.data?.values?.[0] ?? "default";
	if (chosen === "default") {
		setUserSteamRegion(user.id, null);
	} else {
		setUserSteamRegion(user.id, chosen);
	}

	const info = chosen !== "default" ? STEAM_REGION_MAP.get(chosen) : null;
	const text =
		chosen === "default"
			? t(locale, "config.steamregion.reset")
			: t(locale, "config.steamregion.set", {
					region: info
						? `${info.name} (${info.code.toUpperCase()} · ${info.currency})`
						: chosen.toUpperCase(),
				});

	await editReply(interaction, client, {
		components: [
			buildSetupPanel(user.id, locale, client.applicationId, {
				ok: true,
				text,
			}),
		],
		flags: MessageFlags.IsComponentsV2,
	});
};

export default {
	setup_lang: setupLangHandler,
	setup_steamregion: setupSteamRegionHandler,
};
