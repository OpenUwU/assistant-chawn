/**
 * Credits: The OpenUwU Project
 * Author:  @bre4d777 and collaborators
 * Project: Assistant Chawn
 * github.com/openUwU/assistant-chawn
 */

import { createHash, randomInt, randomUUID } from "node:crypto";
import {
	existsSync,
	mkdirSync,
	readFileSync,
	renameSync,
	unlinkSync,
	writeFileSync,
} from "node:fs";
import { mkdir, writeFile } from "node:fs/promises";
import { basename, dirname, extname, join } from "node:path";

export const APP_VERSION = "9173c77";
export const SEARCH_HANDLER = "www/search/[scope].js";
export const PIN_HANDLER = "www/pin/[id].js";

export const HOSTS = [
	"www.pinterest.com",
	"in.pinterest.com",
	"uk.pinterest.com",
	"ca.pinterest.com",
	"au.pinterest.com",
	"de.pinterest.com",
	"fr.pinterest.com",
];

export const USER_AGENTS = [
	"Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36",
	"Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0.0.0 Safari/537.36",
	"Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36",
	"Mozilla/5.0 (X11; Linux x86_64; rv:127.0) Gecko/20100101 Firefox/127.0",
	"Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:128.0) Gecko/20100101 Firefox/128.0",
	"Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.4 Safari/605.1.15",
];

export const ACCEPT_LANGUAGES = [
	"en-US,en;q=0.9",
	"en-GB,en;q=0.9",
	"en-US,en;q=0.8,fr;q=0.6",
	"en-US,en;q=0.8,de;q=0.6",
];

export type PinterestCategory = "pfp" | "banner";

export interface PinterestStyleQueries {
	pfp: string[];
	banner: string[];
}

/**
 * Preset search queries for /media pfp and /media banner.
 * 50 categories, each with dedicated pfp and banner search variants.
 */
export const STYLES: Record<string, PinterestStyleQueries> = {
	Cat: {
		pfp: ["cat pfp", "cat profile picture", "cute cat pfp"],
		banner: ["cat banner", "cat discord banner", "cute cat banner"],
	},
	Aesthetic: {
		pfp: ["aesthetic pfp", "aesthetic profile picture", "aesthetic icon"],
		banner: [
			"aesthetic banner",
			"aesthetic discord banner",
			"aesthetic banner pinterest",
		],
	},
	Dark: {
		pfp: ["dark aesthetic pfp", "dark pfp", "dark profile picture"],
		banner: ["dark aesthetic banner", "dark discord banner", "dark banner"],
	},
	Couple: {
		pfp: ["couple pfp", "matching couple pfp", "couple profile picture"],
		banner: [
			"couple banner",
			"couple discord banner",
			"matching couple banner",
		],
	},
	Anime: {
		pfp: ["anime pfp", "anime profile picture", "anime icon"],
		banner: ["anime banner", "anime discord banner", "anime aesthetic banner"],
	},
	Eboy: {
		pfp: ["eboy pfp", "eboy aesthetic pfp", "e boy pfp"],
		banner: ["eboy banner", "eboy discord banner", "eboy aesthetic banner"],
	},
	Egirl: {
		pfp: ["egirl pfp", "egirl aesthetic pfp", "e girl pfp"],
		banner: ["egirl banner", "egirl aesthetic banner", "egirl discord banner"],
	},
	Opiumcore: {
		pfp: ["opiumcore pfp", "opium aesthetic pfp", "opium pfp"],
		banner: ["opiumcore banner", "opium aesthetic banner", "opium banner"],
	},
	Grunge: {
		pfp: ["grunge pfp", "grunge aesthetic pfp", "grunge profile picture"],
		banner: [
			"grunge banner",
			"grunge aesthetic banner",
			"grunge discord banner",
		],
	},
	Cartoon: {
		pfp: ["cartoon pfp", "cartoon profile picture", "cartoon icon"],
		banner: [
			"cartoon banner",
			"cartoon discord banner",
			"cartoon aesthetic banner",
		],
	},
	Indie: {
		pfp: ["indie pfp", "indie aesthetic pfp", "indie profile picture"],
		banner: ["indie banner", "indie aesthetic banner", "indie discord banner"],
	},
	Dog: {
		pfp: ["dog pfp", "cute dog profile picture", "puppy pfp"],
		banner: ["dog banner", "dog discord banner", "cute puppy banner"],
	},
	Cute: {
		pfp: ["cute pfp", "cute profile picture", "kawaii pfp"],
		banner: ["cute banner", "cute discord banner", "kawaii banner"],
	},
	Funny: {
		pfp: ["funny pfp", "funny profile picture", "meme pfp"],
		banner: ["funny banner", "funny discord banner", "meme banner"],
	},
	Meme: {
		pfp: ["meme pfp", "meme profile picture", "funny meme pfp"],
		banner: ["meme banner", "meme discord banner", "funny meme banner"],
	},
	Nature: {
		pfp: ["nature pfp", "nature profile picture", "nature aesthetic pfp"],
		banner: [
			"nature banner",
			"nature discord banner",
			"nature aesthetic banner",
		],
	},
	Landscape: {
		pfp: ["landscape pfp", "scenery profile picture", "nature scenery pfp"],
		banner: [
			"landscape banner",
			"scenery discord banner",
			"nature landscape banner",
		],
	},
	Space: {
		pfp: ["space pfp", "space profile picture", "astronaut pfp"],
		banner: ["space banner", "space discord banner", "astronomy banner"],
	},
	Galaxy: {
		pfp: ["galaxy pfp", "galaxy profile picture", "nebula pfp"],
		banner: ["galaxy banner", "galaxy discord banner", "nebula banner"],
	},
	Cyberpunk: {
		pfp: ["cyberpunk pfp", "cyberpunk profile picture", "neon city pfp"],
		banner: [
			"cyberpunk banner",
			"cyberpunk discord banner",
			"neon city banner",
		],
	},
	Vaporwave: {
		pfp: ["vaporwave pfp", "vaporwave profile picture", "synthwave pfp"],
		banner: [
			"vaporwave banner",
			"vaporwave discord banner",
			"synthwave banner",
		],
	},
	Retro: {
		pfp: ["retro pfp", "retro profile picture", "retro aesthetic pfp"],
		banner: ["retro banner", "retro discord banner", "retro aesthetic banner"],
	},
	Vintage: {
		pfp: ["vintage pfp", "vintage profile picture", "old photo pfp"],
		banner: [
			"vintage banner",
			"vintage discord banner",
			"vintage aesthetic banner",
		],
	},
	Minimalist: {
		pfp: ["minimalist pfp", "minimal profile picture", "simple pfp"],
		banner: ["minimalist banner", "minimal discord banner", "simple banner"],
	},
	Neon: {
		pfp: ["neon pfp", "neon profile picture", "neon glow pfp"],
		banner: ["neon banner", "neon discord banner", "neon glow banner"],
	},
	Pastel: {
		pfp: ["pastel pfp", "pastel profile picture", "pastel aesthetic pfp"],
		banner: [
			"pastel banner",
			"pastel discord banner",
			"pastel aesthetic banner",
		],
	},
	Gothic: {
		pfp: ["gothic pfp", "gothic profile picture", "goth pfp"],
		banner: ["gothic banner", "gothic discord banner", "goth banner"],
	},
	Emo: {
		pfp: ["emo pfp", "emo profile picture", "emo aesthetic pfp"],
		banner: ["emo banner", "emo discord banner", "emo aesthetic banner"],
	},
	Y2K: {
		pfp: ["y2k pfp", "y2k profile picture", "y2k aesthetic pfp"],
		banner: ["y2k banner", "y2k discord banner", "y2k aesthetic banner"],
	},
	Streetwear: {
		pfp: ["streetwear pfp", "streetwear profile picture", "hypebeast pfp"],
		banner: [
			"streetwear banner",
			"streetwear discord banner",
			"hypebeast banner",
		],
	},
	Luxury: {
		pfp: ["luxury pfp", "luxury profile picture", "old money pfp"],
		banner: ["luxury banner", "luxury discord banner", "old money banner"],
	},
	Cars: {
		pfp: ["car pfp", "car profile picture", "sports car pfp"],
		banner: ["car banner", "car discord banner", "sports car banner"],
	},
	JDM: {
		pfp: ["jdm pfp", "jdm car profile picture", "jdm aesthetic pfp"],
		banner: ["jdm banner", "jdm discord banner", "jdm car banner"],
	},
	Gaming: {
		pfp: ["gaming pfp", "gamer profile picture", "gaming logo pfp"],
		banner: ["gaming banner", "gamer discord banner", "gaming setup banner"],
	},
	"K-Pop": {
		pfp: ["kpop pfp", "kpop profile picture", "kpop aesthetic pfp"],
		banner: ["kpop banner", "kpop discord banner", "kpop aesthetic banner"],
	},
	Music: {
		pfp: ["music pfp", "music profile picture", "music aesthetic pfp"],
		banner: ["music banner", "music discord banner", "music aesthetic banner"],
	},
	Abstract: {
		pfp: ["abstract pfp", "abstract art profile picture", "abstract pfp"],
		banner: [
			"abstract banner",
			"abstract art banner",
			"abstract discord banner",
		],
	},
	Graffiti: {
		pfp: ["graffiti pfp", "graffiti profile picture", "street art pfp"],
		banner: ["graffiti banner", "graffiti discord banner", "street art banner"],
	},
	Sports: {
		pfp: ["sports pfp", "sports profile picture", "sports aesthetic pfp"],
		banner: [
			"sports banner",
			"sports discord banner",
			"sports aesthetic banner",
		],
	},
	Beach: {
		pfp: ["beach pfp", "beach profile picture", "summer beach pfp"],
		banner: ["beach banner", "beach discord banner", "summer beach banner"],
	},
	Winter: {
		pfp: ["winter pfp", "winter profile picture", "snow aesthetic pfp"],
		banner: ["winter banner", "winter discord banner", "snow aesthetic banner"],
	},
	Floral: {
		pfp: ["floral pfp", "flower profile picture", "flower aesthetic pfp"],
		banner: [
			"floral banner",
			"flower discord banner",
			"flower aesthetic banner",
		],
	},
	Wolf: {
		pfp: ["wolf pfp", "wolf profile picture", "wolf aesthetic pfp"],
		banner: ["wolf banner", "wolf discord banner", "wolf aesthetic banner"],
	},
	Dragon: {
		pfp: ["dragon pfp", "dragon profile picture", "dragon fantasy pfp"],
		banner: ["dragon banner", "dragon discord banner", "fantasy dragon banner"],
	},
	Fantasy: {
		pfp: ["fantasy pfp", "fantasy profile picture", "fantasy art pfp"],
		banner: ["fantasy banner", "fantasy discord banner", "fantasy art banner"],
	},
	Horror: {
		pfp: ["horror pfp", "horror profile picture", "scary pfp"],
		banner: ["horror banner", "horror discord banner", "scary banner"],
	},
	Monochrome: {
		pfp: ["monochrome pfp", "black and white pfp", "monochrome aesthetic pfp"],
		banner: [
			"monochrome banner",
			"black and white banner",
			"monochrome aesthetic banner",
		],
	},
	Sunset: {
		pfp: ["sunset pfp", "sunset profile picture", "sunset aesthetic pfp"],
		banner: [
			"sunset banner",
			"sunset discord banner",
			"sunset aesthetic banner",
		],
	},
	Ocean: {
		pfp: ["ocean pfp", "ocean profile picture", "ocean aesthetic pfp"],
		banner: ["ocean banner", "ocean discord banner", "ocean aesthetic banner"],
	},
	Cozy: {
		pfp: ["cozy pfp", "cozy profile picture", "cozy aesthetic pfp"],
		banner: ["cozy banner", "cozy discord banner", "cozy aesthetic banner"],
	},
};

