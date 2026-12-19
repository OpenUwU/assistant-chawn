/**
 * Credits: The OpenUwU Project
 * Author:  @bre4d777 and collaborators
 * Project: Assistant Chawn
 * github.com/openUwU/assistant-chawn
 */

import { randomUUID } from "node:crypto";

const REQUEST_TIMEOUT = 8000;

const CLEAN_PATTERNS = [
	/\s*\([^)]*(?:official|lyrics?|video|audio|mv|visualizer|color\s*coded|hd|4k|prod\.)[^)]*\)/gi,
	/\s*\[[^\]]*(?:official|lyrics?|video|audio|mv|visualizer|color\s*coded|hd|4k|prod\.)[^\]]*\]/gi,
	/\s*-\s*Topic$/i,
	/VEVO$/i,
];

const SYNCED_TIMESTAMP_RE = /\[\d{1,2}:\d{2}\.\d{2,3}\]\s*/g;
const DURATION_RE = /^(\d{1,3}):([0-5]\d)$/;
const HTML_ENTITY_DEC_RE = /&#(\d+);/g;
const HTML_ENTITY_HEX_RE = /&#x([0-9a-fA-F]+);/g;
const HTML_ENTITY_NAMED_RE = /&(amp|lt|gt|quot|apos|nbsp);/g;
const GENIUS_UA =
	"Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36";
const GENIUS_STATE_RE =
	/window\.__PRELOADED_STATE__\s*=\s*JSON\.parse\('((?:[^'\\]|\\[\s\S])*)'\);/;
const GENIUS_UNESCAPE_RE = /\\(.)/g;
const BR_TAG_RE = /<br\s*\/?>/gi;
const HTML_TAG_RE = /<[^>]*>/g;
const NAMED_HTML_ENTITIES: Record<string, string> = {
	"&amp;": "&",
	"&lt;": "<",
	"&gt;": ">",
	"&quot;": '"',
	"&apos;": "'",
	"&nbsp;": " ",
};
const LYRICS_SOURCE_ORDER: readonly LyricsSource[] = [
	"lrclib",
	"musixmatch",
	"deezer",
	"genius",
];

export type LyricsSource = "lrclib" | "musixmatch" | "deezer" | "genius";

export interface LyricsResult {
	synced: string | null;
	plain: string | null;
	source: LyricsSource;
}

export interface LrclibCandidate {
	id: number;
	trackName: string;
	artistName: string;
	albumName: string | null;
	duration: number | null; // seconds
	instrumental: boolean;
	plainLyrics: string | null;
	syncedLyrics: string | null;
}

export interface ScoredCandidate extends LrclibCandidate {
	score: number; // 0-100,
}

interface MxmSubtitleLine {
	time?: { total?: number };
	text?: string;
}

interface DeezerWordLineWord {
	word: string;
}

interface DeezerWordLine {
	start: number;
	end: number;
	words: DeezerWordLineWord[];
}

interface DeezerSyncLine {
	milliseconds: number;
	duration: number;
	line: string;
}

interface DeezerLyrics {
	synchronizedWordByWordLines?: DeezerWordLine[];
	synchronizedLines?: DeezerSyncLine[];
	text?: string;
}

interface GeniusSection {
	type: string;
	hits?: Array<{ result?: { path?: string } }>;
}

export function syncedToPlain(synced: string | null): string | null {
	if (!synced) return null;
	const plain = synced
		.split("\n")
		.map((l) => l.replace(SYNCED_TIMESTAMP_RE, "").trim())
		.filter(Boolean)
		.join("\n");
	return plain || null;
}

function cleanText(text: string): string {
	return CLEAN_PATTERNS.reduce((s, p) => s.replace(p, ""), text).trim();
}

function lrcTime(ms: number): string {
	const safeMs = Math.max(0, Math.round(Number.isFinite(ms) ? ms : 0));
	const minutes = Math.floor(safeMs / 60000);
	const seconds = Math.floor((safeMs % 60000) / 1000);
	const currentSeconds = Math.floor((safeMs % 1000) / 10);
	return `[${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}.${String(currentSeconds).padStart(2, "0")}]`;
}

