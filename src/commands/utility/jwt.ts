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
	Collapsible,
	errorContainer,
	Separator,
	TextDisplay,
} from "../../utils/components.js";

function decodeBase64Url(segment: string): string {
	const normalized = segment.replace(/-/g, "+").replace(/_/g, "/");
	const padLen = (4 - (normalized.length % 4)) % 4;
	const padded = normalized + "=".repeat(padLen);
	return Buffer.from(padded, "base64").toString("utf8");
}

function formatJsonBlock(obj: unknown, maxLen: number): string {
	const raw = JSON.stringify(obj, null, 2) ?? "null";
	const clipped =
		raw.length > maxLen ? `${raw.slice(0, maxLen - 4)}\n...` : raw;
	return `\`\`\`json\n${clipped.replace(/```/g, "`\u200b``")}\n\`\`\``;
}

const command: Command = {
	data: slashCommand(
		["utility", "jwt"],
		"Decode a JWT header and payload offline.",
		[stringOption("token", "JWT string (header.payload.signature)", true)],
	),
	cooldown: 3_000,

	execute: async (interaction: APIInteraction, client: BotClient) => {
		const locale = resolveLocale(interaction);
		const rawToken = (getStringOption(interaction, "token") ?? "").trim();
		const parts = rawToken.split(".");

		if (parts.length < 2 || parts.length > 3 || !parts[0] || !parts[1]) {
			await editReply(interaction, client, {
				components: [errorContainer(t(locale, "utility.jwt.invalid"), locale)],
				flags: MessageFlags.IsComponentsV2,
			});
			return;
		}

		let header: Record<string, unknown>;
		let payload: Record<string, unknown>;
		try {
			header = JSON.parse(decodeBase64Url(parts[0])) as Record<string, unknown>;
			payload = JSON.parse(decodeBase64Url(parts[1])) as Record<
				string,
				unknown
			>;
			if (
				!header ||
				typeof header !== "object" ||
				!payload ||
				typeof payload !== "object"
			) {
				throw new Error("Invalid JSON object");
			}
		} catch {
			await editReply(interaction, client, {
				components: [errorContainer(t(locale, "utility.jwt.invalid"), locale)],
				flags: MessageFlags.IsComponentsV2,
			});
			return;
		}

		const alg = typeof header.alg === "string" ? header.alg : "unknown";
		const typ = typeof header.typ === "string" ? header.typ : "JWT";

		const metaLines = [
			`- **${t(locale, "utility.jwt.algorithm")}:** \`${alg}\` (\`${typ}\`)`,
		];

		if (typeof payload.iat === "number" && Number.isFinite(payload.iat)) {
			const sec = Math.trunc(payload.iat);
			metaLines.push(
				`- **${t(locale, "utility.jwt.issued")}:** <t:${sec}:f> (<t:${sec}:R>)`,
			);
		}
		if (typeof payload.nbf === "number" && Number.isFinite(payload.nbf)) {
			const sec = Math.trunc(payload.nbf);
			metaLines.push(
				`- **${t(locale, "utility.jwt.notBefore")}:** <t:${sec}:f> (<t:${sec}:R>)`,
			);
		}
		if (typeof payload.exp === "number" && Number.isFinite(payload.exp)) {
			const sec = Math.trunc(payload.exp);
			const expired = sec * 1000 <= Date.now();
			const state = expired
				? t(locale, "utility.jwt.expired")
				: t(locale, "utility.jwt.valid");
			metaLines.push(
				`- **${t(locale, "utility.jwt.expires")}:** <t:${sec}:f> (<t:${sec}:R>) — **${state}**`,
			);
		}

		await editReply(interaction, client, {
			components: [
				baseContainer([
					TextDisplay(`### ${t(locale, "utility.jwt.title")}`),
					Separator(),
					TextDisplay(metaLines.join("\n")),
					Collapsible([
						{
							label: t(locale, "utility.jwt.payloadLabel"),
							expanded: true,
							components: [TextDisplay(formatJsonBlock(payload, 1800))],
						},
						{
							label: t(locale, "utility.jwt.headerLabel"),
							expanded: false,
							components: [TextDisplay(formatJsonBlock(header, 900))],
						},
					]),
				]),
			],
			flags: MessageFlags.IsComponentsV2,
		});
	},
};

export default command;