export const STYLE_ALIASES: Record<string, string> = {
	opium: "Opiumcore",
	opiumcore: "Opiumcore",
	"e-boy": "Eboy",
	eboy: "Eboy",
	"e-boy aesthetic": "Eboy",
	"e-girl": "Egirl",
	egirl: "Egirl",
	"e-girl aesthetic": "Egirl",
	cat: "Cat",
	dog: "Dog",
	car: "Cars",
	kpop: "K-Pop",
	"k-pop": "K-Pop",
	"black and white": "Monochrome",
};

export const CATEGORIES: readonly PinterestCategory[] = ["pfp", "banner"];

export class PinterestError extends Error {
	constructor(message: string) {
		super(message);
		this.name = "PinterestError";
	}
}

export class PinterestNotFound extends PinterestError {
	constructor(message: string) {
		super(message);
		this.name = "PinterestNotFound";
	}
}

export class PinterestRateLimited extends PinterestError {
	constructor(message: string) {
		super(message);
		this.name = "PinterestRateLimited";
	}
}

export class PinterestValidationError extends PinterestError {
	constructor(message: string) {
		super(message);
		this.name = "PinterestValidationError";
	}
}

function styleKey(value: string): string {
	return value.toLowerCase().replace(/[^a-z0-9]/g, "");
}

export function normalizeStyle(style: string): string {
	const available = Object.keys(STYLES).join(", ");
	if (!style || !style.trim()) {
		throw new PinterestValidationError(
			`Missing style. Available: ${available}`,
		);
	}
	const raw = style.trim().toLowerCase();
	if (Object.hasOwn(STYLE_ALIASES, raw)) {
		return STYLE_ALIASES[raw]!;
	}
	const key = styleKey(raw);
	for (const name of Object.keys(STYLES)) {
		if (styleKey(name) === key) return name;
	}
	for (const [alias, name] of Object.entries(STYLE_ALIASES)) {
		if (styleKey(alias) === key) return name;
	}
	throw new PinterestValidationError(
		`Unknown style '${style}'. Available: ${available}`,
	);
}

export interface PinterestStyleInfo {
	name: string;
	pfp_queries: string[];
	banner_queries: string[];
}

export function listStyles(): PinterestStyleInfo[] {
	return Object.keys(STYLES).map((name) => ({
		name,
		pfp_queries: [...STYLES[name]!.pfp],
		banner_queries: [...STYLES[name]!.banner],
	}));
}

/** Names matching an autocomplete query, limited for Discord's 25 choices. */
export function matchStyleNames(query: string, limit = 25): string[] {
	const names = Object.keys(STYLES);
	const q = (query ?? "").trim().toLowerCase();
	if (!q) return names.slice(0, limit);
	const qKey = styleKey(q);
	const starts: string[] = [];
	const contains: string[] = [];
	for (const name of names) {
		const lower = name.toLowerCase();
		const key = styleKey(name);
		if (lower.startsWith(q) || (qKey && key.startsWith(qKey))) {
			starts.push(name);
		} else if (lower.includes(q) || (qKey && key.includes(qKey))) {
			contains.push(name);
		}
	}
	return [...starts, ...contains].slice(0, limit);
}

// ---------------------------------------------------------------------------
// Disk cache
// ---------------------------------------------------------------------------

export class DiskCache {
	private readonly dir: string;

	constructor(directory: string) {
		this.dir = directory;
	}

	private pathFor(key: string): string {
		return join(
			this.dir,
			`${createHash("sha1").update(key, "utf8").digest("hex")}.json`,
		);
	}

