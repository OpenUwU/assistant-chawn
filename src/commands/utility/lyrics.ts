/**
 * Credits: The OpenUwU Project
 * Author:  @bre4d777 and collaborators
 * Project: Assistant Chawn
 * github.com/openUwU/assistant-chawn
 */

import { randomBytes } from "node:crypto";
import type { SupportedLocale } from "../../db/users.js";
import { slashCommand, stringOption } from "../../discord/builders.js";
import type { BotClient } from "../../discord/client.js";
import {
	type APIInteraction,
	type APIMessageComponent,
	MessageFlags,
} from "../../discord/types.js";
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
	MenuActionItem,
	OverflowMenu,
	primaryButton,
	Separator,
	secondaryButton,
	TextDisplay,
} from "../../utils/components.js";
import {
	formatSeconds,
	LyricsFetcher,
	type LyricsSource,
	parseDurationToSeconds,
	type ScoredCandidate,
	syncedToPlain,
} from "../../utils/lyrics.js";

export const LYRICS_CACHE_TTL_MS = 5 * 60 * 1000;
const LINES_PER_PAGE = 12;
const MAX_PAGE_CHARS = 1800;
const SATISFACTORY_SCORE = 75;
const SOURCE_ORDER: LyricsSource[] = [
	"lrclib",
	"musixmatch",
	"deezer",
	"genius",
];

export interface LyricsMeta {
	title: string;
	artist: string;
	source: string;
	synced: boolean;
}

export interface LyricsSession {
	song: string;
	artist: string;
	targetSeconds: number | null;
	scored?: ScoredCandidate[];
	pages?: string[];
	meta?: LyricsMeta;
	triedForMoreSources?: LyricsSource[];
}

export const lyricsCache = new MemoryCache<LyricsSession>(60_000);

export function paginateLyrics(
	text: string,
	locale: SupportedLocale = "en",
): string[] {
	const rawLines = text
		.split("\n")
		.filter((l, i, arr) => l.trim() !== "" || (i > 0 && i < arr.length - 1));
	const lines: string[] = [];
	for (const line of rawLines) {
		if (line.length <= MAX_PAGE_CHARS) {
			lines.push(line);
		} else {
			for (let i = 0; i < line.length; i += MAX_PAGE_CHARS) {
				lines.push(line.slice(i, i + MAX_PAGE_CHARS));
			}
		}
	}

	const pages: string[] = [];
	let current: string[] = [];
	let currentLen = 0;

	for (const line of lines) {
		const addedLen = (current.length > 0 ? 1 : 0) + line.length;
		if (
			current.length > 0 &&
			(current.length >= LINES_PER_PAGE ||
				currentLen + addedLen > MAX_PAGE_CHARS)
		) {
			pages.push(current.join("\n"));
			current = [line];
			currentLen = line.length;
		} else {
			current.push(line);
			currentLen += addedLen;
		}
	}

	if (current.length > 0) {
		pages.push(current.join("\n"));
	}
	return pages.length ? pages : [t(locale, "utility.lyrics.noText")];
}

function truncateLabel(text: string, max = 75): string {
	return text.length > max ? `${text.slice(0, max - 1)}…` : text;
}

