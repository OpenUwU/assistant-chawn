/**
 * Credits: The OpenUwU Project
 * Author:  @bre4d777 and collaborators
 * Project: Assistant Chawn
 * github.com/openUwU/assistant-chawn
 */

import { MemoryCache } from "../lib/cache.js";
import { fetchJson } from "./http.js";

export interface SteamRegionInfo {
	code: string;
	name: string;
	currency: string;
}

export const STEAM_REGIONS: readonly SteamRegionInfo[] = [
	{ code: "us", name: "United States", currency: "USD" },
	{ code: "in", name: "India", currency: "INR" },
	{ code: "gb", name: "United Kingdom", currency: "GBP" },
	{ code: "de", name: "Europe (EU)", currency: "EUR" },
	{ code: "br", name: "Brazil", currency: "BRL" },
	{ code: "jp", name: "Japan", currency: "JPY" },
	{ code: "ua", name: "Ukraine", currency: "UAH" },
	{ code: "id", name: "Indonesia", currency: "IDR" },
	{ code: "ca", name: "Canada", currency: "CAD" },
	{ code: "au", name: "Australia", currency: "AUD" },
	{ code: "kr", name: "South Korea", currency: "KRW" },
	{ code: "ph", name: "Philippines", currency: "PHP" },
	{ code: "vn", name: "Vietnam", currency: "VND" },
	{ code: "kz", name: "Kazakhstan", currency: "KZT" },
];

export const STEAM_REGION_MAP = new Map<string, SteamRegionInfo>(
	STEAM_REGIONS.map((r) => [r.code, r]),
);

export const PRICE_COMPARE_REGIONS = [
	"us",
	"in",
	"gb",
	"de",
	"br",
	"jp",
	"ua",
	"id",
] as const;

const STORE_WINDOW_MS = 5 * 60 * 1000;
const STORE_WINDOW_MAX = 150;
const storeRequestTimestamps: number[] = [];

export class SteamRateLimitError extends Error {
	readonly resetAtSec: number;
	constructor(resetAtSec: number) {
		super("Steam Store rate limit budget reached");
		this.resetAtSec = resetAtSec;
	}
}

function consumeStoreBudget(count = 1): void {
	const now = Date.now();
	const cutoff = now - STORE_WINDOW_MS;
	while (
		storeRequestTimestamps.length > 0 &&
		storeRequestTimestamps[0] < cutoff
	) {
		storeRequestTimestamps.shift();
	}

	if (storeRequestTimestamps.length + count > STORE_WINDOW_MAX) {
		const oldest = storeRequestTimestamps[0] ?? now;
		const resetAtSec = Math.ceil((oldest + STORE_WINDOW_MS) / 1000);
		throw new SteamRateLimitError(resetAtSec);
	}

	for (let i = 0; i < count; i++) {
		storeRequestTimestamps.push(now);
	}
}

export function getSteamRateLimitUsage(): { used: number; max: number } {
	const cutoff = Date.now() - STORE_WINDOW_MS;
	while (
		storeRequestTimestamps.length > 0 &&
		storeRequestTimestamps[0] < cutoff
	) {
		storeRequestTimestamps.shift();
	}
	return { used: storeRequestTimestamps.length, max: STORE_WINDOW_MAX };
}

export interface SteamSearchItem {
	id: number;
	name: string;
	tiny_image?: string;
	price?: {
		currency?: string;
		initial?: number;
		final?: number;
	};
}

export interface SteamPriceOverview {
	currency: string;
	initial: number;
	final: number;
	discount_percent: number;
	initial_formatted?: string;
	final_formatted?: string;
}

export interface SteamAppDetails {
	name: string;
	steam_appid: number;
	is_free?: boolean;
	short_description?: string;
	header_image?: string;
	website?: string | null;
	developers?: string[];
	publishers?: string[];
	platforms?: { windows?: boolean; mac?: boolean; linux?: boolean };
	metacritic?: { score?: number; url?: string };
	genres?: { id: string; description: string }[];
	release_date?: { coming_soon?: boolean; date?: string };
	price_overview?: SteamPriceOverview;
}