	get(key: string, ttl: number | null): any {
		const path = this.pathFor(key);
		if (!existsSync(path)) return undefined;
		try {
			const raw = readFileSync(path, "utf8");
			const entry = JSON.parse(raw) as {
				key?: string;
				ts?: number;
				value?: unknown;
			};
			if (entry.key !== key) return undefined;
			const age = Date.now() / 1000 - Number(entry.ts ?? 0);
			if (ttl !== null && ttl !== undefined && age > ttl) return undefined;
			return entry.value;
		} catch {
			return undefined;
		}
	}

	set(key: string, value: unknown): void {
		const path = this.pathFor(key);
		const tmp = `${path}.${process.pid}.${randomUUID()}.tmp`;
		try {
			mkdirSync(this.dir, { recursive: true });
			const entry = { key, ts: Date.now() / 1000, value };
			writeFileSync(tmp, JSON.stringify(entry), "utf8");
			renameSync(tmp, path);
		} catch {
			try {
				unlinkSync(tmp);
			} catch {
				// Best-effort cleanup.
			}
		}
	}
}

// ---------------------------------------------------------------------------
// Scraper internals
// ---------------------------------------------------------------------------

interface PinterestSession {
	ua: string;
	host: string;
	csrf: string;
	lang: string;
	cookies: Map<string, string>;
	createdAt: number;
	failures: number;
	requests: number;
}

const BROWSER_HEADERS: Record<string, string> = {
	Accept:
		"text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,*/*;q=0.8",
	"Accept-Language": "en-US,en;q=0.9",
	"Upgrade-Insecure-Requests": "1",
	"Sec-Fetch-Dest": "document",
	"Sec-Fetch-Mode": "navigate",
	"Sec-Fetch-Site": "none",
	"Sec-Fetch-User": "?1",
};

function sleep(ms: number): Promise<void> {
	return new Promise((resolve) => setTimeout(resolve, ms));
}

function randomFloat(min: number, max: number): number {
	if (max <= min) return min;
	return min + Math.random() * (max - min);
}

function pickRandom<T>(items: readonly T[]): T {
	if (items.length === 0)
		throw new RangeError("Cannot pick from an empty list");
	return items[randomInt(items.length)]!;
}

function sample<T>(items: readonly T[], count: number): T[] {
	const copy = items.slice();
	const take = Math.min(count, copy.length);
	for (let i = 0; i < take; i++) {
		const j = i + randomInt(copy.length - i);
		const tmp = copy[i]!;
		copy[i] = copy[j]!;
		copy[j] = tmp;
	}
	return copy.slice(0, take);
}

async function cancelBody(res: Response): Promise<void> {
	try {
		await res.body?.cancel();
	} catch {
		// Response may already be consumed or closed.
	}
}

function parseRetryAfter(res: Response): number | null {
	const raw = res.headers.get("retry-after");
	if (!raw) return null;
	const value = Number(raw);
	return Number.isFinite(value) ? value : null;
}

export interface PinterestSearchOptions {
	limit?: number;
	pageSize?: number;
	bookmark?: string | null;
	maxPages?: number;
	useCache?: boolean;
}

export interface PinterestPinner {
	id: string | null;
	username: string | null;
	full_name: string | null;
}

export interface PinterestBoard {
	id: string | null;
	name: string | null;
	url: string | null;
}

export interface PinterestPin {
	id: string | null;
	title: string;
	description: string;
	alt_text: string | null;
	image_url: string | null;
	direct_url: string | null;
	images: Record<string, string>;
	width: number | null;
	height: number | null;
	image_signature: string | null;
	dominant_color: string | null;
	created_at: string | null;
	link: string | null;
	domain: string | null;
	pin_url: string | null;
	is_video: boolean;
	video_url: string | null;
	pinner: PinterestPinner | null;
	board: PinterestBoard | null;
	query?: string;
	_query?: string;
}

export interface PinterestSearchResult {
	query: string;
	count: number;
	limit: number;
	pins: PinterestPin[];
	bookmark: string | null;
	pages_fetched: number;
	cached_pages: number;
}

export interface PinterestImage {
	id: string | null;
	url: string | null;
	direct_url: string | null;
	image_url: string | null;
	width: number | null;
	height: number | null;
	title: string | null;
	description: string | null;
	alt_text: string | null;
	dominant_color: string | null;
	image_signature: string | null;
	images: Record<string, string>;
	pinterest_url: string | null;
	source_url: string | null;
	source_query: string | null;
	style: string;
	category: PinterestCategory;
}

export interface PinterestRandomResult {
	category: PinterestCategory;
	style: string;
	count: number;
	requested: number;
	images: PinterestImage[];
}

interface PinterestPool {
	category: PinterestCategory;
	style: string;
	pins: PinterestPin[];
	next_query_index: number;
	bookmarks: Record<string, string>;
	exhausted: string[];
	recent: string[];
	updated: number;
}

export interface PinterestDirectResult {
	type: "image";
	direct_url: string;
	url: string;
	variants: Record<string, string>;
	width: null;
	height: null;
}

export interface PinterestScraperOptions {
	sessionPoolSize?: number;
	timeout?: number;
	minInterval?: number;
	jitter?: number;
	maxRetries?: number;
	cacheDir?: string;
	cacheTtl?: number;
	poolTtl?: number;
	hosts?: string[];
	verbose?: boolean;
	fetchImpl?: typeof fetch;
}

interface PinterestStats {
	requests: number;
	search_requests: number;
	retries: number;
	rate_limited: number;
	blocked: number;
	timeouts: number;
	sessions_created: number;
	session_rotations: number;
	cache_hits: number;
	last_error: string | null;
}

function envNumber(name: string, fallback: number): number {
	const raw = process.env[name];
	if (raw === undefined || raw.trim() === "") return fallback;
	const value = Number(raw);
	return Number.isFinite(value) ? value : fallback;
}

const PINIMG_RE =
	/^https?:\/\/i\.pinimg\.com\/(originals|736x|564x|474x|236x)\/(.+)$/;

export class PinterestScraper {
	private readonly sessionPoolSize: number;
	private readonly timeout: number;
	private readonly minInterval: number;
	private readonly jitter: number;
	private readonly maxRetries: number;
	private readonly cacheTtl: number;
	private readonly poolTtl: number;
	private readonly hosts: string[];
	private readonly verbose: boolean;
	private readonly cache: DiskCache;
	private readonly fetchImpl: typeof fetch;

	private readonly sessions: PinterestSession[] = [];
	private sessionRr = 0;
	private requestGateChain: Promise<void> = Promise.resolve();
	private paceChain: Promise<void> = Promise.resolve();
	private lastRequest = 0;
	private delay: number;
	private cooldownUntil = 0;

	private readonly stats: PinterestStats = {
		requests: 0,
		search_requests: 0,
		retries: 0,
		rate_limited: 0,
		blocked: 0,
		timeouts: 0,
		sessions_created: 0,
		session_rotations: 0,
		cache_hits: 0,
		last_error: null,
	};

	private readonly imageCache = new Map<
		string,
		{ data: Buffer; contentType: string }
	>();
	private readonly imageCacheOrder: string[] = [];
	private readonly imageCacheMaxItems = 64;