export function buildLyricsViewContainer(
	pages: string[],
	index: number,
	meta: LyricsMeta,
	userId: string,
	sessionId: string,
	hasMoreSources: boolean,
	locale: SupportedLocale = "en",
): APIMessageComponent {
	const total = pages.length;
	const safeIndex = Math.max(0, Math.min(total - 1, index));
	const header = `**${truncateLabel(meta.title, 150)} — ${truncateLabel(meta.artist, 150)}**`;
	const components: APIMessageComponent[] = [
		TextDisplay(header),
		Separator(),
		TextDisplay(`>>> ${pages[safeIndex]}`),
		TextDisplay(t(locale, "utility.lyrics.source", { source: meta.source })),
	];

	if (total > 1) {
		const prev = secondaryButton(
			t(locale, "utility.lyrics.prev"),
			buildCustomId("lyrics_prev", userId, `${sessionId}:${safeIndex}`),
			safeIndex === 0,
		);
		const page = secondaryButton(
			`${safeIndex + 1}/${total}`,
			buildCustomId("lyrics_page", userId, `${sessionId}:${safeIndex}`),
			true,
		);
		const next = secondaryButton(
			t(locale, "utility.lyrics.next"),
			buildCustomId("lyrics_next", userId, `${sessionId}:${safeIndex}`),
			safeIndex === total - 1,
		);
		const rowItems = [prev, page, next];
		if (hasMoreSources) {
			rowItems.push(
				OverflowMenu([
					{
						components: [
							MenuActionItem(t(locale, "utility.lyrics.tryNextSource"), {
								customId: buildCustomId("lyrics_next_src", userId, sessionId),
							}),
						],
					},
				]),
			);
		}
		components.push(ActionRow(rowItems));
	} else if (hasMoreSources) {
		components.push(
			ActionRow([
				secondaryButton(
					t(locale, "utility.lyrics.tryNextSource"),
					buildCustomId("lyrics_next_src", userId, sessionId),
				),
			]),
		);
	}

	return baseContainer(components);
}

export function buildLyricsPickerContainer(
	song: string,
	scored: ScoredCandidate[],
	targetSeconds: number | null,
	userId: string,
	sessionId: string,
	locale: SupportedLocale = "en",
): APIMessageComponent {
	const safeSong = truncateLabel(song, 150);
	const intro =
		targetSeconds !== null
			? t(locale, "utility.lyrics.pickerIntroWithDuration", {
					song: safeSong,
					duration: formatSeconds(targetSeconds),
				})
			: t(locale, "utility.lyrics.pickerIntro", { song: safeSong });

	const pickRows = scored.slice(0, 4).map((c, i) => {
		const dur = c.duration !== null ? formatSeconds(c.duration) : "?:??";
		const scoreText = targetSeconds !== null ? ` ${Math.round(c.score)}%` : "";
		const label = `${i + 1}. ${c.trackName} — ${c.artistName} [${dur}]${scoreText}`;

		return ActionRow([
			primaryButton(
				truncateLabel(label),
				buildCustomId("lyrics_pick", userId, `${sessionId}:${i}`),
			),
		]);
	});

	const otherRow = ActionRow([
		secondaryButton(
			t(locale, "utility.lyrics.searchOtherSources"),
			buildCustomId("lyrics_other", userId, sessionId),
		),
	]);

	return baseContainer([
		TextDisplay(intro),
		Separator(),
		...pickRows,
		otherRow,
	]);
}

export async function runOtherSourcesFlow(
	interaction: APIInteraction,
	client: BotClient,
	session: LyricsSession,
	sessionId: string,
	userId: string,
	tried: LyricsSource[],
): Promise<void> {
	const locale = resolveLocale(interaction);
	const fetcher = new LyricsFetcher();
	const result = await fetcher.getLyricsSkipping(
		session.artist,
		session.song,
		tried,
	);

	if (!result?.plain && !result?.synced) {
		const remaining = SOURCE_ORDER.filter((s) => !tried.includes(s));
		await editReply(interaction, client, {
			components: [
				errorContainer(
					remaining.length
						? t(locale, "utility.lyrics.noLyricsRemaining", {
								sources: remaining.join(", "),
							})
						: t(locale, "utility.lyrics.noLyricsAny"),
					locale,
				),
			],
			flags: MessageFlags.IsComponentsV2,
		});
		return;
	}

	const plain = result.synced ? syncedToPlain(result.synced) : result.plain;
	const nextTried = [...tried, result.source];
	const sourcesLeft = SOURCE_ORDER.filter((s) => !nextTried.includes(s));
	const pages = paginateLyrics(
		plain ?? t(locale, "utility.lyrics.noText"),
		locale,
	);
	const meta: LyricsMeta = {
		title: session.song,
		artist: session.artist || t(locale, "utility.lyrics.unknownArtist"),
		source: result.source,
		synced: Boolean(result.synced),
	};
	const triedForMoreSources = sourcesLeft.length ? nextTried : undefined;

	if (pages.length > 1 || triedForMoreSources) {
		lyricsCache.set(
			sessionId,
			{
				...session,
				pages,
				meta,
				triedForMoreSources,
			},
			LYRICS_CACHE_TTL_MS,
		);
	}

	await editReply(interaction, client, {
		components: [
			buildLyricsViewContainer(
				pages,
				0,
				meta,
				userId,
				sessionId,
				Boolean(triedForMoreSources),
				locale,
			),
		],
		flags: MessageFlags.IsComponentsV2,
	});
}