export interface SteamChartsData {
	mostPlayed: { rank: number; appid: number; name: string; peak: number }[];
	topSellers: { id: number; name: string; discount: number; price: string }[];
	specials: { id: number; name: string; discount: number; price: string }[];
}

export interface SteamNewsItem {
	title: string;
	url: string;
	author: string;
	contents: string;
	date: number;
}

const searchCache = new MemoryCache<SteamSearchItem[]>(60_000);
const appDetailsCache = new MemoryCache<SteamAppDetails>(60_000);
const priceCache = new MemoryCache<SteamPriceOverview | "free" | "none">(
	60_000,
);
const playersCache = new MemoryCache<number>(30_000);
const chartsCache = new MemoryCache<SteamChartsData>(60_000);
const usdRatesCache = new MemoryCache<Record<string, number>>(60_000);

export async function searchSteamApps(
	query: string,
	cc = "us",
): Promise<SteamSearchItem[]> {
	const key = `${cc}:${query.toLowerCase()}`;
	const cached = searchCache.get(key);
	if (cached) return cached;

	const data = await fetchJson<{ items?: SteamSearchItem[] }>(
		`https://store.steampowered.com/api/storesearch/?term=${encodeURIComponent(query)}&l=english&cc=${cc}`,
	);
	const items = Array.isArray(data.items) ? data.items.slice(0, 10) : [];
	searchCache.set(key, items, 15 * 60_000);
	return items;
}

export async function resolveSteamApp(
	queryOrId: string,
	cc = "us",
): Promise<{ appid: number; name: string } | null> {
	const trimmed = queryOrId.trim();
	if (/^\d{1,10}$/.test(trimmed)) {
		return { appid: Number(trimmed), name: trimmed };
	}
	const items = await searchSteamApps(trimmed, cc);
	if (items.length === 0) return null;
	return { appid: items[0].id, name: items[0].name };
}

export async function getSteamAppDetails(
	appid: number,
	cc = "us",
): Promise<SteamAppDetails | null> {
	const key = `${appid}:${cc}`;
	const cached = appDetailsCache.get(key);
	if (cached) return cached;

	consumeStoreBudget(1);
	const data = await fetchJson<
		Record<string, { success?: boolean; data?: SteamAppDetails }>
	>(
		`https://store.steampowered.com/api/appdetails?appids=${appid}&cc=${cc}&l=english`,
	);
	const entry = data[String(appid)];
	if (!entry?.success || !entry.data) return null;
	appDetailsCache.set(key, entry.data, 15 * 60_000);
	return entry.data;
}

export async function getSteamRegionalPrice(
	appid: number,
	cc: string,
): Promise<SteamPriceOverview | "free" | "none"> {
	const key = `${appid}:${cc}`;
	const cached = priceCache.get(key);
	if (cached !== undefined) return cached;

	consumeStoreBudget(1);
	const data = await fetchJson<
		Record<
			string,
			{
				success?: boolean;
				data?: { is_free?: boolean; price_overview?: SteamPriceOverview };
			}
		>
	>(
		`https://store.steampowered.com/api/appdetails?appids=${appid}&cc=${cc}&filters=price_overview`,
	);
	const entry = data[String(appid)];
	if (!entry?.success || !entry.data) {
		priceCache.set(key, "none", 15 * 60_000);
		return "none";
	}
	if (entry.data.is_free) {
		priceCache.set(key, "free", 15 * 60_000);
		return "free";
	}
	const po = entry.data.price_overview;
	if (!po) {
		priceCache.set(key, "none", 15 * 60_000);
		return "none";
	}
	priceCache.set(key, po, 15 * 60_000);
	return po;
}

export async function getSteamCurrentPlayers(
	appid: number,
): Promise<number | null> {
	const cached = playersCache.get(String(appid));
	if (cached !== undefined) return cached;

	try {
		const data = await fetchJson<{
			response?: { result?: number; player_count?: number };
		}>(
			`https://api.steampowered.com/ISteamUserStats/GetNumberOfCurrentPlayers/v1/?appid=${appid}`,
		);
		const count = data.response?.player_count;
		if (typeof count === "number") {
			playersCache.set(String(appid), count, 2 * 60_000);
			return count;
		}
		return null;
	} catch {
		return null;
	}
}