	constructor(options: PinterestScraperOptions = {}) {
		this.sessionPoolSize = Math.max(
			1,
			Math.trunc(options.sessionPoolSize ?? envNumber("PINTEREST_SESSIONS", 2)),
		);
		this.timeout = options.timeout ?? envNumber("PINTEREST_TIMEOUT", 20);
		this.minInterval =
			options.minInterval ?? envNumber("PINTEREST_MIN_INTERVAL", 0.35);
		this.jitter = options.jitter ?? envNumber("PINTEREST_JITTER", 0.25);
		this.maxRetries = Math.max(
			1,
			Math.trunc(options.maxRetries ?? envNumber("PINTEREST_MAX_RETRIES", 6)),
		);
		this.cacheTtl = options.cacheTtl ?? envNumber("PINTEREST_CACHE_TTL", 1800);
		this.poolTtl = options.poolTtl ?? envNumber("PINTEREST_POOL_TTL", 21600);
		this.hosts = options.hosts?.length ? [...options.hosts] : [...HOSTS];
		this.verbose =
			options.verbose ??
			!["", "0", "false"].includes(
				(process.env.PINTEREST_DEBUG ?? "0").trim().toLowerCase(),
			);
		const cacheDir =
			options.cacheDir ??
			process.env.PINTEREST_CACHE_DIR ??
			join(process.cwd(), "data", "cache", "pinterest");
		this.cache = new DiskCache(cacheDir);
		this.delay = this.minInterval;
		this.fetchImpl = options.fetchImpl ?? fetch;
	}

	private bump(
		key: Exclude<keyof PinterestStats, "last_error">,
		amount = 1,
	): void {
		this.stats[key] += amount;
	}

	private setLastError(message: string | null): void {
		this.stats.last_error = message;
	}

	private log(message: string): void {
		if (this.verbose) {
			console.log(`[pinterest] ${message}`);
		}
	}

	getStats(): PinterestStats {
		return { ...this.stats };
	}

	// -- pacing ---------------------------------------------------------------

	private async pace(): Promise<void> {
		const prev = this.paceChain;
		let release!: () => void;
		this.paceChain = new Promise<void>((resolve) => {
			release = resolve;
		});
		await prev;
		try {
			const now = Date.now() / 1000;
			const jitter = Math.random() * Math.max(0, this.jitter);
			const earliest = Math.max(
				this.lastRequest + this.delay + jitter,
				this.cooldownUntil,
			);
			const wait = earliest - now;
			if (wait > 0) await sleep(wait * 1000);
			this.lastRequest = Date.now() / 1000;
		} finally {
			release();
		}
	}

	private onSuccess(): void {
		this.delay = Math.max(this.minInterval, this.delay * 0.88);
		this.setLastError(null);
	}

	private onRateLimit(retryAfter: number | null, attempt: number): void {
		this.bump("rate_limited");
		this.delay = Math.min(
			Math.max(this.delay * 1.6, this.minInterval + 0.1),
			4.0,
		);
		const serverWait = retryAfter ?? 0;
		const backoff = Math.min(1.2 * 2 ** attempt, 25.0);
		const wait = Math.max(serverWait, backoff) + randomFloat(0.1, 0.75);
		this.cooldownUntil = Math.max(this.cooldownUntil, Date.now() / 1000 + wait);
		this.log(`rate limited, cooling down ${wait.toFixed(2)}s`);
	}

	private async backoff(attempt: number): Promise<void> {
		const wait = Math.min(0.5 * 2 ** attempt, 12.0) + randomFloat(0.05, 0.4);
		await sleep(wait * 1000);
	}

	// -- HTTP / cookies -------------------------------------------------------

	private absorbCookies(session: PinterestSession, res: Response): void {
		const headers = res.headers as Headers & {
			getSetCookie?: () => string[];
		};
		let lines: string[];
		if (typeof headers.getSetCookie === "function") {
			lines = headers.getSetCookie();
		} else {
			const raw = res.headers.get("set-cookie");
			lines = raw ? [raw] : [];
		}
		for (const line of lines) {
			const first = line.split(";", 1)[0]?.trim();
			if (!first) continue;
			const eq = first.indexOf("=");
			if (eq <= 0) continue;
			const name = first.slice(0, eq).trim();
			const value = first.slice(eq + 1).trim();
			if (!name) continue;
			if (!value) session.cookies.delete(name);
			else session.cookies.set(name, value);
		}
	}

	private async fetchWithSession(
		session: PinterestSession,
		url: string,
		headers: Record<string, string>,
		redirects = 0,
	): Promise<Response> {
		const requestHeaders: Record<string, string> = { ...headers };
		if (session.cookies.size > 0) {
			requestHeaders.Cookie = [...session.cookies.entries()]
				.map(([name, value]) => `${name}=${value}`)
				.join("; ");
		}
		const res = await this.fetchImpl(url, {
			method: "GET",
			headers: requestHeaders,
			redirect: "manual",
			signal: AbortSignal.timeout(Math.max(1, this.timeout) * 1000),
		});
		this.absorbCookies(session, res);
		if (res.status >= 300 && res.status < 400) {
			const location = res.headers.get("location");
			if (location && redirects < 5) {
				const next = new URL(location, url).toString();
				await cancelBody(res);
				return this.fetchWithSession(session, next, headers, redirects + 1);
			}
		}
		return res;
	}

	private browserHeaders(ua: string, lang: string): Record<string, string> {
		return {
			...BROWSER_HEADERS,
			"User-Agent": ua,
			"Accept-Language": lang,
		};
	}

	private async createSession(): Promise<PinterestSession> {
		let lastExc: unknown = null;
		const attempts = Math.max(2, this.hosts.length);
		for (let i = 0; i < attempts; i++) {
			const ua = pickRandom(USER_AGENTS);
			const lang = pickRandom(ACCEPT_LANGUAGES);
			const host = pickRandom(this.hosts);
			const session: PinterestSession = {
				ua,
				host,
				csrf: "",
				lang,
				cookies: new Map(),
				createdAt: Date.now() / 1000,
				failures: 0,
				requests: 0,
			};
			try {
				await this.pace();
				this.bump("requests");
				const home = await this.fetchWithSession(
					session,
					`https://${host}/`,
					this.browserHeaders(ua, lang),
				);
				if (home.status === 429) {
					this.onRateLimit(parseRetryAfter(home), 0);
					await cancelBody(home);
					continue;
				}
				await cancelBody(home);

				let csrf = session.cookies.get("csrftoken");
				if (!csrf) {
					await this.pace();
					this.bump("requests");
					const searchRes = await this.fetchWithSession(
						session,
						`https://${host}/search/pins/?q=aesthetic`,
						this.browserHeaders(ua, lang),
					);
					if (searchRes.status === 429) {
						this.onRateLimit(parseRetryAfter(searchRes), 0);
						await cancelBody(searchRes);
						continue;
					}
					await cancelBody(searchRes);
					csrf = session.cookies.get("csrftoken");
				}
				if (!csrf) {
					lastExc = new PinterestError(
						"Could not obtain Pinterest csrftoken cookie",
					);
					continue;
				}
				session.csrf = csrf;
				this.bump("sessions_created");
				this.log(`new session on ${host} (${ua.split(")")[0]})`);
				return session;
			} catch (err) {
				lastExc = err;
				continue;
			}
		}
		throw new PinterestError(
			`Failed to create Pinterest session: ${lastExc instanceof Error ? lastExc.message : String(lastExc)}`,
		);
	}

	private async pickSession(): Promise<PinterestSession> {
		if (this.sessions.length === 0) {
			const session = await this.createSession();
			this.sessions.push(session);
			return session;
		}
		if (this.sessions.length < this.sessionPoolSize) {
			const session = await this.createSession();
			this.sessions.push(session);
			return session;
		}
		const idx = this.sessionRr % this.sessions.length;
		this.sessionRr += 1;
		return this.sessions[idx]!;
	}

	private invalidateSession(session: PinterestSession): void {
		const idx = this.sessions.indexOf(session);
		if (idx !== -1) this.sessions.splice(idx, 1);
		this.bump("session_rotations");
	}

