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
	subcommand,
} from "../../discord/builders.js";
import type { BotClient } from "../../discord/client.js";
import { type APIInteraction, MessageFlags } from "../../discord/types.js";
import { resolveLocale, t } from "../../lib/i18n.js";
import {
	editReply,
	getIntegerOption,
	getStringOption,
	getSubcommand,
} from "../../lib/interactions.js";
import type { Command } from "../../types/index.js";
import {
	baseContainer,
	errorContainer,
	Separator,
	TextDisplay,
} from "../../utils/components.js";

const command: Command = {
	data: slashCommand(
		["utility", "binary"],
		"Convert between text, binary, hex, and decimal.",
		[
			subcommand("encode", "Convert text to binary and hex", [
				stringOption("text", "Text to encode", true, { maxLength: 300 }),
			]),
			subcommand("decode", "Convert binary (8-bit bytes) back to text", [
				stringOption("binary", "Binary string (e.g. 01001000 01101001)", true, {
					maxLength: 2000,
				}),
			]),
			subcommand("number", "Convert an integer to binary, hex, and octal", [
				integerOption("value", "Integer value", true, {
					minValue: 0,
					maxValue: Number.MAX_SAFE_INTEGER,
				}),
			]),
		],
	),
	cooldown: 2_000,

	execute: async (interaction: APIInteraction, client: BotClient) => {
		const locale = resolveLocale(interaction);
		const sub = getSubcommand(interaction);

		if (sub === "encode") {
			const text = getStringOption(interaction, "text") ?? "";
			const bytes = Buffer.from(text, "utf8");
			const bin = Array.from(bytes, (b) => b.toString(2).padStart(8, "0")).join(
				" ",
			);
			const hex = bytes.toString("hex");

			await editReply(interaction, client, {
				components: [
					baseContainer([
						TextDisplay(`### ${t(locale, "utility.binary.encodeTitle")}`),
						Separator(),
						TextDisplay(
							`**Binary:**\n\`\`\`\n${bin.slice(0, 1500)}\n\`\`\`\n**Hex:** \`${hex.slice(0, 800)}\``,
						),
					]),
				],
				flags: MessageFlags.IsComponentsV2,
			});
			return;
		}

		if (sub === "decode") {
			const raw = (getStringOption(interaction, "binary") ?? "")
				.replace(/\s+/g, "")
				.trim();

			if (!raw || !/^[01]+$/.test(raw) || raw.length % 8 !== 0) {
				await editReply(interaction, client, {
					components: [
						errorContainer(t(locale, "utility.binary.invalidBinary"), locale),
					],
					flags: MessageFlags.IsComponentsV2,
				});
				return;
			}

			const byteArr: number[] = [];
			for (let i = 0; i < raw.length; i += 8) {
				byteArr.push(Number.parseInt(raw.slice(i, i + 8), 2));
			}
			const decoded = Buffer.from(byteArr).toString("utf8");

			await editReply(interaction, client, {
				components: [
					baseContainer([
						TextDisplay(`### ${t(locale, "utility.binary.decodeTitle")}`),
						Separator(),
						TextDisplay(
							`\`\`\`\n${decoded.slice(0, 1800).replace(/```/g, "`\u200b``")}\n\`\`\``,
						),
					]),
				],
				flags: MessageFlags.IsComponentsV2,
			});
			return;
		}

		if (sub === "number") {
			const value = getIntegerOption(interaction, "value");
			if (value === null || !Number.isInteger(value) || value < 0) {
				await editReply(interaction, client, {
					components: [
						errorContainer(t(locale, "utility.binary.invalidNumber"), locale),
					],
					flags: MessageFlags.IsComponentsV2,
				});
				return;
			}

			await editReply(interaction, client, {
				components: [
					baseContainer([
						TextDisplay(`### ${t(locale, "utility.binary.numberTitle")}`),
						Separator(),
						TextDisplay(
							[
								`- **Decimal:** \`${value}\``,
								`- **Binary:** \`0b${value.toString(2)}\``,
								`- **Hex:** \`0x${value.toString(16).toUpperCase()}\``,
								`- **Octal:** \`0o${value.toString(8)}\``,
							].join("\n"),
						),
					]),
				],
				flags: MessageFlags.IsComponentsV2,
			});
		}
	},
};

export default command;
