/**
 * Credits: The OpenUwU Project
 * Author:  @bre4d777 and collaborators
 * Project: Assistant Chawn
 * github.com/openUwU/assistant-chawn
 */

import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import {
	booleanOption,
	numberOption,
	slashCommand,
	stringOption,
} from "../../discord/builders.js";
import type { BotClient } from "../../discord/client.js";
import { type APIInteraction, MessageFlags } from "../../discord/types.js";
import { MemoryCache } from "../../lib/cache.js";
import { resolveLocale, t } from "../../lib/i18n.js";
import {
	editReply,
	getBooleanOption,
	getFocusedOption,
	getIntegerOption,
	getStringOption,
	respondAutocomplete,
} from "../../lib/interactions.js";
import type { Command } from "../../types/index.js";
import {
	baseContainer,
	errorContainer,
	Separator,
	TextDisplay,
} from "../../utils/components.js";
import { fetchJson, HttpError } from "../../utils/http.js";

export interface CoinEntry {
	id: string;
	symbol: string;
	name: string;
}

interface IndexedCoinEntry extends CoinEntry {
	idLower: string;
	symbolLower: string;
	nameLower: string;
}

let rawCoins: CoinEntry[] = [];
try {
	const coinsPath = join(process.cwd(), "data", "coins.json");
	if (existsSync(coinsPath)) {
		rawCoins = JSON.parse(readFileSync(coinsPath, "utf8")) as CoinEntry[];
	}
} catch {
	rawCoins = [];
}

const coins: IndexedCoinEntry[] = rawCoins.map((c) => ({
	...c,
	idLower: c.id.toLowerCase(),
	symbolLower: c.symbol.toLowerCase(),
	nameLower: c.name.toLowerCase(),
}));

const COIN_BY_ID = new Map<string, CoinEntry>();
const COIN_BY_SYMBOL = new Map<string, CoinEntry>();
const COIN_BY_NAME = new Map<string, CoinEntry>();
for (const c of coins) {
	if (!COIN_BY_ID.has(c.idLower)) COIN_BY_ID.set(c.idLower, c);
	if (!COIN_BY_SYMBOL.has(c.symbolLower)) COIN_BY_SYMBOL.set(c.symbolLower, c);
	if (!COIN_BY_NAME.has(c.nameLower)) COIN_BY_NAME.set(c.nameLower, c);
}

interface CurrencyEntry {
	code: string;
	label: string;
	symbol: string;
}

type CoinGeckoPriceEntry = Record<string, number | undefined>;
type CoinGeckoSimplePriceResponse = Record<string, CoinGeckoPriceEntry>;

interface CoinGeckoSearchResponse {
	coins?: Array<{
		id: string;
		name: string;
		symbol: string;
		market_cap_rank?: number | null;
	}>;
}

const COINGECKO_BASE = "https://api.coingecko.com/api/v3";
const PRICE_CACHE_TTL_MS = 30_000;
const priceCache = new MemoryCache<CoinGeckoPriceEntry>(60_000);

