/**
 * Credits: The OpenUwU Project
 * Author:  @bre4d777 and collaborators
 * Project: Assistant Chawn
 * github.com/openUwU/assistant-chawn
 */

import { slashCommand, stringOption } from "../../discord/builders.js";
import { MenuActionItemStyle, MessageFlags } from "../../discord/types.js";
import { resolveLocale, t } from "../../lib/i18n.js";
import { editReply, getStringOption } from "../../lib/interactions.js";
import type { Command } from "../../types/index.js";
import {
	ActionRow,
	baseContainer,
	errorContainer,
	linkButton,
	MenuActionItem,
	OverflowMenu,
	TextDisplay,
} from "../../utils/components.js";

const command: Command = {
	data: slashCommand(
		["utility", "emoji"],
		"get the CDN URL of a Discord emoji",
		[stringOption("emoji", "the emoji", true)],
	),
	execute: async (interaction, client) => {
		const locale = resolveLocale(interaction);
		const input = getStringOption(interaction, "emoji") ?? "";
		const match = input.match(/<(?<animated>a)?:(?<name>\w+):(?<id>\d+)>/);

		if (!match?.groups) {
			await editReply(interaction, client, {
				components: [
					errorContainer(t(locale, "utility.emoji.invalid"), locale),
				],
				flags: MessageFlags.IsComponentsV2,
			});
			return;
		}

		const { animated, name, id } = match.groups;
		const safeId = id.slice(0, 32);
		const ext = animated ? "gif" : "png";
		const url = `https://cdn.discordapp.com/emojis/${safeId}.${ext}?quality=lossless&`;

		await editReply(interaction, client, {
			components: [
				baseContainer([
					TextDisplay(
						t(
							locale,
							animated ? "utility.emoji.animated" : "utility.emoji.notAnimated",
							{ name: name.slice(0, 64) },
						),
					),
					ActionRow([
						linkButton(
							t(locale, "utility.emoji.view", { size: "2048x2048" }),
							`${url}size=2048`,
						),
						OverflowMenu([
							{
								components: [
									MenuActionItem(
										t(locale, "utility.emoji.view", { size: "512x512" }),
										{
											style: MenuActionItemStyle.Link,
											url: `${url}size=512`,
										},
									),
									MenuActionItem(
										t(locale, "utility.emoji.view", { size: "1024x1024" }),
										{
											style: MenuActionItemStyle.Link,
											url: `${url}size=1024`,
										},
									),
									MenuActionItem(
										t(locale, "utility.emoji.view", { size: "2048x2048" }),
										{
											style: MenuActionItemStyle.Link,
											url: `${url}size=2048`,
										},
									),
								],
							},
						]),
					]),
				]),
			],
			flags: MessageFlags.IsComponentsV2,
		});
	},
};

export default command;
