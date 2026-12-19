/**
 * Credits: The OpenUwU Project
 * Author:  @bre4d777 and collaborators
 * Project: Assistant Chawn
 * github.com/openUwU/assistant-chawn
 */

import { setUserLanguage, type SupportedLocale } from "../../db/users.js";
import { slashCommand, stringOption } from "../../discord/builders.js";
import { MessageFlags } from "../../discord/types.js";
import { LANGUAGE_NAMES, resolveLocale, t } from "../../lib/i18n.js";
import {
	editReply,
	getInteractionUser,
	getStringOption,
} from "../../lib/interactions.js";
import type { Command } from "../../types/index.js";
import {
	baseContainer,
	Separator,
	TextDisplay,
} from "../../utils/components.js";

const command: Command = {
	data: slashCommand(
		["utility", "language"],
		"Set your preferred bot language.",
		[
			stringOption("language", "Language to use", true, {
				choices: [
					{ name: "English", value: "en" },
					{ name: "Español (Spanish)", value: "es" },
					{ name: "Auto (Discord locale / default)", value: "auto" },
				],
			}),
		],
	),

	execute: async (interaction, client) => {
		const choice = (getStringOption(interaction, "language") ?? "auto") as
			SupportedLocale | "auto";
		const userId = getInteractionUser(interaction).id;

		setUserLanguage(userId, choice);
		const activeLocale = resolveLocale(interaction);

		const message =
			choice === "auto"
				? t(activeLocale, "utility.language.reset")
				: t(activeLocale, "utility.language.set", {
						name: LANGUAGE_NAMES[choice],
					});

		await editReply(interaction, client, {
			components: [
				baseContainer([
					TextDisplay(`### ${t(activeLocale, "utility.language.title")}`),
					Separator(),
					TextDisplay(message),
				]),
			],
			flags: MessageFlags.IsComponentsV2,
		});
	},
};

export default command;