function decodeHtmlEntities(text: string): string {
	return text
		.replace(HTML_ENTITY_DEC_RE, (_, dec) => {
			const code = Number.parseInt(dec, 10);
			return code >= 0 && code <= 0x10ffff ? String.fromCodePoint(code) : _;
		})
		.replace(HTML_ENTITY_HEX_RE, (_, hex) => {
			const code = Number.parseInt(hex, 16);
			return code >= 0 && code <= 0x10ffff ? String.fromCodePoint(code) : _;
		})
		.replace(HTML_ENTITY_NAMED_RE, (m) => NAMED_HTML_ENTITIES[m] ?? m);
}

async function fetchJsonSafe<T>(
	url: string,
	opts: RequestInit = {},
): Promise<T | null> {
	try {
		const res = await fetch(url, {
			signal: AbortSignal.timeout(REQUEST_TIMEOUT),
			...opts,
		});
		if (!res.ok) {
			await res.body?.cancel().catch(() => {});
			return null;
		}
		return (await res.json().catch(() => null)) as T | null;
	} catch {
		return null;
	}
}

export function parseDurationToSeconds(input: string): number | null {
	const match = DURATION_RE.exec(input.trim());
	if (!match) return null;
	const minutes = parseInt(match[1], 10);
	const seconds = parseInt(match[2], 10);
	return minutes * 60 + seconds;
}

export function formatSeconds(totalSeconds: number): string {
	const safe = Math.max(
		0,
		Math.floor(Number.isFinite(totalSeconds) ? totalSeconds : 0),
	);
	const minutes = Math.floor(safe / 60);
	const seconds = Math.floor(safe % 60);
	return `${minutes}:${String(seconds).padStart(2, "0")}`;
}

export class LyricsFetcher {
	private guid: string;
	private mxmToken: string | null = null;
	private mxmTokenExp = 0;
	private deezerJwt: string | null = null;
	private deezerJwtExp = 0;

	constructor() {
		this.guid = randomUUID();
	}

	async searchLrclib(
		song: string,
		artist?: string,
	): Promise<LrclibCandidate[]> {
		const params = new URLSearchParams({ track_name: cleanText(song) });
		if (artist) params.set("artist_name", cleanText(artist));

		const data = await fetchJsonSafe<LrclibCandidate[]>(
			`https://lrclib.net/api/search?${params}`,
		);
		return Array.isArray(data) ? data : [];
	}

	/** Score candidates against a target duration (seconds). 100 = exact match. */
	scoreCandidates(
		candidates: LrclibCandidate[],
		targetSeconds: number | null,
	): ScoredCandidate[] {
		return candidates
			.map((c) => {
				let score = 100;
				if (targetSeconds !== null && c.duration !== null) {
					const diff = Math.abs(c.duration - targetSeconds);
					score = Math.max(0, 100 - diff * 8);
				} else if (targetSeconds !== null && c.duration === null) {
					score = 40;
				}
				return { ...c, score };
			})
			.sort((a, b) => b.score - a.score);
	}

	async getLrclib(artist: string, song: string): Promise<LyricsResult | null> {
		const params = new URLSearchParams({ track_name: cleanText(song) });
		if (artist) params.set("artist_name", cleanText(artist));
		const data = await fetchJsonSafe<{
			syncedLyrics?: string;
			plainLyrics?: string;
		}>(`https://lrclib.net/api/get?${params}`);
		if (!data?.syncedLyrics && !data?.plainLyrics) return null;
		return {
			synced: data.syncedLyrics || null,
			plain:
				data.plainLyrics ||
				(data.syncedLyrics ? syncedToPlain(data.syncedLyrics) : null),
			source: "lrclib",
		};
	}

	private async getMxmToken(): Promise<string | null> {
		if (this.mxmToken && Date.now() < this.mxmTokenExp) return this.mxmToken;
		const data = await fetchJsonSafe<{
			message?: { body?: { user_token?: string } };
		}>(
			"https://apic-desktop.musixmatch.com/ws/1.1/token.get?app_id=web-desktop-app-v1.0",
			{ headers: { "user-agent": "Mozilla/5.0", accept: "*/*" } },
		);
		const token = data?.message?.body?.user_token;
		if (!token) return null;
		this.mxmToken = token;
		this.mxmTokenExp = Date.now() + 55_000;
		return token;
	}

