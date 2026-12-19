/**
 * Credits: The OpenUwU Project
 * Author:  @bre4d777 and collaborators
 * Project: Assistant Chawn
 * github.com/openUwU/assistant-chawn
 */

import { slashCommand, stringOption } from "../../discord/builders.js";
import { MessageFlags } from "../../discord/types.js";
import { MemoryCache } from "../../lib/cache.js";
import { resolveLocale, t } from "../../lib/i18n.js";
import { editReply, getStringOption } from "../../lib/interactions.js";
import type { Command } from "../../types/index.js";
import {
	baseContainer,
	errorContainer,
	Separator,
	TextDisplay,
} from "../../utils/components.js";

type ChainId =
	| "SUI"
	| "ETH"
	| "BTC"
	| "LTC"
	| "DOGE"
	| "BCH"
	| "ADA"
	| "TRX"
	| "XRP"
	| "TON"
	| "XLM"
	| "SOL";

interface ChainMeta {
	id: ChainId;
	name: string;
	symbol: string;
	coingeckoId: string;
}

interface WalletResult {
	chain: ChainMeta;
	address: string;
	balance: number;
	note?: string;
}

const REQUEST_TIMEOUT_MS = 10_000;
const PRICE_CACHE_TTL_MS = 30_000;

const priceCache = new MemoryCache<number>(60_000);

const CHAINS: Record<ChainId, ChainMeta> = {
	SUI: { id: "SUI", name: "Sui", symbol: "SUI", coingeckoId: "sui" },
	ETH: { id: "ETH", name: "Ethereum", symbol: "ETH", coingeckoId: "ethereum" },
	BTC: { id: "BTC", name: "Bitcoin", symbol: "BTC", coingeckoId: "bitcoin" },
	LTC: { id: "LTC", name: "Litecoin", symbol: "LTC", coingeckoId: "litecoin" },
	DOGE: {
		id: "DOGE",
		name: "Dogecoin",
		symbol: "DOGE",
		coingeckoId: "dogecoin",
	},
	BCH: {
		id: "BCH",
		name: "Bitcoin Cash",
		symbol: "BCH",
		coingeckoId: "bitcoin-cash",
	},
	ADA: { id: "ADA", name: "Cardano", symbol: "ADA", coingeckoId: "cardano" },
	TRX: { id: "TRX", name: "TRON", symbol: "TRX", coingeckoId: "tron" },
	XRP: { id: "XRP", name: "XRP Ledger", symbol: "XRP", coingeckoId: "ripple" },
	TON: {
		id: "TON",
		name: "TON",
		symbol: "TON",
		coingeckoId: "the-open-network",
	},
	XLM: { id: "XLM", name: "Stellar", symbol: "XLM", coingeckoId: "stellar" },
	SOL: { id: "SOL", name: "Solana", symbol: "SOL", coingeckoId: "solana" },
};

async function fetchJson<T>(url: string, init: RequestInit = {}): Promise<T> {
	const res = await fetch(url, {
		...init,
		signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
	});
	if (!res.ok) {
		await res.body?.cancel().catch(() => {});
		throw new Error(`HTTP ${res.status} from ${url}`);
	}
	return (await res.json()) as T;
}

async function postJsonRpc<T>(
	url: string,
	method: string,
	params: unknown[],
): Promise<T> {
	return fetchJson<T>(url, {
		method: "POST",
		headers: { "Content-Type": "application/json" },
		body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
	});
}

async function getUsdPrice(coingeckoId: string): Promise<number | null> {
	const cached = priceCache.get(coingeckoId);
	if (cached !== undefined) {
		return cached;
	}

	try {
		const data = await fetchJson<Record<string, { usd?: number }>>(
			`https://api.coingecko.com/api/v3/simple/price?ids=${encodeURIComponent(coingeckoId)}&vs_currencies=usd`,
		);
		const price = data[coingeckoId]?.usd;
		if (typeof price === "number" && Number.isFinite(price)) {
			priceCache.set(coingeckoId, price, PRICE_CACHE_TTL_MS);
			return price;
		}
	} catch {
		// ignore
	}

	return null;
}