export async function getSteamAppNews(
	appid: number,
	count = 3,
): Promise<SteamNewsItem[]> {
	const data = await fetchJson<{
		appnews?: { newsitems?: SteamNewsItem[] };
	}>(
		`https://api.steampowered.com/ISteamNews/GetNewsForApp/v2/?appid=${appid}&count=${count}&maxlength=300`,
	);
	return data.appnews?.newsitems ?? [];
}

export async function getUsdExchangeRates(): Promise<Record<string, number>> {
	const cached = usdRatesCache.get("usd");
	if (cached) return cached;
	try {
		const data = await fetchJson<{ rates?: Record<string, number> }>(
			"https://open.er-api.com/v6/latest/USD",
		);
		const rates = data.rates ?? {};
		usdRatesCache.set("usd", rates, 60 * 60_000);
		return rates;
	} catch {
		return {};
	}
}

export async function getSteamCharts(cc = "us"): Promise<SteamChartsData> {
	const cached = chartsCache.get(cc);
	if (cached) return cached;

	consumeStoreBudget(1);
	const [mostPlayedRes, featuredRes] = await Promise.allSettled([
		fetchJson<{
			response?: {
				ranks?: { rank: number; appid: number; peak_in_game: number }[];
			};
		}>(
			"https://api.steampowered.com/ISteamChartsService/GetMostPlayedGames/v1/",
		),
		fetchJson<{
			top_sellers?: {
				items?: {
					id: number;
					name: string;
					discount_percent?: number;
					final_price?: number;
					currency?: string;
				}[];
			};
			specials?: {
				items?: {
					id: number;
					name: string;
					discount_percent?: number;
					final_price?: number;
					currency?: string;
				}[];
			};
		}>(`https://store.steampowered.com/api/featuredcategories/?cc=${cc}`),
	]);

	const rawRanks =
		mostPlayedRes.status === "fulfilled"
			? (mostPlayedRes.value.response?.ranks ?? []).slice(0, 10)
			: [];

	const nameMap = new Map<number, string>();
	if (featuredRes.status === "fulfilled") {
		for (const item of featuredRes.value.top_sellers?.items ?? []) {
			nameMap.set(item.id, item.name);
		}
		for (const item of featuredRes.value.specials?.items ?? []) {
			nameMap.set(item.id, item.name);
		}
	}

	const missingIds = rawRanks
		.map((r) => r.appid)
		.filter((id) => !nameMap.has(id) && !appDetailsCache.get(`${id}:us`));

	await Promise.allSettled(
		missingIds.slice(0, 10).map(async (id) => {
			try {
				const d = await getSteamAppDetails(id, "us");
				if (d?.name) nameMap.set(id, d.name);
			} catch {
				// ignore individual lookup failure or rate limit
			}
		}),
	);

	const mostPlayed = rawRanks.map((r) => ({
		rank: r.rank,
		appid: r.appid,
		name:
			nameMap.get(r.appid) ??
			appDetailsCache.get(`${r.appid}:us`)?.name ??
			`App ${r.appid}`,
		peak: r.peak_in_game,
	}));

	const formatFeaturedPrice = (
		finalPrice?: number,
		currency?: string,
	): string => {
		if (!finalPrice || finalPrice === 0) return "Free";
		return `${(finalPrice / 100).toFixed(2)} ${currency ?? ""}`.trim();
	};

	const topSellers =
		featuredRes.status === "fulfilled"
			? (featuredRes.value.top_sellers?.items ?? []).slice(0, 8).map((i) => ({
					id: i.id,
					name: i.name,
					discount: i.discount_percent ?? 0,
					price: formatFeaturedPrice(i.final_price, i.currency),
				}))
			: [];

	const specials =
		featuredRes.status === "fulfilled"
			? (featuredRes.value.specials?.items ?? []).slice(0, 8).map((i) => ({
					id: i.id,
					name: i.name,
					discount: i.discount_percent ?? 0,
					price: formatFeaturedPrice(i.final_price, i.currency),
				}))
			: [];

	const result: SteamChartsData = { mostPlayed, topSellers, specials };
	chartsCache.set(cc, result, 10 * 60_000);
	return result;
}