const command: Command = {
	data: slashCommand(["utility", "lyrics"], "Fetch lyrics for a song.", [
		stringOption("song", "Song name", true),
		stringOption("artist", "Artist name", false),
		stringOption(
			"duration",
			"Track duration as mm:ss, used to auto-match the right version",
			false,
		),
	]),
	cooldown: 10_000,
	execute: async (interaction, client) => {
		const locale = resolveLocale(interaction);
		const song = (getStringOption(interaction, "song") ?? "").trim();
		const artist = (getStringOption(interaction, "artist") ?? "").trim();
		const durationRaw = getStringOption(interaction, "duration");
		const userId = getInteractionUser(interaction).id;

		if (!song) {
			await editReply(interaction, client, {
				components: [
					errorContainer(t(locale, "utility.lyrics.emptySong"), locale),
				],
				flags: MessageFlags.IsComponentsV2,
			});
			return;
		}

		let targetSeconds: number | null = null;
		if (durationRaw) {
			targetSeconds = parseDurationToSeconds(durationRaw);
			if (targetSeconds === null) {
				await editReply(interaction, client, {
					components: [
						errorContainer(t(locale, "utility.lyrics.invalidDuration"), locale),
					],
					flags: MessageFlags.IsComponentsV2,
				});
				return;
			}
		}

		const fetcher = new LyricsFetcher();
		const sessionId = randomBytes(6).toString("hex");
		const baseSession: LyricsSession = { song, artist, targetSeconds };

		try {
			const candidates = await fetcher.searchLrclib(song, artist || undefined);

			if (!candidates.length) {
				await runOtherSourcesFlow(
					interaction,
					client,
					baseSession,
					sessionId,
					userId,
					["lrclib"],
				);
				return;
			}

			const scored = fetcher.scoreCandidates(candidates, targetSeconds);
			const best = scored[0];

			const autoAccept =
				targetSeconds !== null
					? best.score >= SATISFACTORY_SCORE
					: candidates.length === 1;

			if (autoAccept) {
				const plain = best.syncedLyrics
					? syncedToPlain(best.syncedLyrics)
					: best.plainLyrics;
				if (!plain) {
					await runOtherSourcesFlow(
						interaction,
						client,
						baseSession,
						sessionId,
						userId,
						["lrclib"],
					);
					return;
				}

				const pages = paginateLyrics(plain, locale);
				const meta: LyricsMeta = {
					title: best.trackName,
					artist: best.artistName,
					source: "lrclib",
					synced: Boolean(best.syncedLyrics),
				};

				if (pages.length > 1) {
					lyricsCache.set(
						sessionId,
						{ ...baseSession, pages, meta },
						LYRICS_CACHE_TTL_MS,
					);
				}

				await editReply(interaction, client, {
					components: [
						buildLyricsViewContainer(
							pages,
							0,
							meta,
							userId,
							sessionId,
							false,
							locale,
						),
					],
					flags: MessageFlags.IsComponentsV2,
				});
				return;
			}

			lyricsCache.set(
				sessionId,
				{ ...baseSession, scored },
				LYRICS_CACHE_TTL_MS,
			);

			await editReply(interaction, client, {
				components: [
					buildLyricsPickerContainer(
						song,
						scored,
						targetSeconds,
						userId,
						sessionId,
						locale,
					),
				],
				flags: MessageFlags.IsComponentsV2,
			});
		} catch {
			await editReply(interaction, client, {
				components: [
					errorContainer(t(locale, "utility.lyrics.fetchError"), locale),
				],
				flags: MessageFlags.IsComponentsV2,
			});
		}
	},
};

export default command;
