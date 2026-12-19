/**
 * Credits: The OpenUwU Project
 * Author:  @bre4d777 and collaborators
 * Project: Assistant Chawn
 * github.com/openUwU/assistant-chawn
 */

import {
	slashCommand,
	stringOption,
	subcommand,
	userOption,
} from "../../discord/builders.js";
import type { Command } from "../../discord/client.js";
import { MessageFlags } from "../../discord/types.js";
import { resolveLocale, t } from "../../lib/i18n.js";
import {
	editReply,
	getFocusedOption,
	getStringOption,
	getSubcommand,
	respondAutocomplete,
} from "../../lib/interactions.js";
import { errorContainer } from "../../utils/components.js";
import { CATEGORIES, executeRoleplay } from "../../utils/roleplayData.js";

const COMMON_ACTIONS = [
	"hug",
	"kiss",
	"pat",
	"cuddle",
	"slap",
	"punch",
	"poke",
	"bite",
	"lick",
	"tickle",
	"handhold",
	"nuzzle",
	"blush",
	"cry",
	"dance",
	"wave",
	"wink",
	"smile",
	"smug",
	"laugh",
	"shrug",
	"sleep",
	"happy",
	"pout",
] as const;

const COMMON_SET = new Set<string>(COMMON_ACTIONS);
const EXTRA_ACTIONS = Object.keys(CATEGORIES)
	.filter((action) => !COMMON_SET.has(action))
	.sort();

const command: Command = {
	data: slashCommand("roleplay", "Send a roleplay GIF.", [
		...COMMON_ACTIONS.map((action) =>
			subcommand(action, `Send a ${action} GIF.`, [
				userOption("target", "User to target", false),
			]),
		),
		subcommand("extra", "More roleplay actions.", [
			stringOption("action", "Roleplay action name", true, {
				autocomplete: true,
			}),
			userOption("target", "User to target", false),
		]),
	]),

	autocomplete: async (interaction, client) => {
		const query = (getFocusedOption(interaction)?.value ?? "")
			.trim()
			.toLowerCase();

		const starts: string[] = [];
		const contains: string[] = [];
		for (const action of EXTRA_ACTIONS) {
			if (!query || action.startsWith(query)) {
				starts.push(action);
			} else if (action.includes(query)) {
				contains.push(action);
			}
			if (starts.length >= 25) break;
		}

		const choices = [...starts, ...contains]
			.slice(0, 25)
			.map((action) => ({ name: action, value: action }));
		await respondAutocomplete(interaction, client, choices);
	},

	execute: async (interaction, client) => {
		const sub = getSubcommand(interaction);
		if (!sub) return;

		if (sub === "extra") {
			const action = (getStringOption(interaction, "action") ?? "")
				.trim()
				.toLowerCase();

			if (!Object.hasOwn(CATEGORIES, action)) {
				const locale = resolveLocale(interaction);
				await editReply(interaction, client, {
					components: [
						errorContainer(t(locale, "fun.roleplay.unknownAction"), locale),
					],
					flags: MessageFlags.IsComponentsV2,
				});
				return;
			}

			await executeRoleplay(interaction, client, action);
			return;
		}

		await executeRoleplay(interaction, client, sub);
	},
};

export default command;
