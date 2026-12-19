/**
 * Credits: The OpenUwU Project
 * Author:  @bre4d777 and collaborators
 * Project: Assistant Chawn
 * github.com/openUwU/assistant-chawn
 */

import { slashCommand } from "../../discord/builders.js";
import type { Command } from "../../discord/client.js";
import { MessageFlags } from "../../discord/types.js";
import { resolveLocale, t } from "../../lib/i18n.js";
import { editReply } from "../../lib/interactions.js";
import {
	baseContainer,
	errorContainer,
	Separator,
	TextDisplay,
} from "../../utils/components.js";

interface TriviaResponse {
	response_code: number;
	results?: Array<{
		category: string;
		difficulty: string;
		question: string;
		correct_answer: string;
		incorrect_answers: string[];
	}>;
}

const HTML_ENTITIES: Record<string, string> = {
	"&quot;": '"',
	"&#039;": "'",
	"&apos;": "'",
	"&amp;": "&",
	"&lt;": "<",
	"&gt;": ">",
	"&ldquo;": '"',
	"&rdquo;": '"',
	"&rsquo;": "'",
};

const HTML_ENTITY_RE = /&(?:quot|#039|apos|amp|lt|gt|ldquo|rdquo|rsquo);/g;

function decodeHtml(text: string): string {
	return text.replace(HTML_ENTITY_RE, (match) => HTML_ENTITIES[match] ?? match);
}

const command: Command = {
	data: slashCommand(["fun", "trivia"], "Get a random trivia question."),
	cooldown: 8_000,

	execute: async (interaction, client) => {
		const locale = resolveLocale(interaction);
		try {
			const res = await fetch("https://opentdb.com/api.php?amount=1", {
				signal: AbortSignal.timeout(10_000),
			});
			if (!res.ok) {
				await res.body?.cancel().catch(() => {});
				throw new Error(`HTTP ${res.status}`);
			}

			const data = (await res.json()) as TriviaResponse;
			const item = data.results?.[0];
			if (!item?.question || !item.correct_answer) {
				throw new Error("Empty trivia");
			}

			const question = decodeHtml(item.question).trim().slice(0, 1500);
			const answer = decodeHtml(item.correct_answer).trim().slice(0, 500);
			if (!question || !answer) {
				throw new Error("Empty trivia");
			}
			const category = decodeHtml(item.category ?? "General")
				.trim()
				.slice(0, 200);
			const rawDiff = (item.difficulty ?? "unknown").trim();
			const difficulty =
				(rawDiff.charAt(0).toUpperCase() + rawDiff.slice(1)).slice(0, 50) ||
				"Unknown";

			const container = baseContainer([
				TextDisplay(`### ${t(locale, "fun.trivia.title")}`),
				TextDisplay(`-# ${category} • ${difficulty}`),
				Separator(),
				TextDisplay(question),
				TextDisplay(`**${t(locale, "fun.trivia.answer")}:** ||${answer}||`),
			]);

			await editReply(interaction, client, {
				components: [container],
				flags: MessageFlags.IsComponentsV2,
			});
		} catch {
			await editReply(interaction, client, {
				components: [errorContainer(t(locale, "fun.trivia.failed"), locale)],
				flags: MessageFlags.IsComponentsV2,
			});
		}
	},
};

export default command;
