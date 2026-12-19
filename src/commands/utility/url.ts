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
	ActionRow,
	baseContainer,
	Collapsible,
	errorContainer,
	linkButton,
	Separator,
	TextDisplay,
} from "../../utils/components.js";

const TRACKING_PARAMS = new Set([
	"fbclid",
	"gclid",
	"dclid",
	"msclkid",
	"mc_cid",
	"mc_eid",
	"igshid",
	"si",
	"feature",
	"ref",
	"ref_src",
	"spm",
	"_hsenc",
	"_hsmi",
]);

function isTrackingParam(key: string): boolean {
	const lower = key.toLowerCase();
	return lower.startsWith("utm_") || TRACKING_PARAMS.has(lower);
}

const command: Command = {
	data: slashCommand(
		["utility", "url"],
		"Parse a URL's parts and strip tracking parameters.",
		[stringOption("url", "URL to inspect and clean", true)],
	),
	cooldown: 2_000,

	execute: async (interaction: APIInteraction, client: BotClient) => {
		const locale = resolveLocale(interaction);
		const raw = (getStringOption(interaction, "url") ?? "").trim();

		let parsed: URL;
		try {
			parsed = new URL(raw);
			if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
				throw new Error("Unsupported protocol");
			}
		} catch {
			await editReply(interaction, client, {
				components: [errorContainer(t(locale, "utility.url.invalid"), locale)],
				flags: MessageFlags.IsComponentsV2,
			});
			return;
		}

		const params = Array.from(parsed.searchParams.entries());
		const cleaned = new URL(parsed.toString());
		let removedCount = 0;
		for (const [key] of params) {
			if (isTrackingParam(key)) {
				cleaned.searchParams.delete(key);
				removedCount++;
			}
		}

		const cleanUrl = cleaned.toString();
		const lines = [
			`- **${t(locale, "utility.url.host")}:** \`${parsed.host}\``,
			`- **${t(locale, "utility.url.path")}:** \`${parsed.pathname || "/"}\``,
			parsed.hash
				? `- **${t(locale, "utility.url.hash")}:** \`${parsed.hash}\``
				: null,
			`- **${t(locale, "utility.url.stripped")}:** **${removedCount}**`,
			`- **${t(locale, "utility.url.cleanUrl")}:** \`${cleanUrl.slice(0, 1000)}\``,
		]
			.filter(Boolean)
			.join("\n");

		const children = [
			TextDisplay(`### ${t(locale, "utility.url.title")}`),
			Separator(),
			TextDisplay(lines),
		];

		if (params.length > 0) {
			const paramText = params
				.slice(0, 20)
				.map(
					([k, v]) =>
						`- \`${k}\` = \`${v.slice(0, 100)}\`${isTrackingParam(k) ? ` *(${t(locale, "utility.url.tracking")})*` : ""}`,
				)
				.join("\n");
			children.push(
				Collapsible([
					{
						label: t(locale, "utility.url.paramsLabel", {
							count: String(params.length),
						}),
						expanded: false,
						components: [TextDisplay(paramText)],
					},
				]),
			);
		} else if (cleanUrl.length <= 512) {
			children.push(Separator());
		}

		if (cleanUrl.length <= 512) {
			children.push(
				ActionRow([linkButton(t(locale, "utility.url.openBtn"), cleanUrl)]),
			);
		}

		await editReply(interaction, client, {
			components: [baseContainer(children)],
			flags: MessageFlags.IsComponentsV2,
		});
	},
};

export default command;
