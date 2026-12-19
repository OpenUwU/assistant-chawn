/**
 * Credits: The OpenUwU Project
 * Author:  @bre4d777 and collaborators
 * Project: Assistant Chawn
 * github.com/openUwU/assistant-chawn
 */

import { getUserSteamRegion } from "../../db/users.js";
import {
	mediaGallery,
	slashCommand,
	stringOption,
	subcommand,
} from "../../discord/builders.js";
import type { BotClient } from "../../discord/client.js";
import {
	type APIInteraction,
	MenuActionItemStyle,
	MessageFlags,
} from "../../discord/types.js";
import { resolveLocale, t } from "../../lib/i18n.js";
import {
	editReply,
	getFocusedOption,
	getInteractionUser,
	getStringOption,
	getSubcommand,
	respondAutocomplete,
} from "../../lib/interactions.js";
import type { Command } from "../../types/index.js";
import {
	ActionRow,
	baseContainer,
	baseSection,
	Collapsible,
	errorContainer,
	linkButton,
	MenuActionItem,
	OverflowMenu,
	Separator,
	TextDisplay,
	Thumbnail,
	ThumbnailSize,
} from "../../utils/components.js";
import {
	getSteamApiKey,
	getSteamAppDetails,
	getSteamAppNews,
	getSteamCharts,
	getSteamCurrentPlayers,
	getSteamRateLimitUsage,
	getSteamRegionalPrice,
	getSteamUserFullProfile,
	getUsdExchangeRates,
	PRICE_COMPARE_REGIONS,
	resolveSteamApp,
	resolveSteamId64,
	searchSteamApps,
	STEAM_REGION_MAP,
	STEAM_REGIONS,
	SteamRateLimitError,
} from "../../utils/steam.js";

const REGION_CHOICES = STEAM_REGIONS.map((r) => ({
	name: `${r.name} (${r.currency})`,
	value: r.code,
}));

function cleanNewsText(raw: string): string {
	return raw
		.replace(/\[[^\]]*\]/g, "")
		.replace(/<[^>]+>/g, "")
		.replace(/\s+/g, " ")
		.trim()
		.slice(0, 260);
}