	private async withRequestGate<T>(fn: () => Promise<T>): Promise<T> {
		const prev = this.requestGateChain;
		let release!: () => void;
		this.requestGateChain = new Promise<void>((resolve) => {
			release = resolve;
		});
		await prev;
		try {
			return await fn();
		} finally {
			release();
		}
	}

	// -- resource API ---------------------------------------------------------

	private apiHeaders(
		session: PinterestSession,
		host: string,
		sourceUrl: string,
		handler: string,
	): Record<string, string> {
		return {
			"User-Agent": session.ua,
			Accept: "application/json, text/javascript, */*, q=0.01",
			"Accept-Language": session.lang,
			"X-Requested-With": "XMLHttpRequest",
			"X-Pinterest-AppState": "active",
			"X-CSRFToken": session.csrf,
			"X-Pinterest-Source-Url": sourceUrl,
			"X-Pinterest-PWS-Handler": handler,
			"X-Pinterest-Accept-Early-Head": "1",
			"X-App-Version": APP_VERSION,
			Referer: `https://${host}${sourceUrl}`,
			Origin: `https://${host}`,
			"Sec-Fetch-Dest": "empty",
			"Sec-Fetch-Mode": "cors",
			"Sec-Fetch-Site": "same-origin",
		};
	}

	private async resourceGet(
		resource: string,
		options: Record<string, unknown>,
		sourceUrl: string,
		handler: string = SEARCH_HANDLER,
		method = "get",
	): Promise<Record<string, any>> {
		let lastError: string | null = null;
		let lastExc: unknown = null;

		for (let attempt = 0; attempt < this.maxRetries; attempt++) {
			let session: PinterestSession | null = null;
			try {
				const res = await this.withRequestGate(async () => {
					session = await this.pickSession();
					const host = pickRandom(this.hosts);
					await this.pace();
					this.bump("requests");
					session.requests += 1;
					const payload = { options, context: {} };
					const params = new URLSearchParams({
						source_url: sourceUrl,
						data: JSON.stringify(payload),
						_: String(Date.now()),
					});
					const headers = this.apiHeaders(session, host, sourceUrl, handler);
					const url = `https://${host}/resource/${resource}/${method}/?${params.toString()}`;
					return this.fetchWithSession(session, url, headers);
				});

				const status = res.status;
				const retryAfter = parseRetryAfter(res);

				if (status === 200) {
					const text = await res.text();
					let json: any;
					try {
						json = JSON.parse(text);
					} catch {
						lastError = "non-JSON 200 response";
						this.setLastError(lastError);
						if (session) this.invalidateSession(session);
						session = null;
						await this.backoff(attempt);
						continue;
					}
					const rr = (json?.resource_response ?? {}) as Record<string, any>;
					if (rr.status === "success") {
						this.onSuccess();
						return rr;
					}
					const err = (rr.error ?? {}) as Record<string, any>;
					const code = err.code;
					const msg = err.message || rr.status || "unknown error";
					const httpStatus = err.http_status || status;
					if (httpStatus === 404 || code === 404 || code === 6432) {
						throw new PinterestNotFound(String(msg));
					}
					if (httpStatus === 429 || code === 429) {
						this.onRateLimit(retryAfter, attempt);
						if (session) this.invalidateSession(session);
						session = null;
						continue;
					}
					throw new PinterestError(`Pinterest error: ${msg}`);
				}

				if (status === 429) {
					this.onRateLimit(retryAfter, attempt);
					this.bump("retries");
					await cancelBody(res);
					if (session) this.invalidateSession(session);
					session = null;
					lastError = "HTTP 429";
					continue;
				}

				if (status === 401 || status === 403) {
					this.bump("blocked");
					this.bump("retries");
					lastError = `HTTP ${status}`;
					this.setLastError(lastError);
					await cancelBody(res);
					if (session) this.invalidateSession(session);
					session = null;
					await this.backoff(attempt);
					continue;
				}

				if (status >= 500) {
					this.bump("retries");
					lastError = `HTTP ${status}`;
					this.setLastError(lastError);
					await cancelBody(res);
					if (session) this.invalidateSession(session);
					session = null;
					await this.backoff(attempt);
					continue;
				}

				const bodyText = await res.text().catch(() => "");
				throw new PinterestError(
					`Pinterest request failed with HTTP ${status}: ${bodyText.slice(0, 200)}`,
				);
			} catch (err) {
				if (err instanceof PinterestError) throw err;
				const isTimeout =
					err instanceof Error &&
					(err.name === "TimeoutError" || err.name === "AbortError");
				if (isTimeout) {
					this.bump("timeouts");
					this.bump("retries");
					lastExc = err;
					lastError = `timeout: ${(err as Error).message}`;
					this.setLastError(lastError);
				} else {
					this.bump("retries");
					lastExc = err;
					lastError = `request error: ${err instanceof Error ? err.message : String(err)}`;
					this.setLastError(lastError);
				}
				if (session) this.invalidateSession(session);
				await this.backoff(attempt);
			}
		}

		const lastExcMessage =
			lastExc instanceof Error ? lastExc.message : String(lastExc ?? "");
		if (
			lastError &&
			(lastError.includes("429") ||
				lastError.includes("403") ||
				lastError.includes("timeout") ||
				lastExcMessage.includes("429"))
		) {
			throw new PinterestRateLimited(
				`Pinterest rate limit / block persisted after retries (${lastError})`,
			);
		}
		throw new PinterestError(
			`Pinterest request failed after ${this.maxRetries} attempts: ${lastError ?? String(lastExc)}`,
		);
	}

	// -- search ---------------------------------------------------------------

	private async searchPage(
		query: string,
		bookmark: string | null,
		pageSize: number,
		useCache: boolean,
	): Promise<{
		query: string;
		pins: PinterestPin[];
		bookmark: string | null;
		fetched_at: number;
		cached: boolean;
	}> {
		const cacheKey = `search:v1:${query.toLowerCase()}:${bookmark ?? ""}:${pageSize}`;
		if (useCache) {
			const cached = this.cache.get(cacheKey, this.cacheTtl);
			if (cached && typeof cached === "object") {
				this.bump("cache_hits");
				return {
					...(cached as {
						query: string;
						pins: PinterestPin[];
						bookmark: string | null;
						fetched_at: number;
					}),
					cached: true,
				};
			}
		}

		const sourceUrl = `/search/pins/?q=${encodeURIComponent(query)}`;
		const options: Record<string, unknown> = {
			query,
			scope: "pins",
			appliedProductFilters: "---",
			domains: null,
			user: null,
			seoDrawerEnabled: false,
			applied_unified_filters: null,
			auto_correction_disabled: false,
			filter_genai: false,
			journey_depth: null,
			source_id: null,
			source_module_id: null,
			source_url: sourceUrl,
			static_feed: false,
			selected_one_bar_modules: null,
			query_pin_sigs: null,
			page_size: pageSize,
			gated: false,
			price_max: null,
			price_min: null,
			query_pins: null,
			request_params: null,
			top_pin_ids: null,
			article: null,
			corpus: null,
			filters: null,
			rs: "direct_navigation",
		};
		if (bookmark) options.bookmarks = [bookmark];

		this.bump("search_requests");
		const rr = await this.resourceGet(
			"BaseSearchResource",
			options,
			sourceUrl,
			SEARCH_HANDLER,
		);
		const data = (rr.data ?? {}) as Record<string, any>;
		const pins: PinterestPin[] = [];
		const seen = new Set<string>();
		const rawResults = Array.isArray(data.results) ? data.results : [];
		for (const item of rawResults) {
			if (!item || typeof item !== "object") continue;
			if (item.type === "pin") {
				const pin = normalizePin(item, query);
				const key = pin.id ?? pin.image_url;
				if (key && !seen.has(key)) {
					seen.add(key);
					pins.push(pin);
				}
			} else if (item.type === "module") {
				const subList = Array.isArray(item.pins) ? item.pins : [];
				for (const sub of subList) {
					if (sub && typeof sub === "object" && sub.type === "pin") {
						const pin = normalizePin(sub, query);
						const key = pin.id ?? pin.image_url;
						if (key && !seen.has(key)) {
							seen.add(key);
							pins.push(pin);
						}
					}
				}
			}
		}

		let nextBookmark = rr.bookmark || data.bookmark || null;
		if (nextBookmark === "-end-") nextBookmark = null;
		const page = {
			query,
			pins,
			bookmark: nextBookmark,
			fetched_at: Date.now() / 1000,
		};
		if (pins.length > 0 || nextBookmark) {
			try {
				this.cache.set(cacheKey, page);
			} catch {
				// Cache failures must not break search.
			}
		}
		return { ...page, cached: false };
	}