const SUPPORTED_CURRENCIES: CurrencyEntry[] = [
	{ code: "usd", label: "USD — US Dollar ($)", symbol: "$" },
	{ code: "eur", label: "EUR — Euro (€)", symbol: "€" },
	{ code: "gbp", label: "GBP — British Pound (£)", symbol: "£" },
	{ code: "inr", label: "INR — Indian Rupee (₹)", symbol: "₹" },
	{ code: "jpy", label: "JPY — Japanese Yen (¥)", symbol: "¥" },
	{ code: "cad", label: "CAD — Canadian Dollar (CA$)", symbol: "CA$" },
	{ code: "aud", label: "AUD — Australian Dollar (A$)", symbol: "A$" },
	{ code: "chf", label: "CHF — Swiss Franc (CHF)", symbol: "CHF " },
	{ code: "cny", label: "CNY — Chinese Yuan (¥)", symbol: "¥" },
	{ code: "krw", label: "KRW — South Korean Won (₩)", symbol: "₩" },
	{ code: "brl", label: "BRL — Brazilian Real (R$)", symbol: "R$" },
	{ code: "sgd", label: "SGD — Singapore Dollar (S$)", symbol: "S$" },
	{ code: "aed", label: "AED — UAE Dirham (AED)", symbol: "AED " },
	{ code: "hkd", label: "HKD — Hong Kong Dollar (HK$)", symbol: "HK$" },
	{ code: "nzd", label: "NZD — New Zealand Dollar (NZ$)", symbol: "NZ$" },
	{ code: "sek", label: "SEK — Swedish Krona (kr)", symbol: "kr " },
	{ code: "nok", label: "NOK — Norwegian Krone (kr)", symbol: "kr " },
	{ code: "pln", label: "PLN — Polish Złoty (zł)", symbol: "zł" },
	{ code: "try", label: "TRY — Turkish Lira (₺)", symbol: "₺" },
	{ code: "mxn", label: "MXN — Mexican Peso (MX$)", symbol: "MX$" },
	{ code: "idr", label: "IDR — Indonesian Rupiah (Rp)", symbol: "Rp " },
	{ code: "php", label: "PHP — Philippine Peso (₱)", symbol: "₱" },
	{ code: "vnd", label: "VND — Vietnamese Dong (₫)", symbol: "₫" },
	{ code: "thb", label: "THB — Thai Baht (฿)", symbol: "฿" },
	{ code: "zar", label: "ZAR — South African Rand (R)", symbol: "R " },
	{ code: "rub", label: "RUB — Russian Ruble (₽)", symbol: "₽" },
	{ code: "btc", label: "BTC — Bitcoin (₿)", symbol: "₿" },
	{ code: "eth", label: "ETH — Ethereum (Ξ)", symbol: "Ξ" },
	{ code: "sol", label: "SOL — Solana (SOL)", symbol: "SOL " },
];

const CURRENCY_MAP = new Map<string, CurrencyEntry>(
	SUPPORTED_CURRENCIES.map((c) => [c.code, c]),
);

function formatNumberSmart(value: number, maxSubDecimals = 8): string {
	if (!Number.isFinite(value)) return "0.00";
	if (value === 0) return "0.00";

	const abs = Math.abs(value);
	if (abs >= 1) {
		return value.toLocaleString("en-US", {
			minimumFractionDigits: 2,
			maximumFractionDigits: 2,
		});
	}

	const leadingZeros = Math.max(0, Math.floor(-Math.log10(abs)));
	const decimals = Math.min(maxSubDecimals, Math.max(4, leadingZeros + 4));
	const fixed = value.toFixed(decimals);
	return fixed.replace(/(\.\d{2,}?)0+$/, "$1");
}

function formatCoinAmount(value: number): string {
	if (!Number.isFinite(value) || value === 0) return "0";
	const abs = Math.abs(value);
	if (abs >= 1) {
		return value.toLocaleString("en-US", {
			minimumFractionDigits: 0,
			maximumFractionDigits: 6,
		});
	}
	return formatNumberSmart(value, 8);
}

function formatCurrencyValue(value: number, currencyCode: string): string {
	const code = currencyCode.toLowerCase();
	const entry = CURRENCY_MAP.get(code);
	const formatted = formatNumberSmart(value);
	if (entry) {
		return `${entry.symbol}${formatted}`;
	}
	return `${formatted} ${code.toUpperCase()}`;
}

function formatCompactCurrency(value: number, currencyCode: string): string {
	const abs = Math.abs(value);
	const entry = CURRENCY_MAP.get(currencyCode.toLowerCase());
	const prefix = entry ? entry.symbol : "";
	const suffix = entry ? "" : ` ${currencyCode.toUpperCase()}`;

	if (abs >= 1e12) return `${prefix}${(value / 1e12).toFixed(2)}T${suffix}`;
	if (abs >= 1e9) return `${prefix}${(value / 1e9).toFixed(2)}B${suffix}`;
	if (abs >= 1e6) return `${prefix}${(value / 1e6).toFixed(2)}M${suffix}`;
	if (abs >= 1e3) return `${prefix}${(value / 1e3).toFixed(2)}K${suffix}`;
	return `${prefix}${formatNumberSmart(value)}${suffix}`;
}

