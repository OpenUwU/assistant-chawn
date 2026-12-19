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
	Separator,
	TextDisplay,
} from "../../utils/components.js";

function computeLineDiff(
	aLines: string[],
	bLines: string[],
): { lines: string[]; added: number; removed: number } {
	const m = aLines.length;
	const n = bLines.length;
	const dp: number[][] = Array.from({ length: m + 1 }, () =>
		new Array<number>(n + 1).fill(0),
	);

	for (let i = m - 1; i >= 0; i--) {
		for (let j = n - 1; j >= 0; j--) {
			dp[i][j] =
				aLines[i] === bLines[j]
					? dp[i + 1][j + 1] + 1
					: Math.max(dp[i + 1][j], dp[i][j + 1]);
		}
	}

	const lines: string[] = [];
	let added = 0;
	let removed = 0;
	let i = 0;
	let j = 0;

	while (i < m && j < n) {
		if (aLines[i] === bLines[j]) {
			lines.push(`  ${aLines[i]}`);
			i++;
			j++;
		} else if (dp[i + 1][j] >= dp[i][j + 1]) {
			lines.push(`- ${aLines[i]}`);
			removed++;
			i++;
		} else {
			lines.push(`+ ${bLines[j]}`);
			added++;
			j++;
		}
	}
	while (i < m) {
		lines.push(`- ${aLines[i]}`);
		removed++;
		i++;
	}
	while (j < n) {
		lines.push(`+ ${bLines[j]}`);
		added++;
		j++;
	}

	return { lines, added, removed };
}

const command: Command = {
	data: slashCommand(
		["utility", "diff"],
		"Compare two text blocks line-by-line.",
		[
			stringOption("original", "Original text (use \\n for newlines)", true, {
				maxLength: 1500,
			}),
			stringOption("updated", "Updated text (use \\n for newlines)", true, {
				maxLength: 1500,
			}),
		],
	),
	cooldown: 3_000,

	execute: async (interaction: APIInteraction, client: BotClient) => {
		const locale = resolveLocale(interaction);
		const origRaw = (getStringOption(interaction, "original") ?? "").replace(
			/\\n/g,
			"\n",
		);
		const updRaw = (getStringOption(interaction, "updated") ?? "").replace(
			/\\n/g,
			"\n",
		);

		const aLines = origRaw.split("\n").slice(0, 60);
		const bLines = updRaw.split("\n").slice(0, 60);
		const { lines, added, removed } = computeLineDiff(aLines, bLines);

		const body =
			added === 0 && removed === 0
				? t(locale, "utility.diff.identical")
				: `\`\`\`diff\n${lines.join("\n").slice(0, 3200).replace(/```/g, "`\u200b``")}\n\`\`\``;

		await editReply(interaction, client, {
			components: [
				baseContainer([
					TextDisplay(`### ${t(locale, "utility.diff.title")}`),
					TextDisplay(`\`+${added}\` / \`-${removed}\``),
					Separator(),
					TextDisplay(body),
				]),
			],
			flags: MessageFlags.IsComponentsV2,
		});
	},
};

export default command;