const command: Command = {
	data: slashCommand(
		["media", "steam"],
		"Steam games, prices, charts & users.",
		[
			subcommand("game", "Look up a Steam game with live players & details", [
				stringOption("query", "Game title or AppID", true, {
					autocomplete: true,
					maxLength: 100,
				}),
				stringOption("region", "Override your saved Steam region", false, {
					choices: REGION_CHOICES,
				}),
			]),
			subcommand("prices", "Compare regional Steam prices for a game", [
				stringOption("query", "Game title or AppID", true, {
					autocomplete: true,
					maxLength: 100,
				}),
			]),
			subcommand("charts", "View Steam's most played games & top sellers", []),
			subcommand("news", "View latest news & patch notes for a Steam game", [
				stringOption("query", "Game title or AppID", true, {
					autocomplete: true,
					maxLength: 100,
				}),
			]),
			subcommand("user", "Look up a Steam user profile (requires API key)", [
				stringOption("profile", "SteamID64, vanity name, or profile URL", true),
			]),
		],
	),
	cooldown: 15_000,

	autocomplete: async (interaction: APIInteraction, client: BotClient) => {
		const focused = getFocusedOption(interaction);
		const query = (focused?.value ?? "").trim();
		if (query.length < 3) {
			await respondAutocomplete(interaction, client, []);
			return;
		}
		try {
			const userId = getInteractionUser(interaction).id;
			const cc = getUserSteamRegion(userId) ?? "us";
			const items = await searchSteamApps(query, cc);
			await respondAutocomplete(
				interaction,
				client,
				items.slice(0, 25).map((item) => ({
					name: `${item.name} (${item.id})`.slice(0, 100),
					value: String(item.id),
				})),
			);
		} catch {
			await respondAutocomplete(interaction, client, []);
		}
	},

	execute: async (interaction: APIInteraction, client: BotClient) => {
		const locale = resolveLocale(interaction);
		const sub = getSubcommand(interaction);
		const userId = getInteractionUser(interaction).id;
		const userRegion = getUserSteamRegion(userId) ?? "us";

		try {
			if (sub === "game") {
				const query = (getStringOption(interaction, "query") ?? "").trim();
				const cc = getStringOption(interaction, "region") ?? userRegion;
				const resolved = await resolveSteamApp(query, cc);
				if (!resolved) {
					await editReply(interaction, client, {
						components: [
							errorContainer(
								t(locale, "info.steam.notFound", { game: query.slice(0, 64) }),
								locale,
							),
						],
						flags: MessageFlags.IsComponentsV2,
					});
					return;
				}

				const [details, players] = await Promise.all([
					getSteamAppDetails(resolved.appid, cc),
					getSteamCurrentPlayers(resolved.appid),
				]);

				if (!details) {
					await editReply(interaction, client, {
						components: [
							errorContainer(
								t(locale, "info.steam.notFound", { game: query.slice(0, 64) }),
								locale,
							),
						],
						flags: MessageFlags.IsComponentsV2,
					});
					return;
				}

				const priceStr = details.is_free
					? t(locale, "info.steam.free")
					: details.price_overview
						? details.price_overview.discount_percent > 0
							? `**${details.price_overview.final_formatted}** (-${details.price_overview.discount_percent}% ~~${details.price_overview.initial_formatted}~~)`
							: `**${details.price_overview.final_formatted}**`
						: t(locale, "info.steam.freeOrUnknown");

				const platforms = [
					details.platforms?.windows ? "Windows" : null,
					details.platforms?.mac ? "macOS" : null,
					details.platforms?.linux ? "Linux" : null,
				]
					.filter(Boolean)
					.join(", ");

				const metaLines = [
					`- **${t(locale, "info.steam.price")} (${cc.toUpperCase()}):** ${priceStr}`,
					players !== null
						? `- **${t(locale, "info.steam.players")}:** **${players.toLocaleString()}**`
						: null,
					details.metacritic?.score
						? `- **Metacritic:** **${details.metacritic.score}/100**`
						: null,
					details.release_date?.date
						? `- **${t(locale, "info.steam.release")}:** ${details.release_date.date}`
						: null,
					details.developers?.length
						? `- **${t(locale, "info.steam.developers")}:** ${details.developers.slice(0, 3).join(", ")}`
						: null,
					details.genres?.length
						? `- **${t(locale, "info.steam.genres")}:** ${details.genres
								.slice(0, 4)
								.map((g) => g.description)
								.join(", ")}`
						: null,
					platforms
						? `- **${t(locale, "info.steam.platforms")}:** ${platforms}`
						: null,
				]
					.filter(Boolean)
					.join("\n");

				const storeUrl = `https://store.steampowered.com/app/${details.steam_appid}/`;
				const children = [
					TextDisplay(`### ${details.name.slice(0, 200)}`),
					Separator(),
					TextDisplay(metaLines),
				];

				if (details.header_image && details.header_image.length <= 2048) {
					children.push(
						mediaGallery([{ media: { url: details.header_image } }]),
					);
				}

				if (details.short_description) {
					children.push(
						Collapsible([
							{
								label: t(locale, "info.steam.about"),
								expanded: false,
								components: [
									TextDisplay(
										`>>> ${details.short_description.slice(0, 1000)}`,
									),
								],
							},
						]),
					);
				} else {
					children.push(Separator());
				}

				children.push(
					ActionRow([
						linkButton(t(locale, "info.steam.storeBtn"), storeUrl),
						OverflowMenu([
							{
								components: [
									MenuActionItem("SteamDB", {
										style: MenuActionItemStyle.Link,
										url: `https://steamdb.info/app/${details.steam_appid}/`,
									}),
									MenuActionItem("ProtonDB", {
										style: MenuActionItemStyle.Link,
										url: `https://www.protondb.com/app/${details.steam_appid}`,
									}),
									...(details.website && /^https?:\/\//i.test(details.website)
										? [
												MenuActionItem(t(locale, "info.steam.websiteBtn"), {
													style: MenuActionItemStyle.Link,
													url: details.website.slice(0, 512),
												}),
											]
										: []),
								],
							},
						]),
					]),
				);

				await editReply(interaction, client, {
					components: [baseContainer(children)],
					flags: MessageFlags.IsComponentsV2,
				});
				return;
			}

			if (sub === "prices") {
				const query = (getStringOption(interaction, "query") ?? "").trim();
				const resolved = await resolveSteamApp(query, userRegion);
				if (!resolved) {
					await editReply(interaction, client, {
						components: [
							errorContainer(
								t(locale, "info.steam.notFound", { game: query.slice(0, 64) }),
								locale,
							),
						],
						flags: MessageFlags.IsComponentsV2,
					});
					return;
				}

				const regionSet = new Set<string>(PRICE_COMPARE_REGIONS);
				regionSet.add(userRegion);
				const regions = Array.from(regionSet);

				const [rates, ...priceResults] = await Promise.all([
					getUsdExchangeRates(),
					...regions.map(async (cc) => ({
						cc,
						res: await getSteamRegionalPrice(resolved.appid, cc),
					})),
				]);

				const rows: {
					cc: string;
					text: string;
					usd: number | null;
				}[] = [];

				for (const { cc, res } of priceResults) {
					const rInfo = STEAM_REGION_MAP.get(cc);
					const label = `**${cc.toUpperCase()}** (${rInfo?.name ?? cc.toUpperCase()})`;
					if (res === "free") {
						rows.push({
							cc,
							text: `${label}: **${t(locale, "info.steam.free")}**`,
							usd: 0,
						});
						continue;
					}
					if (res === "none") continue;

					const rate = rates[res.currency];
					const usd =
						typeof rate === "number" && rate > 0
							? res.final / 100 / rate
							: null;
					const usdStr = usd !== null ? ` (~$${usd.toFixed(2)})` : "";
					const disc =
						res.discount_percent > 0 ? ` [-${res.discount_percent}%]` : "";
					rows.push({
						cc,
						text: `${label}: **${res.final_formatted}**${disc}${usdStr}`,
						usd,
					});
				}

				rows.sort((a, b) => (a.usd ?? 999999) - (b.usd ?? 999999));
				const usage = getSteamRateLimitUsage();

				const body =
					rows.length > 0
						? rows
								.map((r, i) => `${i === 0 ? "**[Best]** " : ""}${r.text}`)
								.join("\n")
						: t(locale, "info.steam.noPrices");

				await editReply(interaction, client, {
					components: [
						baseContainer([
							TextDisplay(
								`### ${t(locale, "info.steam.pricesTitle", { game: resolved.name.slice(0, 120) })}`,
							),
							Separator(),
							TextDisplay(body),
							TextDisplay(
								`-# ${t(locale, "info.steam.rateLimitFooter", { used: String(usage.used), max: String(usage.max) })}`,
							),
						]),
					],
					flags: MessageFlags.IsComponentsV2,
				});
				return;
			}

			if (sub === "charts") {
				const charts = await getSteamCharts(userRegion);
				const mostPlayedText =
					charts.mostPlayed
						.map(
							(g) =>
								`**${g.rank}.** [${g.name}](https://store.steampowered.com/app/${g.appid}/) — ${g.peak.toLocaleString()} peak`,
						)
						.join("\n") || t(locale, "info.steam.na");

				const topSellersText =
					charts.topSellers
						.map(
							(g, i) =>
								`**${i + 1}.** [${g.name}](https://store.steampowered.com/app/${g.id}/) — ${g.price}${g.discount > 0 ? ` (-${g.discount}%)` : ""}`,
						)
						.join("\n") || t(locale, "info.steam.na");

				const specialsText =
					charts.specials
						.map(
							(g, i) =>
								`**${i + 1}.** [${g.name}](https://store.steampowered.com/app/${g.id}/) — ${g.price}${g.discount > 0 ? ` (-${g.discount}%)` : ""}`,
						)
						.join("\n") || t(locale, "info.steam.na");

				await editReply(interaction, client, {
					components: [
						baseContainer([
							TextDisplay(
								`### ${t(locale, "info.steam.chartsTitle", { region: userRegion.toUpperCase() })}`,
							),
							Collapsible([
								{
									label: t(locale, "info.steam.mostPlayed"),
									expanded: true,
									components: [TextDisplay(mostPlayedText.slice(0, 1400))],
								},
								{
									label: t(locale, "info.steam.topSellers"),
									expanded: false,
									components: [TextDisplay(topSellersText.slice(0, 1200))],
								},
								{
									label: t(locale, "info.steam.specials"),
									expanded: false,
									components: [TextDisplay(specialsText.slice(0, 1200))],
								},
							]),
						]),
					],
					flags: MessageFlags.IsComponentsV2,
				});
				return;
			}

			if (sub === "news") {
				const query = (getStringOption(interaction, "query") ?? "").trim();
				const resolved = await resolveSteamApp(query, userRegion);
				if (!resolved) {
					await editReply(interaction, client, {
						components: [
							errorContainer(
								t(locale, "info.steam.notFound", { game: query.slice(0, 64) }),
								locale,
							),
						],
						flags: MessageFlags.IsComponentsV2,
					});
					return;
				}

				const news = await getSteamAppNews(resolved.appid, 3);
				if (news.length === 0) {
					await editReply(interaction, client, {
						components: [
							errorContainer(t(locale, "info.steam.noNews"), locale),
						],
						flags: MessageFlags.IsComponentsV2,
					});
					return;
				}

				const items = news.map((item, idx) => ({
					label: item.title.slice(0, 100),
					description: item.author
						? `By ${item.author}`.slice(0, 100)
						: undefined,
					expanded: idx === 0,
					components: [
						TextDisplay(
							`<t:${item.date}:R>\n>>> ${cleanNewsText(item.contents) || "-"}\n[Read more](${item.url})`,
						),
					],
				}));

				await editReply(interaction, client, {
					components: [
						baseContainer([
							TextDisplay(
								`### ${t(locale, "info.steam.newsTitle", { game: resolved.name.slice(0, 120) })}`,
							),
							Collapsible(items),
						]),
					],
					flags: MessageFlags.IsComponentsV2,
				});
				return;
			}

			if (sub === "user") {
				const apiKey = getSteamApiKey();
				if (!apiKey) {
					await editReply(interaction, client, {
						components: [
							errorContainer(t(locale, "info.steam.apiKeyMissing"), locale),
						],
						flags: MessageFlags.IsComponentsV2,
					});
					return;
				}

				const rawProfile = (
					getStringOption(interaction, "profile") ?? ""
				).trim();
				const steamId = await resolveSteamId64(rawProfile, apiKey);
				if (!steamId) {
					await editReply(interaction, client, {
						components: [
							errorContainer(t(locale, "info.steam.userNotFound"), locale),
						],
						flags: MessageFlags.IsComponentsV2,
					});
					return;
				}

				const { summary, level, bans, recent } = await getSteamUserFullProfile(
					steamId,
					apiKey,
				);
				if (!summary) {
					await editReply(interaction, client, {
						components: [
							errorContainer(t(locale, "info.steam.userNotFound"), locale),
						],
						flags: MessageFlags.IsComponentsV2,
					});
					return;
				}

				const statusNames = [
					"Offline",
					"Online",
					"Busy",
					"Away",
					"Snooze",
					"Looking to trade",
					"Looking to play",
				];
				const statusText = summary.gameextrainfo
					? `Playing **${summary.gameextrainfo}**`
					: (statusNames[summary.personastate] ?? "Offline");

				const lines = [
					`- **SteamID64:** \`${summary.steamid}\``,
					`- **${t(locale, "info.steam.status")}:** ${statusText}`,
					level !== null
						? `- **${t(locale, "info.steam.level")}:** **${level}**`
						: null,
					summary.timecreated
						? `- **${t(locale, "info.steam.created")}:** <t:${summary.timecreated}:R>`
						: null,
					summary.loccountrycode
						? `- **${t(locale, "info.steam.country")}:** ${summary.loccountrycode}`
						: null,
					bans
						? `- **${t(locale, "info.steam.bans")}:** VAC: **${bans.NumberOfVACBans}** · Game: **${bans.NumberOfGameBans}**`
						: null,
				]
					.filter(Boolean)
					.join("\n");

				const children = [
					baseSection(
						[
							TextDisplay(`### ${summary.personaname.slice(0, 150)}`),
							TextDisplay(lines),
						],
						Thumbnail(
							summary.personaname,
							summary.avatarfull,
							ThumbnailSize.Medium,
						),
					),
				];

				if (recent.length > 0) {
					const recentText = recent
						.map(
							(g) =>
								`- **${g.name}**: ${((g.playtime_2weeks ?? 0) / 60).toFixed(1)}h (2w) · ${(g.playtime_forever / 60).toFixed(1)}h total`,
						)
						.join("\n");
					children.push(
						Collapsible([
							{
								label: t(locale, "info.steam.recentGames"),
								expanded: false,
								components: [TextDisplay(recentText)],
							},
						]),
					);
				} else {
					children.push(Separator());
				}

				children.push(
					ActionRow([
						linkButton(t(locale, "info.steam.profileBtn"), summary.profileurl),
					]),
				);

				await editReply(interaction, client, {
					components: [baseContainer(children)],
					flags: MessageFlags.IsComponentsV2,
				});
			}
		} catch (err) {
			if (err instanceof SteamRateLimitError) {
				await editReply(interaction, client, {
					components: [
						errorContainer(
							t(locale, "info.steam.rateLimited", {
								reset: `<t:${err.resetAtSec}:R>`,
							}),
							locale,
						),
					],
					flags: MessageFlags.IsComponentsV2,
				});
				return;
			}

			await editReply(interaction, client, {
				components: [
					errorContainer(
						t(locale, "info.steam.notFound", { game: "Steam" }),
						locale,
					),
				],
				flags: MessageFlags.IsComponentsV2,
			});
		}
	},
};

export default command;