function detectChain(address: string): ChainId | null {
	if (/^0x[a-fA-F0-9]{64}$/.test(address)) return "SUI";
	if (/^0x[a-fA-F0-9]{40}$/.test(address)) return "ETH";
	if (
		/^bc1[a-zA-HJ-NP-Z0-9]{25,87}$/i.test(address) ||
		/^[13][a-km-zA-HJ-NP-Z1-9]{25,34}$/.test(address)
	) {
		return "BTC";
	}
	if (
		/^ltc1[a-zA-HJ-NP-Z0-9]{25,87}$/i.test(address) ||
		/^[LM][a-km-zA-HJ-NP-Z1-9]{26,33}$/.test(address)
	) {
		return "LTC";
	}
	if (/^D[a-km-zA-HJ-NP-Z1-9]{25,34}$/.test(address)) return "DOGE";
	if (/^(bitcoincash:)?[qp][a-z0-9]{41}$/i.test(address)) return "BCH";
	if (/^addr1[a-z0-9]{50,110}$/.test(address)) return "ADA";
	if (/^T[a-km-zA-HJ-NP-Z1-9]{33}$/.test(address)) return "TRX";
	if (/^r[a-km-zA-HJ-NP-Z1-9]{24,34}$/.test(address)) return "XRP";
	if (/^(EQ|UQ)[A-Za-z0-9_-]{46}$/.test(address)) return "TON";
	if (/^G[A-Z2-7]{55}$/.test(address)) return "XLM";
	if (/^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(address)) return "SOL";
	return null;
}

function bigIntUnitsToNumber(raw: string | bigint, decimals: number): number {
	try {
		const value = typeof raw === "bigint" ? raw : BigInt(raw);
		if (value <= 0n) return 0;
		const divisor = 10n ** BigInt(decimals);
		const whole = value / divisor;
		const frac = value % divisor;
		const fracStr = frac.toString().padStart(decimals, "0").slice(0, 8);
		const num = Number(`${whole.toString()}.${fracStr}`);
		return Number.isFinite(num) ? num : 0;
	} catch {
		return 0;
	}
}

function formatCoin(amount: number, symbol: string): string {
	if (!Number.isFinite(amount) || amount === 0) return `0 ${symbol}`;
	const fixed = amount < 0.0001 ? amount.toFixed(8) : amount.toFixed(6);
	const trimmed = fixed.replace(/\.?0+$/, "");
	return `${trimmed} ${symbol}`;
}

const USD_FMT_STANDARD = new Intl.NumberFormat("en-US", {
	style: "currency",
	currency: "USD",
	minimumFractionDigits: 2,
	maximumFractionDigits: 2,
});

const USD_FMT_MICRO = new Intl.NumberFormat("en-US", {
	style: "currency",
	currency: "USD",
	minimumFractionDigits: 2,
	maximumFractionDigits: 6,
});

function formatUsd(amount: number): string {
	const safe = Number.isFinite(amount) ? amount : 0;
	return (safe > 0 && safe < 1 ? USD_FMT_MICRO : USD_FMT_STANDARD).format(safe);
}

async function fetchSuiWallet(address: string): Promise<WalletResult> {
	const rpc = "https://fullnode.mainnet.sui.io:443";
	const balRes = await postJsonRpc<{ result?: { totalBalance?: string } }>(
		rpc,
		"suix_getBalance",
		[address],
	);

	const balance = balRes.result?.totalBalance
		? bigIntUnitsToNumber(balRes.result.totalBalance, 9)
		: 0;

	return { chain: CHAINS.SUI, address, balance };
}

async function fetchEthWallet(address: string): Promise<WalletResult> {
	const balRes = await postJsonRpc<{ result?: string }>(
		"https://ethereum-rpc.publicnode.com",
		"eth_getBalance",
		[address, "latest"],
	);

	const balance = balRes.result
		? bigIntUnitsToNumber(BigInt(balRes.result), 18)
		: 0;

	return { chain: CHAINS.ETH, address, balance };
}

async function fetchMempoolWallet(
	address: string,
	chain: ChainMeta,
	baseUrl: string,
): Promise<WalletResult> {
	const info = await fetchJson<{
		chain_stats?: {
			funded_txo_sum: number;
			spent_txo_sum: number;
		};
		mempool_stats?: {
			funded_txo_sum: number;
			spent_txo_sum: number;
		};
	}>(`${baseUrl}/address/${encodeURIComponent(address)}`);

	const confirmedSats =
		(info.chain_stats?.funded_txo_sum ?? 0) -
		(info.chain_stats?.spent_txo_sum ?? 0);
	const mempoolSats =
		(info.mempool_stats?.funded_txo_sum ?? 0) -
		(info.mempool_stats?.spent_txo_sum ?? 0);
	const rawBalance = (confirmedSats + mempoolSats) / 1e8;
	const balance = Number.isFinite(rawBalance) ? rawBalance : 0;

	return { chain, address, balance };
}