function formatChangePercent(change: number | undefined): string {
	if (change === undefined || !Number.isFinite(change)) return "N/A";
	const sign = change >= 0 ? "+" : "";
	return `${sign}${change.toFixed(2)}%`;
}

function matchCoinsForAutocomplete(query: string): CoinEntry[] {
	if (!query) return coins.slice(0, 25);

	const exactSymbol: CoinEntry[] = [];
	const exactOther: CoinEntry[] = [];
	const prefixMatch: CoinEntry[] = [];
	const substringMatch: CoinEntry[] = [];

	for (const coin of coins) {
		const sym = coin.symbolLower;
		const name = coin.nameLower;
		const id = coin.idLower;

		if (sym === query) {
			exactSymbol.push(coin);
			if (exactSymbol.length >= 25) break;
		} else if (id === query || name === query) {
			if (exactOther.length < 25) exactOther.push(coin);
		} else if (
			sym.startsWith(query) ||
			name.startsWith(query) ||
			id.startsWith(query)
		) {
			if (prefixMatch.length < 25) prefixMatch.push(coin);
		} else if (
			sym.includes(query) ||
			name.includes(query) ||
			id.includes(query)
		) {
			if (substringMatch.length < 25) substringMatch.push(coin);
		}
	}

	return [
		...exactSymbol,
		...exactOther,
		...prefixMatch,
		...substringMatch,
	].slice(0, 25);
}

function matchCurrenciesForAutocomplete(query: string): CurrencyEntry[] {
	if (!query) return SUPPORTED_CURRENCIES.slice(0, 25);

	const exact: CurrencyEntry[] = [];
	const prefix: CurrencyEntry[] = [];
	const substring: CurrencyEntry[] = [];

	for (const curr of SUPPORTED_CURRENCIES) {
		const code = curr.code;
		const label = curr.label.toLowerCase();

		if (code === query) {
			exact.push(curr);
		} else if (code.startsWith(query) || label.startsWith(query)) {
			prefix.push(curr);
		} else if (code.includes(query) || label.includes(query)) {
			substring.push(curr);
		}
	}

	return [...exact, ...prefix, ...substring].slice(0, 25);
}

async function resolveCoin(input: string): Promise<CoinEntry | null> {
	const q = input.trim().toLowerCase();
	if (!q) return null;

	const local =
		COIN_BY_ID.get(q) ?? COIN_BY_SYMBOL.get(q) ?? COIN_BY_NAME.get(q);
	if (local) return local;

	const searchUrl = `${COINGECKO_BASE}/search?query=${encodeURIComponent(input.trim())}`;
	const data = await fetchJson<CoinGeckoSearchResponse>(searchUrl, {}, 10_000);
	const top = data?.coins?.[0];
	if (
		!top ||
		typeof top.id !== "string" ||
		typeof top.name !== "string" ||
		typeof top.symbol !== "string"
	) {
		return null;
	}

	const id = top.id.trim();
	const name = top.name.trim().slice(0, 100);
	const symbol = top.symbol.trim().slice(0, 30).toUpperCase();
	if (!id || !name || !symbol) {
		return null;
	}

	return {
		id,
		symbol,
		name,
	};
}

async function fetchCoinPrice(
	coinId: string,
	currency: string,
): Promise<CoinGeckoPriceEntry | null> {
	const vsCurrencies = currency === "usd" ? "usd" : `usd,${currency}`;
	const cacheKey = `${coinId}:${vsCurrencies}`;
	const cached = priceCache.get(cacheKey);
	if (cached) return cached;

	const url = `${COINGECKO_BASE}/simple/price?ids=${encodeURIComponent(coinId)}&vs_currencies=${encodeURIComponent(vsCurrencies)}&include_24hr_change=true&include_market_cap=true&include_24hr_vol=true`;
	const data = await fetchJson<CoinGeckoSimplePriceResponse>(url, {}, 10_000);
	const entry = data?.[coinId];
	if (!entry || typeof entry !== "object") return null;

	priceCache.set(cacheKey, entry, PRICE_CACHE_TTL_MS);
	return entry;
}

