/**
 * Credits: The OpenUwU Project
 * Author:  @bre4d777 and collaborators
 * Project: Assistant Chawn
 * github.com/openUwU/assistant-chawn
 */

import {
	buildCommandsView,
	type CommandsView,
} from "../../commands/info/commands.js";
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

function makeCommandsHandler(
	resolveView: (interaction: APIInteraction, data: string) => CommandsView,
): InteractionHandler {
	return async (interaction, client) => {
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

		const userId = getInteractionUser(interaction).id;
		if (userId !== parsed.userId) {
			await replyEphemeralError(
				interaction,
				client,
				t(locale, "common.notYourCommand"),
				locale,
			);
			return;
		}

		const view = resolveView(interaction, parsed.data);

		await editReply(interaction, client, {
			components: buildCommandsView(client, userId, view, locale),
			flags: MessageFlags.IsComponentsV2,
		});
	};
}

export default {
	cmd_overview: makeCommandsHandler(() => ({ mode: "overview" })),
	cmd_random: makeCommandsHandler(() => ({ mode: "spotlight" })),
	cmd_jump: makeCommandsHandler((_interaction, data) => ({
		mode: "category",
		category: data || "utility",
		page: 0,
	})),
	cmd_nav: makeCommandsHandler((_interaction, data) => {
		const [category = "all", rawPage = "0"] = data.split(":");
		const page = Number.parseInt(rawPage, 10);
		return {
			mode: "category",
			category,
			page: Number.isFinite(page) ? page : 0,
		};
	}),
};
