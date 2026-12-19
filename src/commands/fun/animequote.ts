/**
 * Credits: The OpenUwU Project
 * Author:  @bre4d777 and collaborators
 * Project: Assistant Chawn
 * github.com/openUwU/assistant-chawn
 */

import { randomInt } from "node:crypto";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { slashCommand, stringOption } from "../../discord/builders.js";
import type { Command } from "../../discord/client.js";
import { MessageFlags } from "../../discord/types.js";
import { resolveLocale, t } from "../../lib/i18n.js";
import {
	editReply,
	getFocusedOption,
	getStringOption,
	respondAutocomplete,
} from "../../lib/interactions.js";
import { errorContainer } from "../../utils/components.js";

interface AnimeIndexEntry {
	title: string;
	lower: string;
	id: number;
}

interface QuoteEntry {
	id: string;
	character: string;
	quote: string;
}

interface AnimeQuotesFile {
	name: string;
	anilistId: number;
	quotes: QuoteEntry[];
}

const DATA_DIR = join(process.cwd(), "data", "animequotes");
const CACHE_PATH = join(DATA_DIR, "anilist_cache.json");
const CHAR_INDEX_PATH = join(DATA_DIR, "char_index.json");
const QUOTES_DIR = join(DATA_DIR, "quotes");

let cachedEntries: AnimeIndexEntry[] | null = null;
let cachedUniqueIds: number[] | null = null;
let cachedIdSet: Set<number> | null = null;
let cachedTitleMap: Map<string, number> | null = null;
let cachedCharEntries: Array<[string, number[]]> | null = null;

function ensureAnimeIndex(): {
	entries: AnimeIndexEntry[];
	uniqueIds: number[];
	idSet: Set<number>;
	titleMap: Map<string, number>;
} {
	if (cachedEntries && cachedUniqueIds && cachedIdSet && cachedTitleMap) {
		return {
			entries: cachedEntries,
			uniqueIds: cachedUniqueIds,
			idSet: cachedIdSet,
			titleMap: cachedTitleMap,
		};
	}

	const entries: AnimeIndexEntry[] = [];
	const idSet = new Set<number>();
	const titleMap = new Map<string, number>();

	if (existsSync(CACHE_PATH) && existsSync(QUOTES_DIR)) {
		try {
			const availableFiles = new Set(readdirSync(QUOTES_DIR));
			const raw = readFileSync(CACHE_PATH, "utf8");
			const parsed = JSON.parse(raw) as Record<string, number | null>;
			for (const [title, id] of Object.entries(parsed)) {
				if (!title || typeof id !== "number" || !Number.isFinite(id)) continue;
				if (!availableFiles.has(`${id}.json`)) continue;
				const lower = title.toLowerCase();
				entries.push({ title, lower, id });
				idSet.add(id);
				if (!titleMap.has(lower)) {
					titleMap.set(lower, id);
				}
			}
		} catch {
			// Leave empty if dataset is missing or malformed
		}
	}

	entries.sort((a, b) => a.title.localeCompare(b.title));
	cachedEntries = entries;
	cachedUniqueIds = Array.from(idSet);
	cachedIdSet = idSet;
	cachedTitleMap = titleMap;

	return {
		entries: cachedEntries,
		uniqueIds: cachedUniqueIds,
		idSet: cachedIdSet,
		titleMap: cachedTitleMap,
	};
}

async function readQuotesFile(id: number): Promise<AnimeQuotesFile | null> {
	const filePath = join(QUOTES_DIR, `${id}.json`);
	try {
		const raw = await readFile(filePath, "utf8");
		const parsed = JSON.parse(raw) as AnimeQuotesFile;
		if (!Array.isArray(parsed.quotes) || parsed.quotes.length === 0) {
			return null;
		}
		return parsed;
	} catch {
		return null;
	}
}

function getCharEntries(): Array<[string, number[]]> | null {
	if (cachedCharEntries) return cachedCharEntries;
	if (!existsSync(CHAR_INDEX_PATH)) return null;
	try {
		const raw = readFileSync(CHAR_INDEX_PATH, "utf8");
		const charMap = JSON.parse(raw) as Record<string, number[]>;
		cachedCharEntries = Object.entries(charMap).map(([name, ids]) => [
			name.toLowerCase(),
			ids,
		]);
		return cachedCharEntries;
	} catch {
		return null;
	}
}

async function findRandomQuoteByCharacter(
	charLower: string,
): Promise<{ anime: string; character: string; quote: string } | null> {
	const charEntries = getCharEntries();
	if (!charEntries) return null;

	const matchingIds = new Set<number>();
	for (const [charNameLower, ids] of charEntries) {
		if (!charNameLower.includes(charLower)) continue;
		for (const id of ids) {
			matchingIds.add(id);
		}
	}

	if (matchingIds.size === 0) return null;

	const idList = Array.from(matchingIds);
	const attempts = Math.min(idList.length, 5);
	for (let i = 0; i < attempts; i++) {
		const idx = randomInt(idList.length);
		const chosenId = idList[idx]!;
		idList[idx] = idList[idList.length - 1]!;
		idList.pop();

		const fileData = await readQuotesFile(chosenId);
		if (!fileData) continue;

		const matchingQuotes = fileData.quotes.filter((q) =>
			q.character.toLowerCase().includes(charLower),
		);
		if (matchingQuotes.length === 0) continue;

		const picked = matchingQuotes[randomInt(matchingQuotes.length)]!;
		return {
			anime: fileData.name,
			character: picked.character,
			quote: picked.quote,
		};
	}

	return null;
}

