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
import { runRegex } from "../../utils/safeRegex.js";

const VALID_FLAGS = new Set(["g", "i", "m", "s", "u", "v", "d"]);
const MAX_MATCHES = 15;

const command: Command = {
	data: slashCommand(
		["dev", "regex"],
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

		try {
			new RegExp(pattern, dedupedFlags);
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

		const run = await runRegex(pattern, dedupedFlags, text, MAX_MATCHES);
		if (run.timedOut) {
			await editReply(interaction, client, {
				components: [
					errorContainer(t(locale, "utility.regex.timedOut"), locale),
				],
				flags: MessageFlags.IsComponentsV2,
			});
			return;
		}
		if (!run.ok) {
			await editReply(interaction, client, {
				components: [
					errorContainer(
						t(locale, "utility.regex.invalid", {
							error: (run.error ?? "unknown error").slice(0, 200),
						}),
						locale,
					),
				],
				flags: MessageFlags.IsComponentsV2,
			});
			return;
		}

		const matches = run.matches.map((m, i) => {
			const groups =
				m.groups.length > 0
					? ` · groups: [${m.groups.join(", ").slice(0, 500)}]`
					: "";
			return `\`${i + 1}.\` @${m.index}: \`${m.text.slice(0, 80) || "(empty)"}\`${groups}`;
		});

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
