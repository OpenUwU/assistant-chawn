/**
 * Credits: The OpenUwU Project
 * Author:  @bre4d777 and collaborators
 * Project: Assistant Chawn
 * github.com/openUwU/assistant-chawn
 */

import { slashCommand, stringOption } from "../../discord/builders.js";
import type { BotClient } from "../../discord/client.js";
import { type APIInteraction, MessageFlags } from "../../discord/types.js";
import { resolveLocale, t } from "../../lib/i18n.js";
import { editReply, getStringOption } from "../../lib/interactions.js";
import type { Command } from "../../types/index.js";
import {
	baseContainer,
	errorContainer,
	Separator,
	TextDisplay,
} from "../../utils/components.js";
import { fetchJson } from "../../utils/http.js";

interface McSrvStatResponse {
	online?: boolean;
	hostname?: string;
	port?: number;
	version?: string;
	software?: string;
	players?: {
		online?: number;
		max?: number;
	};
	motd?: {
		clean?: string[];
	};
}

const command: Command = {
	data: slashCommand(
		["info", "mcserver"],
		"Check Minecraft Java or Bedrock server status.",
		[
			stringOption(
				"address",
				"Server hostname or IP (e.g. mc.hypixel.net)",
				true,
			),
			stringOption("edition", "Minecraft edition", false, {
				choices: [
					{ name: "Java Edition", value: "java" },
					{ name: "Bedrock Edition", value: "bedrock" },
				],
			}),
		],
	),
	cooldown: 5_000,

	execute: async (interaction: APIInteraction, client: BotClient) => {
		const locale = resolveLocale(interaction);
		const address = (getStringOption(interaction, "address") ?? "").trim();
		const edition = getStringOption(interaction, "edition") ?? "java";

		if (!address || !/^[a-zA-Z0-9.:_-]{1,128}$/.test(address)) {
			await editReply(interaction, client, {
				components: [
					errorContainer(t(locale, "info.mcserver.invalidAddress"), locale),
				],
				flags: MessageFlags.IsComponentsV2,
			});
			return;
		}

		const endpoint =
			edition === "bedrock"
				? `https://api.mcsrvstat.us/bedrock/3/${encodeURIComponent(address)}`
				: `https://api.mcsrvstat.us/3/${encodeURIComponent(address)}`;

		try {
			const data = await fetchJson<McSrvStatResponse>(endpoint);
			const online = Boolean(data.online);
			const na = t(locale, "info.mcserver.na");
			const motd = data.motd?.clean?.join("\n").trim();

			const lines = [
				`> **${t(locale, "info.mcserver.status")}:** ${online ? t(locale, "info.mcserver.online") : t(locale, "info.mcserver.offline")}`,
				online
					? `> **${t(locale, "info.mcserver.players")}:** ${data.players?.online ?? 0} / ${data.players?.max ?? 0}`
					: null,
				online
					? `> **${t(locale, "info.mcserver.version")}:** ${data.version ?? na}`
					: null,
				data.software
					? `> **${t(locale, "info.mcserver.software")}:** ${data.software}`
					: null,
			]
				.filter(Boolean)
				.join("\n");

			const children = [
				TextDisplay(`### ${data.hostname || address}`),
				Separator(),
				TextDisplay(lines),
			];

			if (motd) {
				children.push(
					Separator(),
					TextDisplay(`\`\`\`\n${motd.slice(0, 500)}\n\`\`\``),
				);
			}

			await editReply(interaction, client, {
				components: [baseContainer(children)],
				flags: MessageFlags.IsComponentsV2,
			});
		} catch {
			await editReply(interaction, client, {
				components: [
					errorContainer(
						t(locale, "info.mcserver.fetchError", {
							address: address.slice(0, 64),
						}),
						locale,
					),
				],
				flags: MessageFlags.IsComponentsV2,
			});
		}
	},
};

export default command;