const command: Command = {
	data: slashCommand(
		["fun", "animequote"],
		"Get a random anime quote (optionally filtered by anime).",
		[
			stringOption("anime", "Anime title", false, {
				autocomplete: true,
				maxLength: 100,
			}),
			stringOption("character", "Character name filter", false, {
				maxLength: 100,
			}),
		],
	),

	autocomplete: async (interaction, client) => {
		const focused = getFocusedOption(interaction);
		if (!focused || focused.name !== "anime") {
			await respondAutocomplete(interaction, client, []);
			return;
		}

		const query = String(focused.value ?? "")
			.trim()
			.toLowerCase();
		const { entries } = ensureAnimeIndex();

		const starts: AnimeIndexEntry[] = [];
		const contains: AnimeIndexEntry[] = [];

		for (const entry of entries) {
			if (!query) {
				starts.push(entry);
			} else if (entry.lower.startsWith(query)) {
				starts.push(entry);
			} else if (entry.lower.includes(query)) {
				contains.push(entry);
			}
			if (starts.length >= 25) break;
		}

		const combined = [...starts, ...contains].slice(0, 25);
		await respondAutocomplete(
			interaction,
			client,
			combined.map((entry) => ({
				name: entry.title.slice(0, 100),
				value: String(entry.id),
			})),
		);
	},

	execute: async (interaction, client) => {
		const locale = resolveLocale(interaction);
		const animeInput = (getStringOption(interaction, "anime") ?? "").trim();
		const characterInput = (
			getStringOption(interaction, "character") ?? ""
		).trim();

		const { entries, uniqueIds, idSet, titleMap } = ensureAnimeIndex();
		if (uniqueIds.length === 0) {
			await editReply(interaction, client, {
				components: [
					errorContainer(t(locale, "fun.animequote.unavailable"), locale),
				],
				flags: MessageFlags.IsComponentsV2,
			});
			return;
		}

		let picked: { anime: string; character: string; quote: string };

		if (animeInput) {
			let targetId: number | null = null;
			if (/^\d+$/.test(animeInput)) {
				const numericId = Number(animeInput);
				if (
					Number.isSafeInteger(numericId) &&
					(idSet.has(numericId) ||
						existsSync(join(QUOTES_DIR, `${numericId}.json`)))
				) {
					targetId = numericId;
				}
			}
			if (targetId === null) {
				const lower = animeInput.toLowerCase();
				targetId =
					titleMap.get(lower) ??
					entries.find((entry) => entry.lower.includes(lower))?.id ??
					null;
			}
			if (targetId === null) {
				await editReply(interaction, client, {
					components: [
						errorContainer(
							t(locale, "fun.animequote.notFound", { anime: animeInput }),
							locale,
						),
					],
					flags: MessageFlags.IsComponentsV2,
				});
				return;
			}

			const fileData = await readQuotesFile(targetId);
			if (!fileData) {
				await editReply(interaction, client, {
					components: [
						errorContainer(t(locale, "fun.animequote.unavailable"), locale),
					],
					flags: MessageFlags.IsComponentsV2,
				});
				return;
			}

			let pool = fileData.quotes;
			if (characterInput) {
				const charLower = characterInput.toLowerCase();
				pool = pool.filter((q) =>
					q.character.toLowerCase().includes(charLower),
				);
				if (pool.length === 0) {
					await editReply(interaction, client, {
						components: [
							errorContainer(
								t(locale, "fun.animequote.characterNotFound", {
									character: characterInput,
									anime: fileData.name,
								}),
								locale,
							),
						],
						flags: MessageFlags.IsComponentsV2,
					});
					return;
				}
			}

			const item = pool[randomInt(pool.length)]!;
			picked = {
				anime: fileData.name,
				character: item.character,
				quote: item.quote,
			};
		} else if (characterInput) {
			const found = await findRandomQuoteByCharacter(
				characterInput.toLowerCase(),
			);
			if (!found) {
				await editReply(interaction, client, {
					components: [
						errorContainer(
							t(locale, "fun.animequote.characterNotFoundGlobal", {
								character: characterInput,
							}),
							locale,
						),
					],
					flags: MessageFlags.IsComponentsV2,
				});
				return;
			}
			picked = found;
		} else {
			const randomId = uniqueIds[randomInt(uniqueIds.length)]!;
			const fileData = await readQuotesFile(randomId);
			if (!fileData) {
				await editReply(interaction, client, {
					components: [
						errorContainer(t(locale, "fun.animequote.unavailable"), locale),
					],
					flags: MessageFlags.IsComponentsV2,
				});
				return;
			}
			const item = fileData.quotes[randomInt(fileData.quotes.length)]!;
			picked = {
				anime: fileData.name,
				character: item.character,
				quote: item.quote,
			};
		}

		const attribution = `-# — ${picked.character} (${picked.anime})`;
		const maxQuoteLen = Math.max(100, 1990 - attribution.length);
		const safeQuote =
			picked.quote.length > maxQuoteLen
				? `${picked.quote.slice(0, maxQuoteLen - 3)}...`
				: picked.quote;

		await editReply(interaction, client, {
			content: `"${safeQuote}"\n${attribution}`.slice(0, 2000),
		});
	},
};

export default command;