async function fetchDogeWallet(address: string): Promise<WalletResult> {
	const data = await fetchJson<{
		final_balance?: number;
	}>(
		`https://api.blockcypher.com/v1/doge/main/addrs/${encodeURIComponent(address)}`,
	);

	const rawBalance =
		typeof data.final_balance === "number" &&
		Number.isFinite(data.final_balance)
			? data.final_balance / 1e8
			: 0;
	const balance = rawBalance;

	return {
		chain: CHAINS.DOGE,
		address,
		balance,
	};
}

async function fetchBchWallet(address: string): Promise<WalletResult> {
	const cleanAddr = address.replace(/^bitcoincash:/i, "");
	const res = await fetchJson<{
		data?: Record<
			string,
			{
				address?: { balance?: number };
			}
		>;
	}>(
		`https://api.blockchair.com/bitcoin-cash/dashboards/address/${encodeURIComponent(cleanAddr)}`,
	);

	const entry = res.data ? Object.values(res.data)[0] : undefined;
	const rawBal = entry?.address?.balance;
	const balance =
		typeof rawBal === "number" && Number.isFinite(rawBal) ? rawBal / 1e8 : 0;

	return {
		chain: CHAINS.BCH,
		address,
		balance,
	};
}

async function fetchAdaWallet(address: string): Promise<WalletResult> {
	const infoList = await fetchJson<Array<{ balance?: string }>>(
		"https://api.koios.rest/api/v1/address_info",
		{
			method: "POST",
			headers: { "Content-Type": "application/json" },
			body: JSON.stringify({ _addresses: [address] }),
		},
	);

	const lovelace = Array.isArray(infoList)
		? (infoList[0]?.balance ?? "0")
		: "0";
	const balance = bigIntUnitsToNumber(lovelace, 6);

	return { chain: CHAINS.ADA, address, balance };
}

async function fetchTrxWallet(address: string): Promise<WalletResult> {
	const accRes = await fetchJson<{ data?: Array<{ balance?: number }> }>(
		`https://api.trongrid.io/v1/accounts/${encodeURIComponent(address)}`,
	);

	const account = accRes.data?.[0];
	const rawBal = account?.balance;
	const balance =
		typeof rawBal === "number" && Number.isFinite(rawBal) ? rawBal / 1e6 : 0;

	return {
		chain: CHAINS.TRX,
		address,
		balance,
		note: account ? undefined : "crypto.wallet.trxUnactivated",
	};
}

async function fetchXrpWallet(address: string): Promise<WalletResult> {
	const infoRes = await fetchJson<{
		result?: {
			account_data?: { Balance?: string };
			error?: string;
		};
	}>("https://s1.ripple.com:51234/", {
		method: "POST",
		headers: { "Content-Type": "application/json" },
		body: JSON.stringify({
			method: "account_info",
			params: [{ account: address, ledger_index: "validated" }],
		}),
	});

	const isNotFound = infoRes.result?.error === "actNotFound";
	const drops = infoRes.result?.account_data?.Balance ?? "0";
	const balance = bigIntUnitsToNumber(drops, 6);

	return {
		chain: CHAINS.XRP,
		address,
		balance,
		note: isNotFound ? "crypto.wallet.xrpUnactivated" : undefined,
	};
}

async function fetchTonWallet(address: string): Promise<WalletResult> {
	const encoded = encodeURIComponent(address);
	const infoRes = await fetchJson<{ result?: { balance?: string } }>(
		`https://toncenter.com/api/v2/getAddressInformation?address=${encoded}`,
	);

	const balance = infoRes.result?.balance
		? bigIntUnitsToNumber(infoRes.result.balance, 9)
		: 0;

	return { chain: CHAINS.TON, address, balance };
}

async function fetchXlmWallet(address: string): Promise<WalletResult> {
	const base = `https://horizon.stellar.org/accounts/${encodeURIComponent(address)}`;
	let balance = 0;
	let note: string | undefined;

	try {
		const acc = await fetchJson<{
			balances?: Array<{ asset_type: string; balance: string }>;
		}>(base);
		const native = acc.balances?.find((b) => b.asset_type === "native");
		const parsed = native ? Number(native.balance) : 0;
		balance = Number.isFinite(parsed) ? parsed : 0;
	} catch (err) {
		if (err instanceof Error && err.message.startsWith("HTTP 404")) {
			note = "crypto.wallet.xlmUnfunded";
		} else {
			throw err;
		}
	}

	return { chain: CHAINS.XLM, address, balance, note };
}

