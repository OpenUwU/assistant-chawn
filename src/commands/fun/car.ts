/**
 * Credits: The OpenUwU Project
 * Author:  @bre4d777 and collaborators
 * Project: Assistant Chawn
 * github.com/openUwU/assistant-chawn
 */

import { mediaGallery, slashCommand } from "../../discord/builders.js";
import { MessageFlags } from "../../discord/types.js";
import { resolveLocale, t } from "../../lib/i18n.js";
import { editReply } from "../../lib/interactions.js";
import type { Command } from "../../types/index.js";
import {
	baseContainer,
	errorContainer,
	TextDisplay,
} from "../../utils/components.js";
import { popcatJson } from "../../utils/popcat.js";

interface PopcatCar {
	title?: string;
	image?: string;
}

const command: Command = {
	data: slashCommand(["fun", "car"], "Get a random car picture."),
	cooldown: 8_000,

	execute: async (interaction, client) => {
		const locale = resolveLocale(interaction);
		try {
			const c = await popcatJson<PopcatCar>("/car");
			if (!c.image) throw new Error("Missing car image");

			await editReply(interaction, client, {
				components: [
					baseContainer([
						...(c.title ? [TextDisplay(`### ${c.title.slice(0, 200)}`)] : []),
						mediaGallery([{ media: { url: c.image } }]),
					]),
				],
				flags: MessageFlags.IsComponentsV2,
			});
		} catch {
			await editReply(interaction, client, {
				components: [errorContainer(t(locale, "fun.car.failed"), locale)],
				flags: MessageFlags.IsComponentsV2,
			});
		}
	},
};

export default command;
