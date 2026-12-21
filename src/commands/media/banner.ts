/**
 * Credits: The OpenUwU Project
 * Author:  @bre4d777 and collaborators
 * Project: Assistant Chawn
 * github.com/openUwU/assistant-chawn
 */

import { slashCommand, stringOption } from "../../discord/builders.js";
import type { BotClient } from "../../discord/client.js";
import type { APIInteraction } from "../../discord/types.js";
import type { Command } from "../../types/index.js";
import {
	autocompletePinterestStyle,
	executePinterestMedia,
	PINTEREST_COMMAND_COOLDOWN_MS,
} from "../../utils/pinterestCommand.js";

const command: Command = {
	data: slashCommand(
		["media", "banner"],
		"Get 10 random Pinterest banners for a style.",
		[
			stringOption("style", "Banner style/category (50 available)", true, {
				autocomplete: true,
				maxLength: 100,
			}),
		],
	),
	cooldown: PINTEREST_COMMAND_COOLDOWN_MS,

	autocomplete: autocompletePinterestStyle,

	execute: async (interaction: APIInteraction, client: BotClient) => {
		await executePinterestMedia(interaction, client, "banner");
	},
};

export default command;
