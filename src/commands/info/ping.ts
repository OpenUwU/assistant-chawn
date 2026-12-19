/**
 * Credits: The OpenUwU Project
 * Author:  @bre4d777 and collaborators
 * Project: Assistant Chawn
 * github.com/openUwU/assistant-chawn
 */

import { slashCommand } from "../../discord/builders.js";
import type { Command } from "../../discord/client.js";
import { resolveLocale, t } from "../../lib/i18n.js";
import { editReply } from "../../lib/interactions.js";

const DISCORD_EPOCH = 1420070400000;

const command: Command = {
	data: slashCommand(["info", "ping"], "Check the bot latency."),

	execute: async (interaction, client) => {
		const locale = resolveLocale(interaction);
		const createdTimestamp =
			Number(BigInt(interaction.id) >> 22n) + DISCORD_EPOCH;
		const roundtrip = Math.max(0, Date.now() - createdTimestamp);
		const wsPing = client.gateway.getPing();
		const wsPingDisplay =
			wsPing >= 0 ? `${wsPing}ms` : t(locale, "utility.ping.measuring");

		let msgContent = `>>> 🏓 ${t(locale, "utility.ping.title")}\n${t(locale, "utility.ping.websocket")}: ${wsPingDisplay} (${t(locale, "utility.ping.roundtrip")}: ${roundtrip}ms)`;
		if (client.readyTimestamp) {
			const uptimeSec = Math.floor(client.uptime / 1000);
			msgContent += `\n${t(locale, "utility.ping.readySince", { timestamp: Math.floor(client.readyTimestamp / 1000) })} (${t(locale, "utility.ping.uptime")}: ${uptimeSec}s)`;
		}

		await editReply(interaction, client, {
			content: msgContent,
		});
	},
};

export default command;
