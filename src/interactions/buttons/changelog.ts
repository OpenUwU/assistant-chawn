/**
 * Credits: The OpenUwU Project
 * Author:  @bre4d777 and collaborators
 * Project: Assistant Chawn
 * github.com/openUwU/assistant-chawn
 */

import {
	buildChangelogView,
	loadChangelog,
} from "../../commands/info/changelog.js";
import { MessageFlags } from "../../discord/types.js";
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

const changelogNavHandler: InteractionHandler = async (interaction, client) => {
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

	const entries = loadChangelog();
	if (entries.length === 0) {
		await editReply(interaction, client, {
			components: [errorContainer(t(locale, "info.changelog.empty"), locale)],
			flags: MessageFlags.IsComponentsV2,
		});
		return;
	}

	const [rawPage = "0"] = parsed.data.split(":");
	const page = Number.parseInt(rawPage, 10);

	await editReply(interaction, client, {
		components: buildChangelogView(
			entries,
			userId,
			Number.isFinite(page) ? page : 0,
			locale,
		),
		flags: MessageFlags.IsComponentsV2,
	});
};

export default {
	cl_nav: changelogNavHandler,
};
