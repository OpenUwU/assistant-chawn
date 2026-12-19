/**
 * Credits: The OpenUwU Project
 * Author:  @bre4d777 and collaborators
 * Project: Assistant Chawn
 * github.com/openUwU/assistant-chawn
 */

import {
	getUserLanguage,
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
	linkButton,
	Separator,
	TextDisplay,
} from "../../utils/components.js";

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
	];

	const items = [
		TextDisplay(statusLines.join("\n")),
		Separator(),
		TextDisplay(t(locale, "config.setup.dmInstructions")),
	];

	if (notice) {
		items.push(Separator(), TextDisplay(notice.text));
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
	const actionButtons = ActionRow([
		linkButton(t(locale, "config.setup.openProfile"), botProfileUrl),
		button(
			buildCustomId("setup_dm_verify", userId),
			t(locale, "config.setup.verifyDm"),
			{ style: dmEnabled ? ButtonStyle.Secondary : ButtonStyle.Primary },
		),
	]);

	items.push(Separator(), ActionRow([langSelect]), actionButtons);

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
