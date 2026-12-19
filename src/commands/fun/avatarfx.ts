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
	userOption,
} from "../../discord/builders.js";
import { type APIUser, MessageFlags } from "../../discord/types.js";
import { resolveLocale, t } from "../../lib/i18n.js";
import {
	editReply,
	getInteractionUser,
	getStringOption,
	getUserOption,
} from "../../lib/interactions.js";
import type { Command } from "../../types/index.js";
import { errorContainer } from "../../utils/components.js";
import { popcatImage } from "../../utils/popcat.js";

const EFFECTS = new Set([
	"wanted",
	"jail",
	"clown",
	"drip",
	"communism",
	"blur",
	"invert",
	"greyscale",
	"ad",
	"jokeoverhead",
	"mnm",
]);

const EFFECT_CHOICES = [
	{ name: "Wanted Poster", value: "wanted" },
	{ name: "Jail Bars", value: "jail" },
	{ name: "Clown", value: "clown" },
	{ name: "Drip", value: "drip" },
	{ name: "Communism", value: "communism" },
	{ name: "Blur", value: "blur" },
	{ name: "Invert", value: "invert" },
	{ name: "Greyscale", value: "greyscale" },
	{ name: "Ad", value: "ad" },
	{ name: "Joke Over Head", value: "jokeoverhead" },
	{ name: "M&M", value: "mnm" },
];

function getAvatarPngUrl(user: APIUser): string {
	if (user.avatar) {
		return `https://cdn.discordapp.com/avatars/${user.id}/${user.avatar}.png?size=512`;
	}
	const idx =
		user.discriminator && user.discriminator !== "0"
			? Number(user.discriminator) % 5
			: Number((BigInt(user.id) >> 22n) % 6n);
	return `https://cdn.discordapp.com/embed/avatars/${idx}.png`;
}

const command: Command = {
	data: slashCommand(
		["fun", "avatarfx"],
		"Apply a fun image effect to a user's avatar.",
		[
			stringOption("effect", "Image effect to apply", true, {
				choices: EFFECT_CHOICES,
			}),
			userOption("user", "Target user (defaults to you)", false),
		],
	),
	cooldown: 10_000,

	execute: async (interaction, client) => {
		const locale = resolveLocale(interaction);
		const effect = (getStringOption(interaction, "effect") ?? "").trim();
		if (!EFFECTS.has(effect)) {
			await editReply(interaction, client, {
				components: [errorContainer(t(locale, "fun.avatarfx.unknown"), locale)],
				flags: MessageFlags.IsComponentsV2,
			});
			return;
		}

		const target =
			getUserOption(interaction, "user") ?? getInteractionUser(interaction);
		const avatarUrl = getAvatarPngUrl(target);

		try {
			const file = await popcatImage(
				`/${effect}?image=${encodeURIComponent(avatarUrl)}`,
				`${effect}.png`,
			);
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
				components: [errorContainer(t(locale, "fun.avatarfx.failed"), locale)],
				flags: MessageFlags.IsComponentsV2,
			});
		}
	},
};

export default command;
