/**
 * Credits: The OpenUwU Project
 * Author:  @bre4d777 and collaborators
 * Project: Assistant Chawn
 * github.com/openUwU/assistant-chawn
 */

import {
	mediaGallery,
	slashCommand,
	stringOption,
} from "../../discord/builders.js";
import { MessageFlags } from "../../discord/types.js";
import { resolveLocale, t } from "../../lib/i18n.js";
import { editReply, getStringOption } from "../../lib/interactions.js";
import type { Command } from "../../types/index.js";
import { errorContainer } from "../../utils/components.js";
import { popcatImage } from "../../utils/popcat.js";

const SINGLE_TEMPLATES = new Set([
	"biden",
	"pikachu",
	"oogway",
	"sadcat",
	"alert",
	"caution",
	"facts",
	"unforgivable",
	"couldread",
	"supreme",
]);

const TWO_TEMPLATES = new Set(["drake", "pooh", "happysad"]);

const TEMPLATE_CHOICES = [
	{ name: "Biden Tweet", value: "biden" },
	{ name: "Surprised Pikachu", value: "pikachu" },
	{ name: "Master Oogway", value: "oogway" },
	{ name: "Sad Cat", value: "sadcat" },
	{ name: "iPhone Alert", value: "alert" },
	{ name: "Caution Sign", value: "caution" },
	{ name: "Facts Book", value: "facts" },
	{ name: "Unforgivable", value: "unforgivable" },
	{ name: "Could Read", value: "couldread" },
	{ name: "Supreme Logo", value: "supreme" },
	{ name: "Drake (2 texts)", value: "drake" },
	{ name: "Tuxedo Pooh (2 texts)", value: "pooh" },
	{ name: "Happy / Sad (2 texts)", value: "happysad" },
];

const command: Command = {
	data: slashCommand(["fun", "memeimg"], "Generate a meme image from text.", [
		stringOption("template", "Meme template", true, {
			choices: TEMPLATE_CHOICES,
		}),
		stringOption("text", "Primary text", true, { maxLength: 200 }),
		stringOption("text2", "Second text (for 2-panel templates)", false, {
			maxLength: 200,
		}),
	]),
	cooldown: 10_000,

	execute: async (interaction, client) => {
		const locale = resolveLocale(interaction);
		const template = (getStringOption(interaction, "template") ?? "").trim();
		const text1 = (getStringOption(interaction, "text") ?? "").trim();
		const text2 = (getStringOption(interaction, "text2") ?? "").trim();

		if (!text1) {
			await editReply(interaction, client, {
				components: [
					errorContainer(t(locale, "fun.memeimg.emptyText"), locale),
				],
				flags: MessageFlags.IsComponentsV2,
			});
			return;
		}

		let path: string;
		if (TWO_TEMPLATES.has(template)) {
			if (!text2) {
				await editReply(interaction, client, {
					components: [
						errorContainer(
							t(locale, "fun.memeimg.requiresTwo", { template }),
							locale,
						),
					],
					flags: MessageFlags.IsComponentsV2,
				});
				return;
			}
			path = `/${template}?text1=${encodeURIComponent(text1)}&text2=${encodeURIComponent(text2)}`;
		} else if (SINGLE_TEMPLATES.has(template)) {
			path = `/${template}?text=${encodeURIComponent(text1)}`;
		} else {
			await editReply(interaction, client, {
				components: [
					errorContainer(t(locale, "fun.memeimg.unknownTemplate"), locale),
				],
				flags: MessageFlags.IsComponentsV2,
			});
			return;
		}

		try {
			const file = await popcatImage(path, `${template}.png`);
			await editReply(
				interaction,
				client,
				{
					components: [
						mediaGallery([{ media: { url: `attachment://${file.name}` } }]),
					],
					flags: MessageFlags.IsComponentsV2,
				},
				[file],
			);
		} catch {
			await editReply(interaction, client, {
				components: [errorContainer(t(locale, "fun.memeimg.failed"), locale)],
				flags: MessageFlags.IsComponentsV2,
			});
		}
	},
};

export default command;