	private async mxmReq(
		endpoint: string,
		params: Record<string, string>,
	): Promise<Record<string, unknown> | null> {
		const token = await this.getMxmToken();
		if (!token) return null;
		const qs = new URLSearchParams({
			...params,
			app_id: "web-desktop-app-v1.0",
			usertoken: token,
			guid: this.guid,
		});
		const data = await fetchJsonSafe<{
			message?: { body?: Record<string, unknown> };
		}>(`${endpoint}?${qs}`, {
			headers: { accept: "application/json", "user-agent": "Mozilla/5.0" },
		});
		return data?.message?.body ?? null;
	}

	async getMusixmatch(
		artist: string,
		song: string,
	): Promise<LyricsResult | null> {
		const searchParams: Record<string, string> = {
			q_track: song,
			page_size: "3",
			page: "1",
			s_track_rating: "desc",
		};
		if (artist) searchParams.q_artist = artist;
		const searchBody = await this.mxmReq(
			"https://apic-desktop.musixmatch.com/ws/1.1/track.search",
			searchParams,
		);
		const trackList = searchBody?.track_list as
			Array<{ track?: { track_id?: string | number } }> | undefined;
		const track = trackList?.[0]?.track;
		if (!track?.track_id) return null;

		const id = String(track.track_id);
		const [subBody, lyrBody] = await Promise.all([
			this.mxmReq(
				"https://apic-desktop.musixmatch.com/ws/1.1/track.subtitle.get",
				{
					track_id: id,
					subtitle_format: "mxm",
				},
			),
			this.mxmReq(
				"https://apic-desktop.musixmatch.com/ws/1.1/track.lyrics.get",
				{ track_id: id },
			),
		]);

		const subtitle = subBody?.subtitle as
			{ subtitle_body?: string } | undefined;
		const rawSub = subtitle?.subtitle_body;
		if (rawSub) {
			try {
				const parsed = JSON.parse(rawSub) as MxmSubtitleLine[];
				if (Array.isArray(parsed) && parsed.length) {
					const synced = parsed
						.map(
							(item) =>
								`${lrcTime(Math.max(0, Math.round((item?.time?.total || 0) * 1000)))} ${item?.text || ""}`,
						)
						.join("\n");
					return {
						synced,
						plain: syncedToPlain(synced),
						source: "musixmatch",
					};
				}
			} catch {
				/* ignore */
			}
		}

		const lyrics = lyrBody?.lyrics as { lyrics_body?: string } | undefined;
		const plain = lyrics?.lyrics_body;
		if (plain) return { synced: null, plain, source: "musixmatch" };
		return null;
	}

	private async getDeezerJwt(): Promise<string | null> {
		if (this.deezerJwt && Date.now() < this.deezerJwtExp) return this.deezerJwt;
		const data = await fetchJsonSafe<{ jwt?: string }>(
			"https://auth.deezer.com/login/anonymous?jo=p&rto=c",
		);
		if (!data?.jwt) return null;
		this.deezerJwt = data.jwt;
		this.deezerJwtExp = Date.now() + 300_000;
		return this.deezerJwt;
	}

