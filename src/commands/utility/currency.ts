/**
 * Credits: The OpenUwU Project
 * Author:  @bre4d777 and collaborators
 * Project: Assistant Chawn
 * github.com/openUwU/assistant-chawn
 */

import {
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

interface CurrencyInfo {
	code: string;
	name: string;
}

interface ExchangeRateResponse {
	result: string;
	base_code?: string;
	rates?: Record<string, number>;
	time_last_update_utc?: string;
	"error-type"?: string;
}

const API_BASE = "https://open.er-api.com/v6/latest";
const RATE_CACHE_TTL_MS = 10 * 60 * 1000;
const rateCache = new MemoryCache<Record<string, number>>(60_000);

const CURRENCIES: CurrencyInfo[] = [
	{ code: "USD", name: "US Dollar" },
	{ code: "EUR", name: "Euro" },
	{ code: "GBP", name: "British Pound" },
	{ code: "INR", name: "Indian Rupee" },
	{ code: "JPY", name: "Japanese Yen" },
	{ code: "CAD", name: "Canadian Dollar" },
	{ code: "AUD", name: "Australian Dollar" },
	{ code: "CHF", name: "Swiss Franc" },
	{ code: "CNY", name: "Chinese Yuan" },
	{ code: "KRW", name: "South Korean Won" },
	{ code: "BRL", name: "Brazilian Real" },
	{ code: "SGD", name: "Singapore Dollar" },
	{ code: "AED", name: "UAE Dirham" },
	{ code: "HKD", name: "Hong Kong Dollar" },
	{ code: "NZD", name: "New Zealand Dollar" },
	{ code: "SEK", name: "Swedish Krona" },
	{ code: "NOK", name: "Norwegian Krone" },
	{ code: "DKK", name: "Danish Krone" },
	{ code: "PLN", name: "Polish Złoty" },
	{ code: "TRY", name: "Turkish Lira" },
	{ code: "MXN", name: "Mexican Peso" },
	{ code: "IDR", name: "Indonesian Rupiah" },
	{ code: "PHP", name: "Philippine Peso" },
	{ code: "VND", name: "Vietnamese Dong" },
	{ code: "THB", name: "Thai Baht" },
	{ code: "ZAR", name: "South African Rand" },
	{ code: "RUB", name: "Russian Ruble" },
	{ code: "SAR", name: "Saudi Riyal" },
	{ code: "QAR", name: "Qatari Riyal" },
	{ code: "MYR", name: "Malaysian Ringgit" },
	{ code: "TWD", name: "New Taiwan Dollar" },
	{ code: "PKR", name: "Pakistani Rupee" },
	{ code: "BDT", name: "Bangladeshi Taka" },
	{ code: "NGN", name: "Nigerian Naira" },
	{ code: "EGP", name: "Egyptian Pound" },
];

const CURRENCY_BY_CODE = new Map<string, CurrencyInfo>(
	CURRENCIES.map((c) => [c.code, c]),
);

function resolveCurrencyCode(raw: string): string | null {
	const trimmed = raw.trim();
	if (!trimmed) return null;

	const upper = trimmed.toUpperCase();
	if (CURRENCY_BY_CODE.has(upper)) {
		return upper;
	}

	const lower = trimmed.toLowerCase();
	const byName = CURRENCIES.find((c) => c.name.toLowerCase() === lower);
	if (byName) {
		return byName.code;
	}

	const byPartial = CURRENCIES.find((c) =>
		c.name.toLowerCase().includes(lower),
	);
	if (byPartial) {
		return byPartial.code;
	}

	if (/^[A-Z]{3}$/.test(upper)) {
		return upper;
	}

	return null;
}

function matchCurrencies(query: string): CurrencyInfo[] {
	if (!query) {
		return CURRENCIES.slice(0, 25);
	}

	const normalized = query.trim().toLowerCase();
	const exactOrPrefix: CurrencyInfo[] = [];
	const partial: CurrencyInfo[] = [];

	for (const currency of CURRENCIES) {
		const codeLower = currency.code.toLowerCase();
		const nameLower = currency.name.toLowerCase();

		if (codeLower.startsWith(normalized) || nameLower.startsWith(normalized)) {
			exactOrPrefix.push(currency);
		} else if (
			codeLower.includes(normalized) ||
			nameLower.includes(normalized)
		) {
			partial.push(currency);
		}
	}

	return [...exactOrPrefix, ...partial].slice(0, 25);
}

function formatConvertedAmount(value: number): string {
	if (!Number.isFinite(value) || value === 0) return "0.00";

	const abs = Math.abs(value);
	if (abs >= 1) {
		return value.toLocaleString("en-US", {
			minimumFractionDigits: 2,
			maximumFractionDigits: 2,
		});
	}

	const leadingZeros = Math.max(0, Math.floor(-Math.log10(abs)));
	const decimals = Math.min(8, Math.max(4, leadingZeros + 4));
	return value.toFixed(decimals).replace(/(\.\d{2,}?)0+$/, "$1");
}

async function fetchRates(fromCode: string): Promise<Record<string, number>> {
	const cached = rateCache.get(fromCode);
	if (cached) {
		return cached;
	}

	const url = `${API_BASE}/${encodeURIComponent(fromCode)}`;
	const response = await fetch(url, {
		signal: AbortSignal.timeout(10_000),
	});

	if (!response.ok) {
		await response.body?.cancel().catch(() => {});
		throw new Error(`HTTP ${response.status}`);
	}

	const data = (await response.json()) as ExchangeRateResponse;
	if (
		!data ||
		data.result !== "success" ||
		!data.rates ||
		typeof data.rates !== "object"
	) {
		throw new Error(data?.["error-type"] ?? "Invalid API response");
	}

	rateCache.set(fromCode, data.rates, RATE_CACHE_TTL_MS);
	return data.rates;
}

const command: Command = {
	data: slashCommand(
		["utility", "currency"],
		"Convert between world currencies.",
		[
			numberOption("amount", "Amount to convert", true, { minValue: 0 }),
			stringOption("from", "Source currency code or name (e.g. USD)", true, {
				autocomplete: true,
			}),
			stringOption("to", "Target currency code or name (e.g. INR)", true, {
				autocomplete: true,
			}),
		],
	),
	cooldown: 10_000,

	autocomplete: async (interaction: APIInteraction, client: BotClient) => {
		const focused = getFocusedOption(interaction);
		if (!focused || (focused.name !== "from" && focused.name !== "to")) {
			await respondAutocomplete(interaction, client, []);
			return;
		}

		const choices = matchCurrencies(focused.value).map((c) => ({
			name: `${c.code} — ${c.name}`.slice(0, 100),
			value: c.code,
		}));

		await respondAutocomplete(interaction, client, choices);
	},

	execute: async (interaction: APIInteraction, client: BotClient) => {
		const locale = resolveLocale(interaction);
		const amount = getIntegerOption(interaction, "amount");
		const fromRaw = getStringOption(interaction, "from") ?? "";
		const toRaw = getStringOption(interaction, "to") ?? "";

		if (amount === null || !Number.isFinite(amount) || amount < 0) {
			await editReply(interaction, client, {
				components: [
					errorContainer(t(locale, "utility.currency.invalidAmount"), locale),
				],
				flags: MessageFlags.IsComponentsV2,
			});
			return;
		}

		const fromCode = resolveCurrencyCode(fromRaw);
		if (!fromCode) {
			await editReply(interaction, client, {
				components: [
					errorContainer(
						t(locale, "utility.currency.unknownFrom", {
							currency: fromRaw.trim().slice(0, 100),
						}),
						locale,
					),
				],
				flags: MessageFlags.IsComponentsV2,
			});
			return;
		}

		const toCode = resolveCurrencyCode(toRaw);
		if (!toCode) {
			await editReply(interaction, client, {
				components: [
					errorContainer(
						t(locale, "utility.currency.unknownTo", {
							currency: toRaw.trim().slice(0, 100),
						}),
						locale,
					),
				],
				flags: MessageFlags.IsComponentsV2,
			});
			return;
		}

		let rates: Record<string, number>;
		try {
			rates = await fetchRates(fromCode);
		} catch {
			await editReply(interaction, client, {
				components: [
					errorContainer(
						t(locale, "utility.currency.fetchError", { code: fromCode }),
						locale,
					),
				],
				flags: MessageFlags.IsComponentsV2,
			});
			return;
		}

		const rate = rates[toCode];
		if (typeof rate !== "number" || !Number.isFinite(rate)) {
			await editReply(interaction, client, {
				components: [
					errorContainer(
						t(locale, "utility.currency.unsupportedTarget", { code: toCode }),
						locale,
					),
				],
				flags: MessageFlags.IsComponentsV2,
			});
			return;
		}

		const result = amount * rate;
		if (!Number.isFinite(result)) {
			await editReply(interaction, client, {
				components: [
					errorContainer(t(locale, "utility.currency.invalidAmount"), locale),
				],
				flags: MessageFlags.IsComponentsV2,
			});
			return;
		}
		const formattedResult = formatConvertedAmount(result);
		const fromName = CURRENCY_BY_CODE.get(fromCode)?.name;
		const toName = CURRENCY_BY_CODE.get(toCode)?.name;

		const subtitle =
			fromName && toName
				? `-# ${fromName} → ${toName}`
				: `-# ${fromCode} → ${toCode}`;

		await editReply(interaction, client, {
			components: [
				baseContainer([
					TextDisplay(`**${t(locale, "utility.currency.title")}**`),
					Separator(),
					TextDisplay(
						`**${amount} ${fromCode} = ${formattedResult} ${toCode}**\n1 ${fromCode} = ${rate} ${toCode}`,
					),
					TextDisplay(subtitle),
				]),
			],
			flags: MessageFlags.IsComponentsV2,
		});
	},
};

export default command;