const command: Command = {
	data: slashCommand(
		["crypto", "price"],
		"Check live crypto prices in $, convert currencies, and calculate amounts.",
		[
			stringOption(
				"coin",
				"Coin name or ticker code (e.g. BTC, Bitcoin)",
				true,
				{ autocomplete: true },
			),
			stringOption(
				"currency",
				"Target currency to convert to (default: USD)",
				false,
				{ autocomplete: true },
			),
			numberOption("amount", "Amount to calculate (default: 1)", false, {
				minValue: 0,
			}),
			booleanOption(
				"invert",
				"Calculate coin amount from currency/USD amount instead",
				false,
			),
		],
	),
	cooldown: 15_000,

	autocomplete: async (interaction: APIInteraction, client: BotClient) => {
		const focused = getFocusedOption(interaction);
		const query = (focused?.value ?? "").trim().toLowerCase();

		if (focused?.name === "currency") {
			const choices = matchCurrenciesForAutocomplete(query).map((curr) => ({
				name: curr.label,
				value: curr.code,
			}));
			await respondAutocomplete(interaction, client, choices);
			return;
		}

		const choices = matchCoinsForAutocomplete(query)
			.filter((coin) => coin.id && coin.id.length <= 100)
			.map((coin) => ({
				name: (`${coin.name} (${coin.symbol})`.trim() || coin.id).slice(0, 100),
				value: coin.id,
			}));
		await respondAutocomplete(interaction, client, choices);
	},

	execute: async (interaction: APIInteraction, client: BotClient) => {
		const locale = resolveLocale(interaction);
		const coinInput = (getStringOption(interaction, "coin") ?? "").trim();
		const currencyInput =
			(getStringOption(interaction, "currency") ?? "usd")
				.trim()
				.toLowerCase() || "usd";
		const rawAmount = getIntegerOption(interaction, "amount");
		const amount =
			rawAmount !== null && Number.isFinite(rawAmount) && rawAmount >= 0
				? rawAmount
				: null;
		const invert = getBooleanOption(interaction, "invert") ?? false;

		if (!coinInput) {
			await editReply(interaction, client, {
				components: [
					errorContainer(t(locale, "crypto.price.emptyCoin"), locale),
				],
				flags: MessageFlags.IsComponentsV2,
			});
			return;
		}

		if (!/^[a-z0-9-]{1,20}$/.test(currencyInput)) {
			await editReply(interaction, client, {
				components: [
					errorContainer(
						t(locale, "crypto.price.unsupportedCurrency", {
							currency: currencyInput.slice(0, 100).toUpperCase(),
						}),
						locale,
					),
				],
				flags: MessageFlags.IsComponentsV2,
			});
			return;
		}

		let coin: CoinEntry | null;
		let priceEntry: CoinGeckoPriceEntry | null;

		try {
			coin = await resolveCoin(coinInput);
			if (!coin) {
				await editReply(interaction, client, {
					components: [
						errorContainer(
							t(locale, "crypto.price.notFound", {
								coin: coinInput.slice(0, 100),
							}),
							locale,
						),
					],
					flags: MessageFlags.IsComponentsV2,
				});
				return;
			}

			priceEntry = await fetchCoinPrice(coin.id, currencyInput);
		} catch (err) {
			const message =
				err instanceof HttpError && err.status === 429
					? t(locale, "crypto.price.rateLimit")
					: t(locale, "crypto.price.fetchFailed");
			await editReply(interaction, client, {
				components: [errorContainer(message, locale)],
				flags: MessageFlags.IsComponentsV2,
			});
			return;
		}

		const usdPrice = priceEntry?.usd;
		if (typeof usdPrice !== "number" || !Number.isFinite(usdPrice)) {
			await editReply(interaction, client, {
				components: [
					errorContainer(
						t(locale, "crypto.price.noPriceData", {
							name: coin.name,
							symbol: coin.symbol,
						}),
						locale,
					),
				],
				flags: MessageFlags.IsComponentsV2,
			});
			return;
		}

		const targetPrice = priceEntry?.[currencyInput];
		if (
			currencyInput !== "usd" &&
			(typeof targetPrice !== "number" || !Number.isFinite(targetPrice))
		) {
			await editReply(interaction, client, {
				components: [
					errorContainer(
						t(locale, "crypto.price.unsupportedCurrency", {
							currency: currencyInput.slice(0, 100).toUpperCase(),
						}),
						locale,
					),
				],
				flags: MessageFlags.IsComponentsV2,
			});
			return;
		}

		const usdChange = priceEntry?.usd_24h_change;
		const targetChange = priceEntry?.[`${currencyInput}_24h_change`];
		const marketCap = priceEntry?.usd_market_cap;
		const vol24h = priceEntry?.usd_24h_vol;

		const lines: string[] = [];
		lines.push(
			`**${t(locale, "crypto.price.usdPrice")}:** $${formatNumberSmart(usdPrice)} (${formatChangePercent(usdChange)} 24h)`,
		);

		if (currencyInput !== "usd" && targetPrice !== undefined) {
			const changePart =
				targetChange !== undefined
					? ` (${formatChangePercent(targetChange)} 24h)`
					: "";
			lines.push(
				`**${t(locale, "crypto.price.currencyPrice", { currency: currencyInput.toUpperCase() })}:** ${formatCurrencyValue(targetPrice, currencyInput)}${changePart}`,
			);
		}

		const effectiveAmount = amount ?? 1;
		const calcCurrency = currencyInput;
		const calcUnitPrice =
			calcCurrency === "usd" ? usdPrice : (targetPrice ?? usdPrice);

		if (amount !== null) {
			const calcLabel = t(locale, "crypto.price.calculator");
			if (invert) {
				const coinUnits =
					calcUnitPrice > 0 ? effectiveAmount / calcUnitPrice : 0;
				lines.push(
					`**${calcLabel}:** ${formatCurrencyValue(effectiveAmount, calcCurrency)} = **${formatCoinAmount(coinUnits)} ${coin.symbol}**`,
				);
			} else {
				const usdTotal = effectiveAmount * usdPrice;
				const targetTotal = effectiveAmount * calcUnitPrice;
				if (calcCurrency !== "usd") {
					lines.push(
						`**${calcLabel}:** ${formatCoinAmount(effectiveAmount)} ${coin.symbol} = **${formatCurrencyValue(usdTotal, "usd")}** (**${formatCurrencyValue(targetTotal, calcCurrency)}**)`,
					);
				} else {
					lines.push(
						`**${calcLabel}:** ${formatCoinAmount(effectiveAmount)} ${coin.symbol} = **${formatCurrencyValue(usdTotal, "usd")}**`,
					);
				}
			}
		}

		const statsParts: string[] = [];
		if (
			marketCap !== undefined &&
			Number.isFinite(marketCap) &&
			marketCap > 0
		) {
			statsParts.push(
				`**${t(locale, "crypto.price.marketCap")}:** ${formatCompactCurrency(marketCap, "usd")}`,
			);
		}
		if (vol24h !== undefined && Number.isFinite(vol24h) && vol24h > 0) {
			statsParts.push(
				`**${t(locale, "crypto.price.volume24h")}:** ${formatCompactCurrency(vol24h, "usd")}`,
			);
		}

		const components = [
			TextDisplay(
				`**${coin.name.slice(0, 100)} (${coin.symbol.slice(0, 30)})**`,
			),
			Separator(),
			TextDisplay(lines.join("\n")),
		];

		if (statsParts.length > 0) {
			components.push(TextDisplay(statsParts.join("  •  ")));
		}

		components.push(TextDisplay(`-# ${t(locale, "crypto.price.poweredBy")}`));

		await editReply(interaction, client, {
			components: [baseContainer(components)],
			flags: MessageFlags.IsComponentsV2,
		});
	},
};

export default command;