	async getDeezer(artist: string, song: string): Promise<LyricsResult | null> {
		const jwt = await this.getDeezerJwt();
		if (!jwt) return null;

		const query = artist ? `${artist} ${song}` : song;
		const searchData = await fetchJsonSafe<{ data?: Array<{ id: number }> }>(
			`https://api.deezer.com/search?${new URLSearchParams({ q: query })}`,
		);
		const trackId = searchData?.data?.[0]?.id;
		if (!trackId) return null;

		const data = await fetchJsonSafe<{
			data?: { track?: { lyrics?: DeezerLyrics } };
		}>("https://pipe.deezer.com/api", {
			method: "POST",
			headers: {
				Authorization: `Bearer ${jwt}`,
				"Content-Type": "application/json",
			},
			body: JSON.stringify({
				operationName: "GetLyrics",
				variables: { trackId: String(trackId) },
				query: `query GetLyrics($trackId: String!) {
            track(trackId: $trackId) {
              lyrics {
                synchronizedWordByWordLines { start end words { word } }
                synchronizedLines { milliseconds duration line }
                text
              }
            }
          }`,
			}),
		});

		const lyrics = data?.data?.track?.lyrics;
		if (!lyrics) return null;

		if (lyrics.synchronizedWordByWordLines?.length) {
			const synced = lyrics.synchronizedWordByWordLines
				.map(
					(l) =>
						`${lrcTime(l.start)} ${l.words?.map((w) => w.word).join(" ") ?? ""}`,
				)
				.join("\n");
			return { synced, plain: syncedToPlain(synced), source: "deezer" };
		}
		if (lyrics.synchronizedLines?.length) {
			const synced = lyrics.synchronizedLines
				.map((l) => `${lrcTime(l.milliseconds)} ${l.line}`)
				.join("\n");
			return { synced, plain: syncedToPlain(synced), source: "deezer" };
		}
		if (lyrics.text)
			return { synced: null, plain: lyrics.text, source: "deezer" };
		return null;
	}

	async getGenius(artist: string, song: string): Promise<LyricsResult | null> {
		const query = artist ? `${song} ${artist}` : song;
		const searchData = await fetchJsonSafe<{
			response?: { sections?: GeniusSection[] };
		}>(`https://genius.com/api/search/multi?q=${encodeURIComponent(query)}`, {
			headers: { "user-agent": GENIUS_UA },
		});
		const songResult = searchData?.response?.sections?.find(
			(s) => s.type === "song",
		)?.hits?.[0]?.result;
		if (
			!songResult?.path ||
			!songResult.path.startsWith("/") ||
			songResult.path.startsWith("//")
		) {
			return null;
		}

		try {
			const pageRes = await fetch(`https://genius.com${songResult.path}`, {
				headers: { "user-agent": GENIUS_UA },
				signal: AbortSignal.timeout(REQUEST_TIMEOUT),
			});
			if (!pageRes.ok) {
				await pageRes.body?.cancel().catch(() => {});
				return null;
			}

			const html = await pageRes.text();
			const match = html.match(GENIUS_STATE_RE);
			if (!match?.[1]) return null;

			const state = JSON.parse(match[1].replace(GENIUS_UNESCAPE_RE, "$1")) as {
				songPage?: { lyricsData?: { body?: { html?: string } } };
			};
			const lyricsHtml = state.songPage?.lyricsData?.body?.html;
			if (!lyricsHtml) return null;

			const plain = decodeHtmlEntities(
				lyricsHtml.replace(BR_TAG_RE, "\n").replace(HTML_TAG_RE, ""),
			)
				.split("\n")
				.map((l: string) => l.trim())
				.filter(Boolean)
				.join("\n");
			return plain ? { synced: null, plain, source: "genius" } : null;
		} catch {
			return null;
		}
	}

	/** Fetch lyrics from a single named source. Used for the "try other source" loop. */
	async getFromSource(
		source: LyricsSource,
		artist: string,
		song: string,
	): Promise<LyricsResult | null> {
		const cleanArtist = cleanText(artist);
		const cleanSong = cleanText(song);
		switch (source) {
			case "lrclib":
				return await this.getLrclib(cleanArtist, cleanSong);
			case "musixmatch":
				return await this.getMusixmatch(cleanArtist, cleanSong);
			case "deezer":
				return await this.getDeezer(cleanArtist, cleanSong);
			case "genius":
				return await this.getGenius(cleanArtist, cleanSong);
		}
	}

	async getLyricsSkipping(
		artist: string,
		song: string,
		tried: LyricsSource[],
	): Promise<LyricsResult | null> {
		const remaining = LYRICS_SOURCE_ORDER.filter((s) => !tried.includes(s));

		let plainFallback: LyricsResult | null = null;
		for (const source of remaining) {
			const result = await this.getFromSource(source, artist, song).catch(
				() => null,
			);
			if (result?.synced) return result;
			if (result?.plain && !plainFallback) plainFallback = result;
		}
		return plainFallback;
	}
}