	async search(
		query: string,
		options: PinterestSearchOptions = {},
	): Promise<PinterestSearchResult> {
		const cleaned = (query ?? "").trim();
		if (!cleaned) {
			throw new PinterestValidationError("Search query is required");
		}
		const limit = Math.max(1, Math.min(Math.trunc(options.limit ?? 25), 200));
		const pageSize = Math.max(
			1,
			Math.min(Math.trunc(options.pageSize ?? 25), 25),
		);
		const maxPages =
			options.maxPages ?? Math.max(1, Math.ceil(limit / pageSize) + 1);
		const useCache = options.useCache ?? true;

		const allPins: PinterestPin[] = [];
		const seen = new Set<string>();
		let currentBookmark: string | null = options.bookmark ?? null;
		let nextBookmark: string | null = null;
		let pagesFetched = 0;
		let cachedPages = 0;

		while (allPins.length < limit && pagesFetched < maxPages) {
			const page = await this.searchPage(
				cleaned,
				currentBookmark,
				pageSize,
				useCache,
			);
			pagesFetched += 1;
			if (page.cached) cachedPages += 1;
			for (const pin of page.pins) {
				const key = pin.id ?? pin.image_url;
				if (key && !seen.has(key)) {
					seen.add(key);
					allPins.push(pin);
				}
			}
			nextBookmark = page.bookmark;
			if (!nextBookmark || page.pins.length === 0) break;
			currentBookmark = nextBookmark;
		}

		return {
			query: cleaned,
			count: allPins.slice(0, limit).length,
			limit,
			pins: allPins.slice(0, limit),
			bookmark: nextBookmark,
			pages_fetched: pagesFetched,
			cached_pages: cachedPages,
		};
	}

	// -- random picks (pfp / banner) -----------------------------------------

	private poolKey(category: PinterestCategory, style: string): string {
		return `pool:v1:${category}:${style}`;
	}

	private newPool(category: PinterestCategory, style: string): PinterestPool {
		return {
			category,
			style,
			pins: [],
			next_query_index: 0,
			bookmarks: {},
			exhausted: [],
			recent: [],
			updated: Date.now() / 1000,
		};
	}

	private poolCandidates(
		pool: PinterestPool,
		category: PinterestCategory,
	): PinterestPin[] {
		const seen = new Set<string>();
		const strict: PinterestPin[] = [];
		const relaxed: PinterestPin[] = [];
		for (const pin of pool.pins) {
			if (!pin.image_url || pin.is_video) continue;
			const key = pin.image_signature ?? pin.image_url;
			if (!key || seen.has(key)) continue;
			seen.add(key);
			const w = pin.width ?? 0;
			const h = pin.height ?? 0;
			if (w < 120 || h < 120) continue;
			const ratio = h ? w / h : 1.0;
			if (category === "pfp") {
				if (ratio >= 0.5 && ratio <= 2.0) strict.push(pin);
				else relaxed.push(pin);
			} else if (ratio >= 1.35) {
				strict.push(pin);
			} else if (ratio >= 1.1) {
				relaxed.push(pin);
			}
		}
		return strict.length > 0 ? strict : relaxed;
	}

	private async refreshPoolOnce(
		pool: PinterestPool,
		category: PinterestCategory,
		style: string,
	): Promise<{ added: number; exc: unknown }> {
		const queries = STYLES[style]?.[category] ?? [];
		if (queries.length === 0) return { added: 0, exc: null };
		if (pool.exhausted.length >= queries.length) {
			pool.exhausted = [];
			pool.bookmarks = {};
			pool.next_query_index = 0;
		}

		const idx = (pool.next_query_index || 0) % queries.length;
		let query: string | null = null;
		for (let offset = 0; offset < queries.length; offset++) {
			const cand = queries[(idx + offset) % queries.length]!;
			if (!pool.exhausted.includes(cand)) {
				query = cand;
				break;
			}
		}
		if (!query) {
			pool.exhausted = [];
			pool.bookmarks = {};
			query = queries[0]!;
		}

		const bookmark = pool.bookmarks?.[query] ?? null;
		let res: PinterestSearchResult;
		try {
			res = await this.search(query, {
				limit: 25,
				pageSize: 25,
				bookmark,
				maxPages: 1,
				useCache: true,
			});
		} catch (err) {
			return { added: 0, exc: err };
		}

		const existingKeys = new Set<string>();
		for (const pin of pool.pins) {
			for (const key of [pin.id, pin.image_signature, pin.image_url]) {
				if (key) existingKeys.add(key);
			}
		}

		let added = 0;
		for (const pin of res.pins) {
			const keys = [pin.id, pin.image_signature, pin.image_url];
			if (keys.some((key) => key && existingKeys.has(key))) continue;
			for (const key of keys) {
				if (key) existingKeys.add(key);
			}
			pool.pins.push({ ...pin, _query: query });
			added += 1;
		}

		const nextBookmark = res.bookmark;
		if (nextBookmark) {
			pool.bookmarks[query] = nextBookmark;
		} else {
			delete pool.bookmarks[query];
			if (!pool.exhausted.includes(query)) pool.exhausted.push(query);
		}

		pool.next_query_index = (idx + 1) % queries.length;
		pool.updated = Date.now() / 1000;
		return { added, exc: null };
	}

