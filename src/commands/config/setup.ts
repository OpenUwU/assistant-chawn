/**
 * Credits: The OpenUwU Project
 * Author:  @bre4d777 and collaborators
 * Project: Assistant Chawn
 * github.com/openUwU/assistant-chawn
 */

import {
	getUserBrandColor,
	getUserErrorColor,
	getUserLanguage,
	getUserSteamRegion,
	isUserDmEnabled,
	type SupportedLocale,
} from "../../db/users.js";
import {
	button,
	slashCommand,
	stringSelectMenu,
} from "../../discord/builders.js";
import type { BotClient } from "../../discord/client.js";
import {
	type APIInteraction,
	ButtonStyle,
	MenuActionItemStyle,
	MessageFlags,
} from "../../discord/types.js";
import { LANGUAGE_NAMES, resolveLocale, t } from "../../lib/i18n.js";
import {
	buildCustomId,
	editReply,
	getInteractionUser,
} from "../../lib/interactions.js";
import type { Command } from "../../types/index.js";
import {
	ActionRow,
	baseContainer,
	Collapsible,
	getBrandColor,
	getErrorColor,
	linkButton,
	MenuActionItem,
	OverflowMenu,
	Separator,
	TextDisplay,
} from "../../utils/components.js";
import { STEAM_REGION_MAP, STEAM_REGIONS } from "../../utils/steam.js";

function formatHex(color: number): string {
	return `#${color.toString(16).padStart(6, "0").toUpperCase()}`;
}

export interface SetupNotice {
	text: string;
	ok: boolean;
}

export function buildSetupPanel(
	userId: string,
	locale: SupportedLocale,
	applicationId: string,
	notice?: SetupNotice,
) {
	const savedLang = getUserLanguage(userId);
	const dmEnabled = isUserDmEnabled(userId);
	const customBrand = getUserBrandColor(userId);
	const customError = getUserErrorColor(userId);
	const savedRegion = getUserSteamRegion(userId);
	const activeBrand = customBrand ?? getBrandColor();
	const activeError = customError ?? getErrorColor();
	const regionInfo = savedRegion ? STEAM_REGION_MAP.get(savedRegion) : null;
	const steamRegionValue = regionInfo
		? `${regionInfo.name} (${regionInfo.code.toUpperCase()})`
		: `United States (US) (${t(locale, "config.setup.colorDefault")})`;

	const langValue = savedLang
		? LANGUAGE_NAMES[savedLang]
		: t(locale, "config.setup.languageAuto", {
				name: LANGUAGE_NAMES[locale],
			});
	const dmValue = dmEnabled
		? t(locale, "config.setup.dmVerified")
		: t(locale, "config.setup.dmNotVerified");

	const statusLines = [
		`### ${t(locale, "config.setup.title")}`,
		`- ${t(locale, "config.setup.languageLabel")}: **${langValue}**`,
		`- ${t(locale, "config.setup.dmLabel")}: **${dmValue}**`,
		`- ${t(locale, "config.setup.brandColorLabel")}: \`${formatHex(activeBrand)}\`${customBrand === null ? ` (${t(locale, "config.setup.colorDefault")})` : ""}`,
		`- ${t(locale, "config.setup.errorColorLabel")}: \`${formatHex(activeError)}\`${customError === null ? ` (${t(locale, "config.setup.colorDefault")})` : ""}`,
		`- ${t(locale, "config.setup.steamRegionLabel")}: **${steamRegionValue}**`,
	];

	const items = [
		TextDisplay(statusLines.join("\n")),
		Collapsible([
			{
				label: t(locale, "config.setup.dmGuideTitle"),
				description: dmValue,
				expanded: !dmEnabled,
				components: [TextDisplay(t(locale, "config.setup.dmInstructions"))],
			},
		]),
	];

	if (notice) {
		items.push(TextDisplay(notice.text), Separator());
	}

	const langSelect = stringSelectMenu(
		buildCustomId("setup_lang", userId),
		[
			{
				label: t(locale, "config.setup.langOptionAuto"),
				value: "auto",
				default: savedLang === null,
			},
			{
				label: t(locale, "config.setup.langOptionEn"),
				value: "en",
				default: savedLang === "en",
			},
			{
				label: t(locale, "config.setup.langOptionEs"),
				value: "es",
				default: savedLang === "es",
			},
			{
				label: t(locale, "config.setup.langOptionFr"),
				value: "fr",
				default: savedLang === "fr",
			},
			{
				label: t(locale, "config.setup.langOptionPt"),
				value: "pt",
				default: savedLang === "pt",
			},
			{
				label: t(locale, "config.setup.langOptionDe"),
				value: "de",
				default: savedLang === "de",
			},
			{
				label: t(locale, "config.setup.langOptionJa"),
				value: "ja",
				default: savedLang === "ja",
			},
			{
				label: t(locale, "config.setup.langOptionHi"),
				value: "hi",
				default: savedLang === "hi",
			},
		],
		{ placeholder: t(locale, "config.setup.langPlaceholder") },
	);

	const botProfileUrl = `https://discord.com/users/${applicationId}`;
	const hasCustomColors = customBrand !== null || customError !== null;
	const actionButtons = ActionRow([
		linkButton(t(locale, "config.setup.openProfile"), botProfileUrl),
		button(
			buildCustomId("setup_dm_verify", userId),
			t(locale, "config.setup.verifyDm"),
			{ style: dmEnabled ? ButtonStyle.Secondary : ButtonStyle.Primary },
		),
		OverflowMenu([
			{
				label: t(locale, "config.setup.colorMenuGroup"),
				components: [
					MenuActionItem(t(locale, "config.setup.customizeColors"), {
						customId: buildCustomId("setup_colors", userId),
						description: t(locale, "config.setup.customizeColorsDesc"),
					}),
					MenuActionItem(t(locale, "config.setup.resetColors"), {
						customId: buildCustomId("setup_colors_reset", userId),
						style: MenuActionItemStyle.Danger,
						description: t(locale, "config.setup.resetColorsDesc"),
						disabled: !hasCustomColors,
					}),
				],
			},
		]),
	]);

	const steamRegionSelect = stringSelectMenu(
		buildCustomId("setup_steamregion", userId),
		[
			{
				label: `Default (United States · USD)`,
				value: "default",
				default: savedRegion === null,
			},
			...STEAM_REGIONS.map((r) => ({
				label: `${r.name} (${r.currency})`,
				value: r.code,
				default: savedRegion === r.code,
			})),
		],
		{ placeholder: t(locale, "config.setup.steamRegionPlaceholder") },
	);

	items.push(
		ActionRow([langSelect]),
		ActionRow([steamRegionSelect]),
		actionButtons,
	);

	return baseContainer(items);
}

const command: Command = {
	data: slashCommand(
		["config", "setup"],
		"Configure language and verify Direct Messages.",
	),
	cooldown: 5_000,

	execute: async (interaction: APIInteraction, client: BotClient) => {
		const locale = resolveLocale(interaction);
		const userId = getInteractionUser(interaction).id;

		await editReply(interaction, client, {
			components: [buildSetupPanel(userId, locale, client.applicationId)],
			flags: MessageFlags.IsComponentsV2,
		});
	},
};

export default command;