export function getSteamApiKey(): string | null {
	const key = process.env.STEAM_API_KEY?.trim();
	return key && key.length > 0 ? key : null;
}

export interface SteamUserSummary {
	steamid: string;
	personaname: string;
	profileurl: string;
	avatarfull: string;
	personastate: number;
	gameextrainfo?: string;
	timecreated?: number;
	loccountrycode?: string;
	communityvisibilitystate?: number;
}

export interface SteamUserBans {
	VACBanned: boolean;
	NumberOfVACBans: number;
	NumberOfGameBans: number;
	DaysSinceLastBan: number;
}

export interface SteamRecentGame {
	appid: number;
	name: string;
	playtime_2weeks?: number;
	playtime_forever: number;
}

export async function resolveSteamId64(
	input: string,
	apiKey: string,
): Promise<string | null> {
	const cleaned = input.trim();
	const profileMatch = cleaned.match(
		/steamcommunity\.com\/profiles\/(\d{17})/i,
	);
	if (profileMatch) return profileMatch[1];
	if (/^\d{17}$/.test(cleaned)) return cleaned;

	const vanityMatch = cleaned.match(
		/steamcommunity\.com\/id\/([a-zA-Z0-9_-]+)/i,
	);
	const vanity = vanityMatch ? vanityMatch[1] : cleaned;
	if (!/^[a-zA-Z0-9_-]{2,64}$/.test(vanity)) return null;

	const data = await fetchJson<{
		response?: { success?: number; steamid?: string };
	}>(
		`https://api.steampowered.com/ISteamUser/ResolveVanityURL/v1/?key=${encodeURIComponent(apiKey)}&vanityurl=${encodeURIComponent(vanity)}`,
	);
	return data.response?.success === 1 && data.response.steamid
		? data.response.steamid
		: null;
}

export async function getSteamUserFullProfile(
	steamId: string,
	apiKey: string,
): Promise<{
	summary: SteamUserSummary | null;
	level: number | null;
	bans: SteamUserBans | null;
	recent: SteamRecentGame[];
}> {
	const [sumRes, lvlRes, banRes, recRes] = await Promise.allSettled([
		fetchJson<{ response?: { players?: SteamUserSummary[] } }>(
			`https://api.steampowered.com/ISteamUser/GetPlayerSummaries/v2/?key=${encodeURIComponent(apiKey)}&steamids=${steamId}`,
		),
		fetchJson<{ response?: { player_level?: number } }>(
			`https://api.steampowered.com/IPlayerService/GetSteamLevel/v1/?key=${encodeURIComponent(apiKey)}&steamid=${steamId}`,
		),
		fetchJson<{ players?: SteamUserBans[] }>(
			`https://api.steampowered.com/ISteamUser/GetPlayerBans/v1/?key=${encodeURIComponent(apiKey)}&steamids=${steamId}`,
		),
		fetchJson<{ response?: { games?: SteamRecentGame[] } }>(
			`https://api.steampowered.com/IPlayerService/GetRecentlyPlayedGames/v1/?key=${encodeURIComponent(apiKey)}&steamid=${steamId}&count=5`,
		),
	]);

	return {
		summary:
			sumRes.status === "fulfilled"
				? (sumRes.value.response?.players?.[0] ?? null)
				: null,
		level:
			lvlRes.status === "fulfilled"
				? (lvlRes.value.response?.player_level ?? null)
				: null,
		bans:
			banRes.status === "fulfilled"
				? (banRes.value.players?.[0] ?? null)
				: null,
		recent:
			recRes.status === "fulfilled" ? (recRes.value.response?.games ?? []) : [],
	};
}
