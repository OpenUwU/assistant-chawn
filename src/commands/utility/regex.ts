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

const VALID_FLAGS = new Set(["g", "i", "m", "s", "u", "v", "d"]);
const MAX_MATCHES = 15;

const command: Command = {
	data: slashCommand(
		["utility", "regex"],
		"Test a regular expression against text.",
		[
			stringOption("pattern", "Regular expression pattern", true, {
				maxLength: 200,
			}),
			stringOption("text", "Text to test against", true, {
				maxLength: 1000,
			}),
			stringOption("flags", "Regex flags (e.g. gi, m)", false, {
				maxLength: 8,
			}),
		],
	),
	cooldown: 3_000,

	execute: async (interaction: APIInteraction, client: BotClient) => {
		const locale = resolveLocale(interaction);
		const pattern = getStringOption(interaction, "pattern") ?? "";
		const text = getStringOption(interaction, "text") ?? "";
		const rawFlags = (getStringOption(interaction, "flags") ?? "g").trim();

		const dedupedFlags = Array.from(
			new Set(rawFlags.split("").filter((ch) => VALID_FLAGS.has(ch))),
		).join("");

		let re: RegExp;
		try {
			re = new RegExp(pattern, dedupedFlags);
		} catch (err) {
			const msg = err instanceof Error ? err.message : String(err);
			await editReply(interaction, client, {
				components: [
					errorContainer(
						t(locale, "utility.regex.invalid", { error: msg.slice(0, 200) }),
						locale,
					),
				],
				flags: MessageFlags.IsComponentsV2,
			});
			return;
		}

		const matches: string[] = [];
		if (re.global) {
			let m: RegExpExecArray | null;
			while ((m = re.exec(text)) !== null && matches.length < MAX_MATCHES) {
				const groups =
					m.length > 1 ? ` · groups: [${m.slice(1).join(", ")}]` : "";
				matches.push(
					`\`${matches.length + 1}.\` @${m.index}: \`${m[0].slice(0, 80) || "(empty)"}\`${groups}`,
				);
				if (m[0].length === 0) {
					re.lastIndex += 1;
				}
			}
		} else {
			const m = re.exec(text);
			if (m) {
				const groups =
					m.length > 1 ? ` · groups: [${m.slice(1).join(", ")}]` : "";
				matches.push(
					`\`1.\` @${m.index}: \`${m[0].slice(0, 80) || "(empty)"}\`${groups}`,
				);
			}
		}

		const resultText =
			matches.length > 0
				? matches.join("\n").slice(0, 3000)
				: t(locale, "utility.regex.noMatches");

		await editReply(interaction, client, {
			components: [
				baseContainer([
					TextDisplay(`### ${t(locale, "utility.regex.title")}`),
					TextDisplay(
						`\`/${pattern.replace(/`/g, "\\`")}/${dedupedFlags}\` · **${t(locale, "utility.regex.matchCount", { count: String(matches.length) })}**`,
					),
					Separator(),
					TextDisplay(resultText),
				]),
			],
			flags: MessageFlags.IsComponentsV2,
		});
	},
};

export default command;
