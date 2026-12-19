/**
 * Credits: The OpenUwU Project
 * Author:  @bre4d777 and collaborators
 * Project: Assistant Chawn
 * github.com/openUwU/assistant-chawn
 */

import { randomBytes } from "node:crypto";
import type { SupportedLocale } from "../../db/users.js";
import { slashCommand, stringOption } from "../../discord/builders.js";
import { type APIMessageComponent, MessageFlags } from "../../discord/types.js";
import { MemoryCache } from "../../lib/cache.js";
import { resolveLocale, t } from "../../lib/i18n.js";
import {
	buildCustomId,
	editReply,
	getInteractionUser,
	getStringOption,
} from "../../lib/interactions.js";
import type { Command } from "../../types/index.js";
import {
	ActionRow,
	baseContainer,
	errorContainer,
	linkButton,
	Separator,
	secondaryButton,
	TextDisplay,
} from "../../utils/components.js";
import { fetchJson } from "../../utils/http.js";

export interface UrbanDictionaryEntry {
	word: string;
	definition: string;
	example: string;
	author: string;
	permalink: string;
	written_on: string;
}

interface UrbanDictionaryResponse {
	list: UrbanDictionaryEntry[];
}

export const UD_CACHE_TTL_MS = 5 * 60 * 1000;

export const udCache = new MemoryCache<UrbanDictionaryEntry[]>(60_000);

function cleanUdText(text: string): string {
	return text
		.replace(/\[([^\]]+)\]/g, "$1")
		.replace(/\r\n/g, "\n")
		.trim();
}

function truncate(text: string, max: number): string {
	if (text.length <= max) return text;
	return max <= 3 ? text.slice(0, max) : `${text.slice(0, max - 3)}...`;
}

function isHttpUrl(url: string | undefined): url is string {
	if (!url || /\s/.test(url)) return false;
	try {
		const parsed = new URL(url);
		return parsed.protocol === "http:" || parsed.protocol === "https:";
	} catch {
		return false;
	}
}

export function buildUdContainer(
	entries: UrbanDictionaryEntry[],
	index: number,
	userId: string,
	sessionId: string,
	locale: SupportedLocale = "en",
): APIMessageComponent {
	const total = entries.length;
	const safeIndex = Math.max(0, Math.min(total - 1, index));
	const entry = entries[safeIndex];
	const definition = truncate(cleanUdText(entry.definition ?? ""), 1800);
	const example = truncate(cleanUdText(entry.example ?? ""), 1000);
	const writtenMs = new Date(entry.written_on ?? "").getTime();
	const writtenTs = Number.isFinite(writtenMs)
		? Math.floor(writtenMs / 1000)
		: null;
	const author = truncate(
		entry.author ?? t(locale, "utility.dictionary.unknownAuthor"),
		50,
	);
	const authorLine =
		writtenTs !== null ? `>>> ${author} <t:${writtenTs}:F>` : `>>> ${author}`;
	const word = entry.word ?? "";
	const fallbackUrl = `https://www.urbandictionary.com/define.php?term=${encodeURIComponent(word.slice(0, 100))}`;
	const permalink =
		isHttpUrl(entry.permalink) && entry.permalink.length <= 512
			? entry.permalink
			: fallbackUrl.length <= 512
				? fallbackUrl
				: "https://www.urbandictionary.com";

	const prev = secondaryButton(
		t(locale, "utility.dictionary.prev"),
		buildCustomId("ud_prev", userId, `${sessionId}:${safeIndex}`),
		safeIndex === 0,
	);
	const page = secondaryButton(
		`${safeIndex + 1}/${total}`,
		buildCustomId("ud_page", userId, `${sessionId}:${safeIndex}`),
		true,
	);
	const next = secondaryButton(
		t(locale, "utility.dictionary.next"),
		buildCustomId("ud_next", userId, `${sessionId}:${safeIndex}`),
		safeIndex === total - 1,
	);
	const link = linkButton(t(locale, "utility.dictionary.link"), permalink);

	return baseContainer([
		TextDisplay(`**${truncate(word, 256)}**`),
		Separator(),
		TextDisplay(
			`>>> ${definition || t(locale, "utility.dictionary.noDefinition")}`,
		),
		TextDisplay(authorLine),
		TextDisplay(t(locale, "utility.dictionary.exampleLabel")),
		TextDisplay(`>>> ${example || t(locale, "utility.dictionary.noExample")}`),
		TextDisplay(
			t(locale, "utility.dictionary.footer", {
				current: safeIndex + 1,
				total,
			}),
		),
		ActionRow([prev, page, next, link]),
	]);
}

const command: Command = {
	data: slashCommand(
		["utility", "dictionary"],
		"Look up a word on Urban Dictionary.",
		[stringOption("word", "The word or phrase to define", true)],
	),
	cooldown: 8_000,
	execute: async (interaction, client) => {
		const locale = resolveLocale(interaction);
		const term = (getStringOption(interaction, "word") ?? "").trim();
		const userId = getInteractionUser(interaction).id;

		if (!term) {
			await editReply(interaction, client, {
				components: [
					errorContainer(t(locale, "utility.dictionary.emptyTerm"), locale),
				],
				flags: MessageFlags.IsComponentsV2,
			});
			return;
		}

		try {
			const data = await fetchJson<UrbanDictionaryResponse>(
				`https://api.urbandictionary.com/v0/define?term=${encodeURIComponent(term)}`,
			);

			if (!Array.isArray(data?.list) || data.list.length === 0) {
				await editReply(interaction, client, {
					components: [
						errorContainer(
							t(locale, "utility.dictionary.noResults", {
								term: truncate(term, 100),
							}),
							locale,
						),
					],
					flags: MessageFlags.IsComponentsV2,
				});
				return;
			}

			const entries = data.list;
			const sessionId = randomBytes(6).toString("hex");
			if (entries.length > 1) {
				udCache.set(sessionId, entries, UD_CACHE_TTL_MS);
			}

			await editReply(interaction, client, {
				components: [buildUdContainer(entries, 0, userId, sessionId, locale)],
				flags: MessageFlags.IsComponentsV2,
			});
		} catch {
			await editReply(interaction, client, {
				components: [
					errorContainer(t(locale, "utility.dictionary.fetchError"), locale),
				],
				flags: MessageFlags.IsComponentsV2,
			});
		}
	},
};

export default command;