	async randomImages(
		category: string,
		style: string,
		count = 10,
		options: { useCache?: boolean } = {},
	): Promise<PinterestRandomResult> {
		const normalizedCategory = (category ?? "").toLowerCase().trim();
		if (!CATEGORIES.includes(normalizedCategory as PinterestCategory)) {
			throw new PinterestValidationError(
				`category must be one of ${CATEGORIES.join(", ")}`,
			);
		}
		const cat = normalizedCategory as PinterestCategory;
		const styleName = normalizeStyle(style);
		let requested = Math.trunc(Number(count));
		if (!Number.isFinite(requested) || requested < 1) {
			throw new PinterestValidationError("count must be >= 1");
		}
		requested = Math.min(requested, 50);

		const useCache = options.useCache ?? true;
		const key = this.poolKey(cat, styleName);
		let pool = useCache ? this.cache.get(key, this.poolTtl) : undefined;
		if (
			!pool ||
			typeof pool !== "object" ||
			!Array.isArray((pool as PinterestPool).pins)
		) {
			pool = this.newPool(cat, styleName);
		}
		const activePool = pool as PinterestPool;

		let lastExc: unknown = null;
		let fetches = 0;
		const maxFetches = 6;

		const available = (): PinterestPin[] => {
			const cands = this.poolCandidates(activePool, cat);
			const recent = new Set(activePool.recent ?? []);
			return cands.filter((pin) => {
				const sig = pin.image_signature ?? pin.image_url;
				return !sig || !recent.has(sig);
			});
		};

		let fresh = available();
		while (fresh.length < requested && fetches < maxFetches) {
			const result = await this.refreshPoolOnce(activePool, cat, styleName);
			fetches += 1;
			if (result.exc !== null) {
				lastExc = result.exc;
				if (result.added === 0) break;
			}
			fresh = available();
		}

		if (
			fresh.length === 0 &&
			activePool.pins.length === 0 &&
			lastExc !== null
		) {
			throw lastExc instanceof PinterestError
				? lastExc
				: new PinterestError(String(lastExc));
		}

		const candsStrict = activePool.pins.filter(
			(pin) => !pin.is_video && pin.image_url,
		);
		const strict = this.poolCandidates(activePool, cat);
		const recent = new Set(activePool.recent ?? []);
		const sig = (pin: PinterestPin): string =>
			pin.image_signature ?? pin.id ?? pin.image_url ?? "";

		const poolChoices: PinterestPin[] = [];
		const seenSigs = new Set<string>();
		const groups: PinterestPin[][] = [
			fresh.filter((pin) => strict.includes(pin)),
			fresh,
			strict.filter((pin) => !recent.has(sig(pin))),
			strict,
			candsStrict.filter((pin) => !recent.has(sig(pin))),
			candsStrict,
		];
		for (const group of groups) {
			for (const pin of group) {
				const value = sig(pin);
				if (value && !seenSigs.has(value)) {
					seenSigs.add(value);
					poolChoices.push(pin);
				}
			}
			if (poolChoices.length >= requested) break;
		}

		if (poolChoices.length === 0) {
			if (lastExc !== null) {
				throw lastExc instanceof PinterestError
					? lastExc
					: new PinterestError(String(lastExc));
			}
			throw new PinterestError(
				`No images found for style=${styleName} category=${cat}`,
			);
		}

		const picked = sample(poolChoices, requested);
		const recentList = [...(activePool.recent ?? [])];
		for (const pin of picked) recentList.push(sig(pin));
		activePool.recent = recentList.slice(-160);
		activePool.updated = Date.now() / 1000;
		if (useCache) {
			try {
				this.cache.set(key, activePool);
			} catch {
				// Cache failures must not break image selection.
			}
		}

		const images: PinterestImage[] = picked.map((pin) => ({
			id: pin.id ?? null,
			url: pin.image_url ?? null,
			direct_url: pin.image_url ?? null,
			image_url: pin.image_url ?? null,
			width: pin.width ?? null,
			height: pin.height ?? null,
			title: pin.title ?? null,
			description: pin.description ?? null,
			alt_text: pin.alt_text ?? null,
			dominant_color: pin.dominant_color ?? null,
			image_signature: pin.image_signature ?? null,
			images: pin.images ?? {},
			pinterest_url: pin.pin_url ?? null,
			source_url: pin.link ?? null,
			source_query: pin._query ?? pin.query ?? null,
			style: styleName,
			category: cat,
		}));

		return {
			category: cat,
			style: styleName,
			count: images.length,
			requested,
			images,
		};
	}

	// -- direct links / images ------------------------------------------------

	async resolveDirect(url: string): Promise<PinterestDirectResult> {
		if (!url || typeof url !== "string") {
			throw new PinterestValidationError("url is required");
		}
		let cleaned = url.trim();
		let match = PINIMG_RE.exec(cleaned);
		if (match) {
			const rest = match[2]!;
			const variants: Record<string, string> = {
				originals: `https://i.pinimg.com/originals/${rest}`,
				"736x": `https://i.pinimg.com/736x/${rest}`,
				"474x": `https://i.pinimg.com/474x/${rest}`,
				"236x": `https://i.pinimg.com/236x/${rest}`,
			};
			return {
				type: "image",
				direct_url: variants.originals!,
				url: variants.originals!,
				variants,
				width: null,
				height: null,
			};
		}

		let parsed: URL;
		try {
			parsed = new URL(cleaned);
		} catch {
			throw new PinterestError(
				"Unsupported URL. Provide an i.pinimg.com image URL, a pin.it link, or a pinimg URL.",
			);
		}
		if (
			parsed.hostname.toLowerCase() === "pin.it" ||
			parsed.hostname.toLowerCase() === "www.pin.it"
		) {
			try {
				const res = await this.fetchImpl(cleaned, {
					method: "GET",
					headers: {
						"User-Agent": pickRandom(USER_AGENTS),
						Accept: "text/html,*/*",
					},
					redirect: "follow",
					signal: AbortSignal.timeout(Math.max(1, this.timeout) * 1000),
				});
				const finalUrl = res.url;
				await cancelBody(res);
				if (finalUrl && finalUrl !== cleaned) {
					cleaned = finalUrl;
					parsed = new URL(cleaned);
				}
			} catch (err) {
				throw new PinterestError(
					`Could not resolve short link: ${err instanceof Error ? err.message : String(err)}`,
				);
			}
		}

		if (parsed.hostname.toLowerCase().endsWith("pinimg.com")) {
			match = PINIMG_RE.exec(cleaned);
			if (match) return this.resolveDirect(cleaned);
		}

		if (
			parsed.hostname.toLowerCase().includes("pinterest.") &&
			parsed.pathname.includes("/pin/")
		) {
			const pinId = parsed.pathname
				.split("/pin/")[1]!
				.replace(/^\/+|\/+$/g, "")
				.split("/")[0]!
				.split("?")[0]!;
			throw new PinterestError(
				"Pinterest pin pages are not resolvable anonymously. " +
					"Search returns direct pinimg links; pass one of those to /direct or /image, " +
					`or use /search. (pin id: ${pinId})`,
			);
		}

		throw new PinterestError(
			"Unsupported URL. Provide an i.pinimg.com image URL, a pin.it link, or a pinimg URL.",
		);
	}

	normalizeImageUrl(url: string, size = "originals"): string {
		let normalizedSize = (size || "originals").toLowerCase();
		if (normalizedSize === "orig") normalizedSize = "originals";
		if (
			!["originals", "736x", "564x", "474x", "236x"].includes(normalizedSize)
		) {
			throw new PinterestValidationError(
				"size must be one of originals/orig, 736x, 564x, 474x, 236x",
			);
		}
		const cleaned = url.trim();
		const match = PINIMG_RE.exec(cleaned);
		if (!match) return cleaned;
		return `https://i.pinimg.com/${normalizedSize}/${match[2]}`;
	}

	private downloadHeaders(): Record<string, string> {
		return {
			"User-Agent": pickRandom(USER_AGENTS),
			Accept:
				"image/avif,image/webp,image/apng,image/svg+xml,image/*,*/*;q=0.8",
			"Accept-Language": "en-US,en;q=0.9",
			Referer: "https://www.pinterest.com/",
			"Sec-Fetch-Dest": "image",
			"Sec-Fetch-Mode": "no-cors",
			"Sec-Fetch-Site": "cross-site",
		};
	}

