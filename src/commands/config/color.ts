/**
 * Credits: The OpenUwU Project
 * Author:  @bre4d777 and collaborators
 * Project: Assistant Chawn
 * github.com/openUwU/assistant-chawn
 */

import {
	getUserBrandColor,
	getUserErrorColor,
	type SupportedLocale,
} from "../../db/users.js";
import {
	colorPicker,
	labelComponent,
	slashCommand,
} from "../../discord/builders.js";
import type { BotClient } from "../../discord/client.js";
import type { APIInteraction } from "../../discord/types.js";
import { resolveLocale, t } from "../../lib/i18n.js";
import {
	buildCustomId,
	getInteractionUser,
	showModal,
} from "../../lib/interactions.js";
import type { Command } from "../../types/index.js";
import { getBrandColor, getErrorColor } from "../../utils/components.js";

export async function openColorPickerModal(
	interaction: APIInteraction,
	client: BotClient,
	userId: string,
	locale: SupportedLocale,
): Promise<void> {
	const currentBrand = getUserBrandColor(userId) ?? getBrandColor();
	const currentError = getUserErrorColor(userId) ?? getErrorColor();

	await showModal(interaction, client, {
		custom_id: buildCustomId("setup_colors_modal", userId),
		title: t(locale, "config.setup.colorModalTitle"),
		components: [
			labelComponent(
				t(locale, "config.setup.brandColorLabel"),
				colorPicker("brand_color", {
					required: false,
					defaultColor: currentBrand,
				}),
				t(locale, "config.setup.brandColorDesc"),
			),
			labelComponent(
				t(locale, "config.setup.errorColorLabel"),
				colorPicker("error_color", {
					required: false,
					defaultColor: currentError,
				}),
				t(locale, "config.setup.errorColorDesc"),
			),
		],
	});
}

const command: Command = {
	data: slashCommand(
		["config", "color"],
		"Customize your bot and error accent colors.",
	),
	skipAutoDefer: true,
	cooldown: 3_000,

	execute: async (interaction: APIInteraction, client: BotClient) => {
		const locale = resolveLocale(interaction);
		const user = getInteractionUser(interaction);
		await openColorPickerModal(interaction, client, user.id, locale);
	},
};

export default command;
