/**
 * Credits: The OpenUwU Project
 * Author:  @bre4d777 and collaborators
 * Project: Assistant Chawn
 * github.com/openUwU/assistant-chawn
 */

import { readFileSync } from "node:fs";
import { join } from "node:path";
import type { SupportedLocale } from "../../db/users.js";
import {
	slashCommand,
	stringOption,
	subcommand,
} from "../../discord/builders.js";
import type { BotClient } from "../../discord/client.js";
import { type APIInteraction, MessageFlags } from "../../discord/types.js";
import { resolveLocale, t } from "../../lib/i18n.js";
import {
	editReply,
	getFocusedOption,
	getStringOption,
	getSubcommand,
	respondAutocomplete,
} from "../../lib/interactions.js";
import type { Command } from "../../types/index.js";
import {
	ActionRow,
	errorContainer,
	linkButton,
} from "../../utils/components.js";

const API_URL = "https://sourceb.in/api";

interface LanguageEntry {
	id: number;
	name: string;
	aliases: string[];
}

const languages: LanguageEntry[] = JSON.parse(
	readFileSync(join(process.cwd(), "data", "languages.json"), "utf8"),
) as LanguageEntry[];

interface SourcebinFileData {
	name?: string;
	content?: string;
	languageId: number;
}

interface SourcebinPostBody {
	title?: string;
	description?: string;
	files: SourcebinFileData[];
}

interface SourcebinPostResponse {
	key: string;
}

function resolveLanguageId(
	language: string,
	locale: SupportedLocale = "en",
): number {
	const trimmed = language.trim();
	if (/^\d+$/.test(trimmed)) {
		const id = Number(trimmed);
		if (languages.some((lang) => lang.id === id)) {
			return id;
		}
	}

	const normalized = trimmed.toLowerCase();
	for (const lang of languages) {
		const matches =
			lang.name.toLowerCase() === normalized ||
			lang.aliases.some((alias) => alias.toLowerCase() === normalized);

		if (matches) return lang.id;
	}

	throw new Error(t(locale, "utility.paste.unknownLanguage", { language }));
}

function buildSourcebinUrls(key: string) {
	return {
		key,
		url: `https://sourceb.in/${key}`,
		shortUrl: `https://srcb.in/${key}`,
	};
}

async function createSourcebin(
	content: string,
	language: string,
	title?: string,
	locale: SupportedLocale = "en",
): Promise<{ key: string; url: string; shortUrl: string }> {
	const languageId = resolveLanguageId(language, locale);

	const body: SourcebinPostBody = {
		title,
		files: [{ content, languageId }],
	};

	const res = await fetch(`${API_URL}/bins`, {
		method: "POST",
		headers: {
			"Content-Type": "application/json",
			Accept: "application/json",
		},
		body: JSON.stringify(body),
		signal: AbortSignal.timeout(10_000),
	});

	if (!res.ok) {
		const errBody = (await res.json().catch(() => null)) as {
			message?: string;
		} | null;
		throw new Error(errBody?.message ?? t(locale, "utility.paste.createError"));
	}

	const data = (await res.json()) as SourcebinPostResponse;
	if (
		typeof data?.key !== "string" ||
		data.key.length > 256 ||
		!/^[a-zA-Z0-9_-]+$/.test(data.key)
	) {
		throw new Error(t(locale, "utility.paste.createError"));
	}
	return buildSourcebinUrls(data.key);
}

function isValidHttpUrl(url: string): boolean {
	if (!url || url.length > 512 || /\s/.test(url)) return false;
	try {
		const parsed = new URL(url);
		return parsed.protocol === "http:" || parsed.protocol === "https:";
	} catch {
		return false;
	}
}

const command: Command = {
	data: slashCommand(["utility", "paste"], "paste related commands", [
		subcommand("rs", "create a quick plaintext paste (paste.rs)", [
			stringOption("text", "the text to paste", true),
		]),
		subcommand(
			"sourcebin",
			"create a paste with syntax highlighting (sourceb.in)",
			[
				stringOption("text", "the text to paste", true),
				stringOption("title", "optional title", false),
				stringOption("language", "syntax highlighting language", false, {
					autocomplete: true,
				}),
			],
		),
	]),

	autocomplete: async (interaction: APIInteraction, client: BotClient) => {
		const focused = getFocusedOption(interaction);
		const query = (focused?.value ?? "").trim().toLowerCase();

		const choices = languages
			.filter(
				(lang) =>
					lang.name.toLowerCase().includes(query) ||
					lang.aliases.some((alias) => alias.toLowerCase().includes(query)),
			)
			.slice(0, 25)
			.map((lang) => ({
				name: (lang.name.trim() || String(lang.id)).slice(0, 100),
				value: String(lang.id).slice(0, 100),
			}));

		await respondAutocomplete(interaction, client, choices);
	},

	cooldown: 10_000,
	execute: async (interaction: APIInteraction, client: BotClient) => {
		const locale = resolveLocale(interaction);
		const subcommandName = getSubcommand(interaction);
		const text = getStringOption(interaction, "text") ?? "";

		if (!text) {
			await editReply(interaction, client, {
				components: [
					errorContainer(t(locale, "utility.paste.emptyText"), locale),
				],
				flags: MessageFlags.IsComponentsV2,
			});
			return;
		}

		if (text.length > 25000) {
			await editReply(interaction, client, {
				components: [
					errorContainer(t(locale, "utility.paste.tooLong"), locale),
				],
				flags: MessageFlags.IsComponentsV2,
			});
			return;
		}

		if (subcommandName === "rs") {
			try {
				const res = await fetch("https://paste.rs/", {
					method: "POST",
					body: text,
					signal: AbortSignal.timeout(10_000),
				});

				if (!res.ok) {
					await res.body?.cancel().catch(() => {});
					await editReply(interaction, client, {
						components: [
							errorContainer(t(locale, "utility.paste.createError"), locale),
						],
						flags: MessageFlags.IsComponentsV2,
					});
					return;
				}

				const url = (await res.text()).trim();
				if (!isValidHttpUrl(url)) {
					await editReply(interaction, client, {
						components: [
							errorContainer(t(locale, "utility.paste.createError"), locale),
						],
						flags: MessageFlags.IsComponentsV2,
					});
					return;
				}

				await editReply(interaction, client, {
					components: [ActionRow([linkButton("paste.rs", url)])],
				});
			} catch {
				await editReply(interaction, client, {
					components: [
						errorContainer(t(locale, "utility.paste.createError"), locale),
					],
					flags: MessageFlags.IsComponentsV2,
				});
			}
			return;
		}

		if (subcommandName === "sourcebin") {
			const title = getStringOption(interaction, "title") ?? undefined;
			const language = getStringOption(interaction, "language") ?? "text";

			try {
				const bin = await createSourcebin(text, language, title, locale);
				await editReply(interaction, client, {
					components: [ActionRow([linkButton("sourceb.in", bin.url)])],
				});
			} catch (err) {
				const message =
					err instanceof Error
						? err.message.slice(0, 1000)
						: t(locale, "utility.paste.createError");
				await editReply(interaction, client, {
					components: [errorContainer(message, locale)],
					flags: MessageFlags.IsComponentsV2,
				});
			}
			return;
		}

		await editReply(interaction, client, {
			components: [
				errorContainer(t(locale, "utility.paste.unknownSubcommand"), locale),
			],
			flags: MessageFlags.IsComponentsV2,
		});
	},
};

export default command;
