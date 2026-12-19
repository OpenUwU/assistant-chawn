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

function splitWords(input: string): string[] {
	return input
		.replace(/([a-z0-9])([A-Z])/g, "$1 $2")
		.replace(/([A-Z]+)([A-Z][a-z])/g, "$1 $2")
		.replace(/[_\-./]+/g, " ")
		.trim()
		.split(/\s+/)
		.filter(Boolean);
}

function capitalize(word: string): string {
	return word.charAt(0).toUpperCase() + word.slice(1).toLowerCase();
}

const command: Command = {
	data: slashCommand(
		["utility", "case"],
		"Convert text between camelCase, snake_case, kebab-case, PascalCase & CONSTANT_CASE.",
		[stringOption("text", "Text to convert", true, { maxLength: 300 })],
	),
	cooldown: 2_000,

	execute: async (interaction: APIInteraction, client: BotClient) => {
		const locale = resolveLocale(interaction);
		const raw = (getStringOption(interaction, "text") ?? "").trim();
		const words = splitWords(raw);

		if (words.length === 0) {
			await editReply(interaction, client, {
				components: [errorContainer(t(locale, "utility.case.empty"), locale)],
				flags: MessageFlags.IsComponentsV2,
			});
			return;
		}

		const lower = words.map((w) => w.toLowerCase());
		const camel = lower[0] + lower.slice(1).map(capitalize).join("");
		const pascal = lower.map(capitalize).join("");
		const snake = lower.join("_");
		const kebab = lower.join("-");
		const constant = lower.map((w) => w.toUpperCase()).join("_");
		const title = lower.map(capitalize).join(" ");

		await editReply(interaction, client, {
			components: [
				baseContainer([
					TextDisplay(`### ${t(locale, "utility.case.title")}`),
					Separator(),
					TextDisplay(
						[
							`- **camelCase:** \`${camel}\``,
							`- **PascalCase:** \`${pascal}\``,
							`- **snake_case:** \`${snake}\``,
							`- **kebab-case:** \`${kebab}\``,
							`- **CONSTANT_CASE:** \`${constant}\``,
							`- **Title Case:** \`${title}\``,
						].join("\n"),
					),
				]),
			],
			flags: MessageFlags.IsComponentsV2,
		});
	},
};

export default command;