	async fetchImage(
		url: string,
		options: { useCache?: boolean } = {},
	): Promise<{ data: Buffer; contentType: string }> {
		const cleaned = url.trim();
		let parsed: URL;
		try {
			parsed = new URL(cleaned);
		} catch {
			throw new PinterestValidationError(
				"Only i.pinimg.com image URLs are supported for image fetching",
			);
		}
		const host = parsed.hostname.toLowerCase();
		if (
			(parsed.protocol !== "http:" && parsed.protocol !== "https:") ||
			!(host === "pinimg.com" || host.endsWith(".pinimg.com"))
		) {
			throw new PinterestValidationError(
				"Only i.pinimg.com image URLs are supported for image fetching",
			);
		}
		const useCache = options.useCache ?? true;
		if (useCache) {
			const hit = this.imageCache.get(cleaned);
			if (hit) {
				this.bump("cache_hits");
				return hit;
			}
		}

		let lastExc: unknown = null;
		for (let attempt = 0; attempt < 3; attempt++) {
			try {
				const res = await this.fetchImpl(cleaned, {
					method: "GET",
					headers: this.downloadHeaders(),
					redirect: "follow",
					signal: AbortSignal.timeout(Math.max(1, this.timeout) * 1000),
				});
				if (res.status === 429) {
					const retryAfter = parseRetryAfter(res) ?? 1.0 * (attempt + 1);
					await cancelBody(res);
					await sleep(
						(Math.min(retryAfter, 5.0) + randomFloat(0.05, 0.3)) * 1000,
					);
					lastExc = new PinterestRateLimited("image host rate limited");
					continue;
				}
				if (res.status !== 200) {
					await cancelBody(res);
					throw new PinterestError(
						`Image download failed with HTTP ${res.status}`,
					);
				}
				let contentType = (res.headers.get("content-type") ?? "")
					.split(";")[0]!
					.trim()
					.toLowerCase();
				if (!contentType) {
					if (cleaned.toLowerCase().endsWith(".png")) contentType = "image/png";
					else if (cleaned.toLowerCase().endsWith(".gif"))
						contentType = "image/gif";
					else if (cleaned.toLowerCase().endsWith(".webp"))
						contentType = "image/webp";
					else contentType = "image/jpeg";
				}
				if (!contentType.startsWith("image/")) {
					await cancelBody(res);
					throw new PinterestError(
						`Unexpected content-type from image host: ${contentType}`,
					);
				}
				const data = Buffer.from(await res.arrayBuffer());
				if (useCache) {
					this.imageCache.set(cleaned, { data, contentType });
					this.imageCacheOrder.push(cleaned);
					while (this.imageCacheOrder.length > this.imageCacheMaxItems) {
						const old = this.imageCacheOrder.shift();
						if (old) this.imageCache.delete(old);
					}
				}
				return { data, contentType };
			} catch (err) {
				lastExc = err;
				if (attempt < 2) {
					await sleep((0.4 * (attempt + 1) + randomFloat(0.0, 0.2)) * 1000);
				}
			}
		}
		if (lastExc instanceof PinterestError) throw lastExc;
		throw new PinterestError(
			`Image download failed: ${lastExc instanceof Error ? lastExc.message : String(lastExc)}`,
		);
	}

	async downloadImage(
		url: string,
		dest?: string,
		options: { size?: string } = {},
	): Promise<{
		path: string;
		bytes: number;
		content_type: string;
		url: string;
	}> {
		if (!url) throw new PinterestValidationError("url is required");
		let target = url.trim();
		if (!PINIMG_RE.test(target)) {
			const info = await this.resolveDirect(target);
			target = info.direct_url || target;
		}
		const targetUrl = this.normalizeImageUrl(
			target,
			options.size ?? "originals",
		);
		const { data, contentType } = await this.fetchImage(targetUrl);
		let destination = dest;
		if (!destination) {
			const ext =
				{
					"image/jpeg": ".jpg",
					"image/png": ".png",
					"image/gif": ".gif",
					"image/webp": ".webp",
				}[contentType] ?? ".jpg";
			const parsed = new URL(targetUrl);
			let name =
				basename(parsed.pathname) ||
				createHash("sha1").update(targetUrl).digest("hex");
			if (!extname(name)) name += ext;
			destination = name;
		}
		if (destination.endsWith("/") || destination.endsWith("\\")) {
			const parsed = new URL(targetUrl);
			destination = join(destination, basename(parsed.pathname) || "image.jpg");
		}
		await mkdir(dirname(destination), { recursive: true });
		await writeFile(destination, data);
		return {
			path: destination,
			bytes: data.length,
			content_type: contentType,
			url: targetUrl,
		};
	}
}

// ---------------------------------------------------------------------------
// Pin normalization
// ---------------------------------------------------------------------------

export function normalizePin(
	pin: Record<string, any>,
	query?: string,
): PinterestPin {
	const imagesRaw =
		pin.images && typeof pin.images === "object"
			? (pin.images as Record<string, any>)
			: {};
	const images: Record<string, string> = {};
	for (const [size, info] of Object.entries(imagesRaw)) {
		if (info && typeof info === "object" && info.url) {
			images[String(size)] = info.url;
		}
	}

	let best: any = null;
	for (const size of ["orig", "736x", "564x", "474x", "236x"]) {
		const info = imagesRaw[size];
		if (info && typeof info === "object" && info.url) {
			best = info;
			break;
		}
	}
	if (!best && Object.keys(images).length > 0) {
		for (const info of Object.values(imagesRaw)) {
			if (info && typeof info === "object" && info.url) {
				best = info;
				break;
			}
		}
	}

	const imageUrl: string | null = best?.url ?? null;
	const width: number | null = best?.width ?? null;
	const height: number | null = best?.height ?? null;

	const videos = pin.videos || null;
	let videoUrl: string | null = null;
	if (videos && typeof videos === "object") {
		const vlist =
			videos.video_list && typeof videos.video_list === "object"
				? videos.video_list
				: {};
		for (const key of [
			"V_H264",
			"V_EXP6",
			"V_720P",
			"V_MAYBE_H264",
			"V_MAYBE_H265",
		] as const) {
			const video = vlist[key];
			if (video && typeof video === "object" && video.url) {
				videoUrl = video.url;
				break;
			}
		}
	}

	const pinnerRaw = pin.pinner;
	const pinner: PinterestPinner | null =
		pinnerRaw && typeof pinnerRaw === "object" && Object.keys(pinnerRaw).length
			? {
					id: pinnerRaw.id ?? null,
					username: pinnerRaw.username ?? null,
					full_name: pinnerRaw.full_name ?? null,
				}
			: null;

	const boardRaw = pin.board;
	const board: PinterestBoard | null =
		boardRaw && typeof boardRaw === "object" && Object.keys(boardRaw).length
			? {
					id: boardRaw.id ?? null,
					name: boardRaw.name ?? null,
					url: boardRaw.url ?? null,
				}
			: null;

	const pinId = pin.id ?? null;
	const pinUrl =
		typeof pinId === "string" && /^\d+$/.test(pinId)
			? `https://www.pinterest.com/pin/${pinId}/`
			: null;

	let link = pin.link ?? null;
	if (typeof link === "string" && link.includes("link_utm")) {
		link = pin.link_utm_applicable_and_replaced || link;
	}

	const title = pin.title || pin.grid_title || pin.seo_alt_text || "";
	const description = pin.description || "";

	const isVideo =
		(videos && typeof videos === "object" && Object.keys(videos).length > 0) ||
		Boolean(pin.is_playable);

	const out: PinterestPin = {
		id: pinId,
		title: typeof title === "string" ? title.trim() : title,
		description:
			typeof description === "string" ? description.trim() : description,
		alt_text: pin.seo_alt_text ?? null,
		image_url: imageUrl,
		direct_url: imageUrl,
		images,
		width,
		height,
		image_signature: pin.image_signature ?? null,
		dominant_color: pin.dominant_color ?? null,
		created_at: pin.created_at ?? null,
		link,
		domain: pin.domain ?? null,
		pin_url: pinUrl,
		is_video: Boolean(isVideo),
		video_url: videoUrl,
		pinner,
		board,
	};
	if (query !== undefined) out.query = query;
	return out;
}

// ---------------------------------------------------------------------------
// Shared default scraper
// ---------------------------------------------------------------------------

let defaultScraper: PinterestScraper | undefined;

export function getPinterestScraper(): PinterestScraper {
	defaultScraper ??= new PinterestScraper();
	return defaultScraper;
}
