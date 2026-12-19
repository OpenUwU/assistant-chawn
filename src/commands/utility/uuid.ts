/**
 * Credits: The OpenUwU Project
 * Author:  @bre4d777 and collaborators
 * Project: Assistant Chawn
 * github.com/openUwU/assistant-chawn
 */

import { randomUUID } from "node:crypto";
import { integerOption, slashCommand } from "../../discord/builders.js";
import type { Command } from "../../discord/client.js";
import { editReply, getIntegerOption } from "../../lib/interactions.js";

const command: Command = {
	data: slashCommand(["utility", "uuid"], "Generate random UUID v4 values.", [
		integerOption(
			"count",
			"Number of UUIDs to generate (1-10, default: 1)",
			false,
			{
				minValue: 1,
				maxValue: 10,
			},
		),
	]),

	execute: async (interaction, client) => {
		const rawCount = getIntegerOption(interaction, "count") ?? 1;
		const count = Math.max(1, Math.min(10, rawCount));
		const uuids: string[] = [];
		for (let i = 0; i < count; i++) {
			uuids.push(randomUUID());
		}

		await editReply(interaction, client, {
			content:
				count === 1 ? `\`${uuids[0]}\`` : `\`\`\`\n${uuids.join("\n")}\n\`\`\``,
		});
	},
};

export default command;
