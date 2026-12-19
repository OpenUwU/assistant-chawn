/**
 * Credits: The OpenUwU Project
 * Author:  @bre4d777 and collaborators
 * Project: Assistant Chawn
 * github.com/openUwU/assistant-chawn
 */

import type { SupportedLocale } from "../../db/users.js";
import {
	slashCommand,
	stringOption,
	subcommand,
} from "../../discord/builders.js";
import type { BotClient, Command } from "../../discord/client.js";
import {
	type APIInteraction,
	type APIMessageComponent,
	MessageFlags,
} from "../../discord/types.js";
import { resolveLocale, t } from "../../lib/i18n.js";
import {
	buildCustomId,
	editReply,
	getInteractionUser,
	getStringOption,
	getSubcommand,
} from "../../lib/interactions.js";
import {
	ActionRow,
	errorContainer,
	secondaryButton,
} from "../../utils/components.js";

const CODEBLOCK_OVERHEAD = "```text\n\n```".length;
const PAGE_LIMIT = 2000 - CODEBLOCK_OVERHEAD;

function base64Encode(text: string): string {
	return Buffer.from(text, "utf8").toString("base64");
}

function base64Decode(text: string): string {
	return Buffer.from(text, "base64").toString("utf8");
}

function isValidBase64(stripped: string): boolean {
	if (stripped.length === 0 || stripped.length % 4 !== 0) return false;
	if (!/^[A-Za-z0-9+/]+={0,2}$/.test(stripped)) return false;
	return base64Encode(base64Decode(stripped)) === stripped;
}

function paginate(text: string, max: number): string[] {
	if (text.length === 0) return [""];
	const pages: string[] = [];
	for (let i = 0; i < text.length; i += max) {
		pages.push(text.slice(i, i + max));
	}
	return pages;
}

function escapeCodeblock(text: string): string {
	return text.replace(/`{3,}/g, (match) => match.split("").join("\u200b"));
}

export function buildBase64Content(
	pages: string[],
	index: number,
	_locale: SupportedLocale = "en",
): string {
	const safeIndex = Math.max(0, Math.min(pages.length - 1, index));
	return `\`\`\`text\n${escapeCodeblock(pages[safeIndex] ?? "")}\n\`\`\``;
}

export function buildBase64Row(
	pages: string[],
	index: number,
	userId: string,
	disableAll = false,
	locale: SupportedLocale = "en",
): APIMessageComponent {
	const total = pages.length;
	const safeIndex = Math.max(0, Math.min(total - 1, index));
	const payload = JSON.stringify({ pages, index: safeIndex });
	const prev = secondaryButton(
		t(locale, "utility.base64.prev"),
		buildCustomId("b64_prev", userId, payload),
		disableAll || safeIndex === 0,
	);
	const page = secondaryButton(`${safeIndex + 1}/${total}`, "b64_page", true);
	const next = secondaryButton(
		t(locale, "utility.base64.next"),
		buildCustomId("b64_next", userId, payload),
		disableAll || safeIndex === total - 1,
	);
	return ActionRow([prev, page, next]);
}

async function replyPaginated(
	interaction: APIInteraction,
	client: BotClient,
	userId: string,
	result: string,
	locale: SupportedLocale,
): Promise<void> {
	// Escape triple backticks before paginating so escaping never overflows PAGE_LIMIT
	const pages = paginate(escapeCodeblock(result), PAGE_LIMIT);

	await editReply(interaction, client, {
		content: buildBase64Content(pages, 0, locale),
		components:
			pages.length > 1 ? [buildBase64Row(pages, 0, userId, false, locale)] : [],
	});
}

const command: Command = {
	data: slashCommand(["dev", "base64"], "Encode or decode text using base64.", [
		subcommand("encode", "Encode text to base64.", [
			stringOption("text", "The text to encode", true),
		]),
		subcommand("decode", "Decode base64 text.", [
			stringOption("text", "The base64 text to decode", true),
		]),
	]),

	execute: async (interaction, client) => {
		const locale = resolveLocale(interaction);
		const subcommandName = getSubcommand(interaction);
		const text = getStringOption(interaction, "text");
		if (!subcommandName || text === null) {
			await editReply(interaction, client, {
				components: [errorContainer(t(locale, "common.missingOption"), locale)],
				flags: MessageFlags.IsComponentsV2,
			});
			return;
		}

		const user = getInteractionUser(interaction);

		try {
			if (subcommandName === "encode") {
				const encoded = base64Encode(text);
				await replyPaginated(interaction, client, user.id, encoded, locale);
				return;
			}

			if (subcommandName === "decode") {
				const stripped = text.replace(/\s+/g, "");
				if (!isValidBase64(stripped)) {
					await editReply(interaction, client, {
						components: [
							errorContainer(t(locale, "utility.base64.invalid"), locale),
						],
						flags: MessageFlags.IsComponentsV2,
					});
					return;
				}

				const decoded = base64Decode(stripped);
				await replyPaginated(interaction, client, user.id, decoded, locale);
				return;
			}
		} catch {
			await editReply(interaction, client, {
				components: [errorContainer(t(locale, "utility.base64.error"), locale)],
				flags: MessageFlags.IsComponentsV2,
			});
		}
	},
};

export default command;
