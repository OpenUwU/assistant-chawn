/**
 * Credits: The OpenUwU Project
 * Author:  @bre4d777 and collaborators
 * Project: Assistant Chawn
 * github.com/openUwU/assistant-chawn
 */

import { slashCommand } from "../../discord/builders.js";
import type { BotClient } from "../../discord/client.js";
import { type APIInteraction, MessageFlags } from "../../discord/types.js";
import { MemoryCache } from "../../lib/cache.js";
import { resolveLocale, t } from "../../lib/i18n.js";
import { editReply } from "../../lib/interactions.js";
import type { Command } from "../../types/index.js";
import {
	baseContainer,
	errorContainer,
	Separator,
	TextDisplay,
} from "../../utils/components.js";
import { fetchJson } from "../../utils/http.js";

interface TrendingCoin {
	item?: {
		name?: string;
		symbol?: string;
		market_cap_rank?: number | null;
		data?: {
			price?: number;
			price_change_percentage_24h?: Record<string, number>;
		};
	};
}

interface TrendingResponse {
	coins?: TrendingCoin[];
}

const trendingCache = new MemoryCache<TrendingCoin[]>(60_000);

const command: Command = {
	data: slashCommand(
		["crypto", "trending"],
		"View top trending coins on CoinGecko right now.",
	),
	cooldown: 10_000,

	execute: async (interaction: APIInteraction, client: BotClient) => {
		const locale = resolveLocale(interaction);

		try {
			let coins = trendingCache.get("cg");
			if (!coins) {
				const data = await fetchJson<TrendingResponse>(
					"https://api.coingecko.com/api/v3/search/trending",
				);
				coins = (data.coins ?? []).slice(0, 10);
				trendingCache.set("cg", coins, 5 * 60_000);
			}

			if (coins.length === 0) {
				await editReply(interaction, client, {
					components: [
						errorContainer(t(locale, "crypto.trending.empty"), locale),
					],
					flags: MessageFlags.IsComponentsV2,
				});
				return;
			}

			const lines = coins
				.map((entry, idx) => {
					const c = entry.item;
					if (!c?.name) return null;
					const price = c.data?.price;
					const change = c.data?.price_change_percentage_24h?.usd;
					const priceStr =
						typeof price === "number"
							? `$${price < 0.01 ? price.toPrecision(4) : price.toLocaleString(undefined, { maximumFractionDigits: 4 })}`
							: "N/A";
					const changeStr =
						typeof change === "number"
							? ` (${change >= 0 ? "+" : ""}${change.toFixed(2)}%)`
							: "";
					const rankStr = c.market_cap_rank ? ` · #${c.market_cap_rank}` : "";
					return `**${idx + 1}. ${c.name}** (\`${(c.symbol ?? "").toUpperCase()}\`)${rankStr}\n-# ${priceStr}${changeStr}`;
				})
				.filter(Boolean)
				.join("\n");

			if (!lines) {
				await editReply(interaction, client, {
					components: [
						errorContainer(t(locale, "crypto.trending.empty"), locale),
					],
					flags: MessageFlags.IsComponentsV2,
				});
				return;
			}

			await editReply(interaction, client, {
				components: [
					baseContainer([
						TextDisplay(`### ${t(locale, "crypto.trending.title")}`),
						Separator(),
						TextDisplay(lines),
					]),
				],
				flags: MessageFlags.IsComponentsV2,
			});
		} catch {
			await editReply(interaction, client, {
				components: [
					errorContainer(t(locale, "crypto.trending.fetchError"), locale),
				],
				flags: MessageFlags.IsComponentsV2,
			});
		}
	},
};

export default command;
