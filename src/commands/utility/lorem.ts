/**
 * Credits: The OpenUwU Project
 * Author:  @bre4d777 and collaborators
 * Project: Assistant Chawn
 * github.com/openUwU/assistant-chawn
 */

import {
	integerOption,
	slashCommand,
	stringOption,
} from "../../discord/builders.js";
import type { BotClient } from "../../discord/client.js";
import { type APIInteraction, MessageFlags } from "../../discord/types.js";
import { resolveLocale, t } from "../../lib/i18n.js";
import {
	editReply,
	getIntegerOption,
	getStringOption,
} from "../../lib/interactions.js";
import type { Command } from "../../types/index.js";
import {
	baseContainer,
	Separator,
	TextDisplay,
} from "../../utils/components.js";

const WORDS = [
	"lorem",
	"ipsum",
	"dolor",
	"sit",
	"amet",
	"consectetur",
	"adipiscing",
	"elit",
	"sed",
	"do",
	"eiusmod",
	"tempor",
	"incididunt",
	"ut",
	"labore",
	"et",
	"dolore",
	"magna",
	"aliqua",
	"enim",
	"ad",
	"minim",
	"veniam",
	"quis",
	"nostrud",
	"exercitation",
	"ullamco",
	"laboris",
	"nisi",
	"aliquip",
	"ex",
	"ea",
	"commodo",
	"consequat",
	"duis",
	"aute",
	"irure",
	"in",
	"reprehenderit",
	"voluptate",
	"velit",
	"esse",
	"cillum",
	"eu",
	"fugiat",
	"nulla",
	"pariatur",
	"excepteur",
	"sint",
	"occaecat",
	"cupidatat",
	"non",
	"proident",
	"sunt",
	"culpa",
	"qui",
	"officia",
	"deserunt",
	"mollit",
	"anim",
	"id",
	"est",
	"laborum",
];

function makeSentence(offset: number, len = 10): string {
	const picked: string[] = [];
	for (let i = 0; i < len; i++) {
		picked.push(WORDS[(offset + i) % WORDS.length]);
	}
	picked[0] = picked[0].charAt(0).toUpperCase() + picked[0].slice(1);
	return `${picked.join(" ")}.`;
}

const command: Command = {
	data: slashCommand(
		["utility", "lorem"],
		"Generate Lorem Ipsum placeholder text.",
		[
			stringOption("unit", "Unit to generate", false, {
				choices: [
					{ name: "Paragraphs", value: "paragraphs" },
					{ name: "Sentences", value: "sentences" },
					{ name: "Words", value: "words" },
				],
			}),
			integerOption("count", "How many to generate (1-20)", false, {
				minValue: 1,
				maxValue: 20,
			}),
		],
	),
	cooldown: 2_000,

	execute: async (interaction: APIInteraction, client: BotClient) => {
		const locale = resolveLocale(interaction);
		const unit = getStringOption(interaction, "unit") ?? "paragraphs";
		const count = Math.max(
			1,
			Math.min(20, getIntegerOption(interaction, "count") ?? 2),
		);

		let output: string;
		if (unit === "words") {
			const list: string[] = [];
			for (let i = 0; i < count; i++) {
				list.push(WORDS[i % WORDS.length]);
			}
			output = list.join(" ");
		} else if (unit === "sentences") {
			const list: string[] = [];
			for (let i = 0; i < count; i++) {
				list.push(makeSentence(i * 7, 9 + (i % 4)));
			}
			output = list.join(" ");
		} else {
			const paras: string[] = [];
			for (let p = 0; p < count; p++) {
				const sents: string[] = [];
				for (let s = 0; s < 3; s++) {
					sents.push(makeSentence(p * 17 + s * 6, 10));
				}
				paras.push(sents.join(" "));
			}
			output = paras.join("\n\n");
		}

		await editReply(interaction, client, {
			components: [
				baseContainer([
					TextDisplay(`### ${t(locale, "utility.lorem.title")}`),
					Separator(),
					TextDisplay(output.slice(0, 3500)),
				]),
			],
			flags: MessageFlags.IsComponentsV2,
		});
	},
};

export default command;
