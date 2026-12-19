/**
 * Credits: The OpenUwU Project
 * Author:  @bre4d777 and collaborators
 * Project: Assistant Chawn
 * github.com/openUwU/assistant-chawn
 */

import { setUserSteamRegion } from "../../db/users.js";
import { slashCommand, stringOption } from "../../discord/builders.js";
import type { BotClient } from "../../discord/client.js";
import { type APIInteraction, MessageFlags } from "../../discord/types.js";
import { resolveLocale, t } from "../../lib/i18n.js";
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
import { STEAM_REGION_MAP, STEAM_REGIONS } from "../../utils/steam.js";

const command: Command = {
	data: slashCommand(
		["config", "steamregion"],
		"Set your default Steam Store region for prices and charts.",
		[
			stringOption("region", "Steam Store country/region", true, {
				choices: [
					{ name: "Default (United States · USD)", value: "default" },
					...STEAM_REGIONS.map((r) => ({
						name: `${r.name} (${r.currency})`,
						value: r.code,
					})),
				],
			}),
		],
	),
	cooldown: 3_000,

	execute: async (interaction: APIInteraction, client: BotClient) => {
		const locale = resolveLocale(interaction);
		const userId = getInteractionUser(interaction).id;
		const chosen = getStringOption(interaction, "region") ?? "default";

		if (chosen === "default") {
			setUserSteamRegion(userId, null);
			await editReply(interaction, client, {
				components: [
					baseContainer([
						TextDisplay(`### ${t(locale, "config.steamregion.title")}`),
						Separator(),
						TextDisplay(t(locale, "config.steamregion.reset")),
					]),
				],
				flags: MessageFlags.IsComponentsV2,
			});
			return;
		}

		setUserSteamRegion(userId, chosen);
		const info = STEAM_REGION_MAP.get(chosen);

		await editReply(interaction, client, {
			components: [
				baseContainer([
					TextDisplay(`### ${t(locale, "config.steamregion.title")}`),
					Separator(),
					TextDisplay(
						t(locale, "config.steamregion.set", {
							region: info
								? `${info.name} (${info.code.toUpperCase()} · ${info.currency})`
								: chosen.toUpperCase(),
						}),
					),
				]),
			],
			flags: MessageFlags.IsComponentsV2,
		});
	},
};

export default command;