async function fetchSolWallet(address: string): Promise<WalletResult> {
	const rpc = "https://api.mainnet-beta.solana.com";
	const balRes = await postJsonRpc<{ result?: { value?: number } }>(
		rpc,
		"getBalance",
		[address],
	);

	const rawVal = balRes.result?.value;
	const balance =
		typeof rawVal === "number" && Number.isFinite(rawVal) ? rawVal / 1e9 : 0;

	return { chain: CHAINS.SOL, address, balance };
}

async function fetchWalletData(
	chainId: ChainId,
	address: string,
): Promise<WalletResult> {
	switch (chainId) {
		case "SUI":
			return fetchSuiWallet(address);
		case "ETH":
			return fetchEthWallet(address);
		case "BTC":
			return fetchMempoolWallet(
				address,
				CHAINS.BTC,
				"https://mempool.space/api",
			);
		case "LTC":
			return fetchMempoolWallet(
				address,
				CHAINS.LTC,
				"https://litecoinspace.org/api",
			);
		case "DOGE":
			return fetchDogeWallet(address);
		case "BCH":
			return fetchBchWallet(address);
		case "ADA":
			return fetchAdaWallet(address);
		case "TRX":
			return fetchTrxWallet(address);
		case "XRP":
			return fetchXrpWallet(address);
		case "TON":
			return fetchTonWallet(address);
		case "XLM":
			return fetchXlmWallet(address);
		case "SOL":
			return fetchSolWallet(address);
	}
}

function safeTruncate(text: string, maxLen: number): string {
	if (text.length <= maxLen) return text;
	return `${text.slice(0, maxLen - 3)}...`;
}

const command: Command = {
	data: slashCommand(
		["crypto", "wallet"],
		"Look up a crypto wallet's balance.",
		[stringOption("address", "Wallet address (auto-detects chain)", true)],
	),
	cooldown: 15_000,
	execute: async (interaction, client) => {
		const locale = resolveLocale(interaction);
		const address = (getStringOption(interaction, "address") ?? "").trim();
		const chainId = detectChain(address);

		if (!chainId) {
			await editReply(interaction, client, {
				components: [
					errorContainer(
						t(locale, "crypto.wallet.unrecognizedAddress"),
						locale,
					),
				],
				flags: MessageFlags.IsComponentsV2,
			});
			return;
		}

		try {
			const meta = CHAINS[chainId];
			const [wallet, usdPrice] = await Promise.all([
				fetchWalletData(chainId, address),
				getUsdPrice(meta.coingeckoId),
			]);

			const usdValue =
				usdPrice !== null ? ` (${formatUsd(wallet.balance * usdPrice)})` : "";
			const summaryLines = [
				`**${t(locale, "crypto.wallet.network")}:** ${wallet.chain.name} (${wallet.chain.symbol})`,
				`**${t(locale, "crypto.wallet.address")}:** \`${wallet.address}\``,
				`**${t(locale, "crypto.wallet.balance")}:** ${formatCoin(wallet.balance, wallet.chain.symbol)}${usdValue}`,
			];
			if (usdPrice !== null) {
				summaryLines.push(
					`**${t(locale, "crypto.wallet.spotPrice")}:** ${formatUsd(usdPrice)} / ${wallet.chain.symbol}`,
				);
			}
			if (wallet.note) {
				summaryLines.push(
					`**${t(locale, "crypto.wallet.note")}:** ${t(locale, wallet.note)}`,
				);
			}

			const headerText = `## ${t(locale, "crypto.wallet.title", { chain: wallet.chain.name })}`;
			const summaryText = safeTruncate(summaryLines.join("\n"), 1_500);

			const container = baseContainer([
				TextDisplay(headerText),
				Separator(),
				TextDisplay(summaryText),
			]);

			await editReply(interaction, client, {
				components: [container],
				flags: MessageFlags.IsComponentsV2,
			});
		} catch {
			await editReply(interaction, client, {
				components: [
					errorContainer(
						t(locale, "crypto.wallet.fetchFailed", {
							chain: CHAINS[chainId].name,
						}),
						locale,
					),
				],
				flags: MessageFlags.IsComponentsV2,
			});
		}
	},
};

export default command;
