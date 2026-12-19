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

const command: Command = {
	data: slashCommand(["utility", "json"], "Format, minify, or validate JSON.", [
		stringOption("input", "JSON string to process", true),
		stringOption("action", "Operation to perform", false, {
			choices: [
				{ name: "Format (Pretty)", value: "format" },
				{ name: "Minify", value: "minify" },
				{ name: "Validate Only", value: "validate" },
			],
		}),
	]),
	cooldown: 2_000,

	execute: async (interaction: APIInteraction, client: BotClient) => {
		const locale = resolveLocale(interaction);
		const input = (getStringOption(interaction, "input") ?? "").trim();
		const action = getStringOption(interaction, "action") ?? "format";

		let parsed: unknown;
		try {
			parsed = JSON.parse(input);
		} catch (err) {
			const msg = err instanceof Error ? err.message : String(err);
			await editReply(interaction, client, {
				components: [
					errorContainer(
						t(locale, "utility.json.invalid", { error: msg.slice(0, 300) }),
						locale,
					),
				],
				flags: MessageFlags.IsComponentsV2,
			});
			return;
		}

		const kind = Array.isArray(parsed)
			? `array (${parsed.length})`
			: parsed === null
				? "null"
				: typeof parsed === "object"
					? `object (${Object.keys(parsed).length} keys)`
					: typeof parsed;

		if (action === "validate") {
			await editReply(interaction, client, {
				components: [
					baseContainer([
						TextDisplay(`### ${t(locale, "utility.json.validTitle")}`),
						Separator(),
						TextDisplay(
							t(locale, "utility.json.validBody", {
								kind,
								bytes: String(Buffer.byteLength(input, "utf8")),
							}),
						),
					]),
				],
				flags: MessageFlags.IsComponentsV2,
			});
			return;
		}

		const formatted =
			action === "minify"
				? JSON.stringify(parsed)
				: JSON.stringify(parsed, null, 2);
		const safeOut =
			formatted.length > 3500 ? `${formatted.slice(0, 3496)}\n...` : formatted;

		await editReply(interaction, client, {
			components: [
				baseContainer([
					TextDisplay(
						`### ${t(locale, action === "minify" ? "utility.json.minifiedTitle" : "utility.json.formattedTitle")}`,
					),
					Separator(),
					TextDisplay(
						`\`\`\`json\n${safeOut.replace(/```/g, "`\u200b``")}\n\`\`\``,
					),
				]),
			],
			flags: MessageFlags.IsComponentsV2,
		});
	},
};

export default command;
