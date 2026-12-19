/**
 * Credits: The OpenUwU Project
 * Author:  @bre4d777 and collaborators
 * Project: Assistant Chawn
 * github.com/openUwU/assistant-chawn
 */

import type { SupportedLocale } from "../../db/users.js";
import { slashCommand } from "../../discord/builders.js";
import type { BotClient } from "../../discord/client.js";
import {
	type APIInteraction,
	type APIMessageComponent,
	type ApplicationCommandOption,
	ApplicationCommandOptionType,
	MenuActionItemStyle,
	MessageFlags,
} from "../../discord/types.js";
import {
	commandCatalog,
	type CommandCatalogEntry,
} from "../../generated/meta.js";
import { getLocalizedCommandDescription } from "../../lib/cmdLocalizations.js";
import { resolveLocale, t } from "../../lib/i18n.js";
import {
	buildCustomId,
	editReply,
	getInteractionUser,
} from "../../lib/interactions.js";
import type { Command } from "../../types/index.js";
import {
	ActionRow,
	baseContainer,
	baseSection,
	Collapsible,
	MenuActionItem,
	OverflowMenu,
	primaryButton,
	SelectMenu,
	type SelectOption,
	Separator,
	secondaryButton,
	TextDisplay,
	Thumbnail,
	ThumbnailSize,
} from "../../utils/components.js";

const PAGE_SIZE = 5;
const FALLBACK_AVATAR =
	"https://i.ibb.co/tpCGpJMs/c352f0bbe49e7326e92872669b5e9447.png";
const SUPPORT_URL = "https://discord.gg/nEbRPnxWtT";

const CATALOG_BY_CATEGORY = new Map<string, CommandCatalogEntry[]>();
for (const entry of commandCatalog) {
	const existing = CATALOG_BY_CATEGORY.get(entry.category);
	if (existing) {
		existing.push(entry);
	} else {
		CATALOG_BY_CATEGORY.set(entry.category, [entry]);
	}
}

const CATEGORIES = Array.from(CATALOG_BY_CATEGORY.keys()).sort();

function formatCategoryName(cat: string): string {
	return cat.charAt(0).toUpperCase() + cat.slice(1);
}

function buildMention(entry: CommandCatalogEntry, client: BotClient): string {
	const id = client.commandIds.get(entry.root);
	return id ? `</${entry.fullName}:${id}>` : `\`/${entry.fullName}\``;
}

function formatOptionsSignature(
	entry: CommandCatalogEntry,
	client: BotClient,
): string {
	const cmd = client.commands.get(entry.fullName);
	const opts = cmd?.data.options ?? [];
	if (opts.length === 0) return "";

	const parts: string[] = [];
	for (const opt of opts.slice(0, 4)) {
		if (opt.type === ApplicationCommandOptionType.SubCommand) {
			parts.push(opt.name);
		} else if (opt.required) {
			parts.push(`<${opt.name}>`);
		} else {
			parts.push(`[${opt.name}]`);
		}
	}
	if (opts.length > 4) parts.push(`+${opts.length - 4}`);
	const isSubcommands =
		opts[0]?.type === ApplicationCommandOptionType.SubCommand;
	return isSubcommands ? `*(${parts.join(" | ")})*` : `\`${parts.join(" ")}\``;
}

function formatCompactCategoryList(
	entries: CommandCatalogEntry[],
	client: BotClient,
	locale: SupportedLocale,
	maxChars = 420,
): string {
	const pills: string[] = [];
	let totalLen = 0;

	for (const entry of entries) {
		const pill = buildMention(entry, client);
		const sep = pills.length > 0 ? 3 : 0;
		if (totalLen + sep + pill.length > maxChars) {
			pills.push(
				`*(${t(locale, "info.commands.moreCount", { count: String(entries.length - pills.length) })})*`,
			);
			break;
		}
		pills.push(pill);
		totalLen += sep + pill.length;
	}

	return pills.join(" · ") || "-";
}

function getBotAvatarUrl(client: BotClient): string {
	return client.user?.avatar
		? `https://cdn.discordapp.com/avatars/${client.user.id}/${client.user.avatar}.${client.user.avatar.startsWith("a_") ? "gif" : "png"}`
		: FALLBACK_AVATAR;
}

export type CommandsView =
	| { mode: "overview" }
	| { mode: "category"; category: string; page: number }
	| { mode: "spotlight"; fullName?: string };

export function buildCommandsView(
	client: BotClient,
	userId: string,
	view: CommandsView,
	locale: SupportedLocale = "en",
): APIMessageComponent[] {
	const activeValue =
		view.mode === "overview"
			? "overview"
			: view.mode === "category"
				? view.category
				: "overview";

	const selectOptions: SelectOption[] = [
		{
			label: t(locale, "info.commands.overviewOption"),
			value: "overview",
			description: t(locale, "info.commands.overviewDesc", {
				count: String(CATEGORIES.length),
			}),
			default: view.mode === "overview",
		},
		{
			label: t(locale, "info.commands.allLabel"),
			value: "all",
			description: t(locale, "info.commands.allDesc", {
				count: String(commandCatalog.length),
			}),
			default: view.mode === "category" && view.category === "all",
		},
		...CATEGORIES.slice(0, 23).map((cat) => {
			const count = CATALOG_BY_CATEGORY.get(cat)?.length ?? 0;
			return {
				label: formatCategoryName(cat),
				value: cat,
				description: t(locale, "info.commands.categoryCount", {
					count: String(count),
				}),
				default: view.mode === "category" && view.category === cat,
			};
		}),
	];

	const inviteUrl = `https://discord.com/oauth2/authorize?client_id=${client.applicationId}&integration_type=1&scope=applications.commands`;
	const quickJumpCats = ["utility", "info", "fun", "config"].filter((c) =>
		CATALOG_BY_CATEGORY.has(c),
	);

	const hubContainer = baseContainer([
		baseSection(
			[
				TextDisplay(`### ${t(locale, "info.commands.title")}`),
				TextDisplay(
					t(locale, "info.commands.subtitle", {
						commands: String(commandCatalog.length),
						categories: String(CATEGORIES.length),
					}),
				),
			],
			Thumbnail("Ui", getBotAvatarUrl(client), ThumbnailSize.Small),
		),
		ActionRow([
			SelectMenu(
				t(locale, "info.commands.placeholder").slice(0, 150),
				selectOptions,
				buildCustomId("cmd_cat", userId),
				1,
				1,
			),
		]),
		ActionRow([
			secondaryButton(
				t(locale, "info.commands.overviewBtn"),
				buildCustomId("cmd_overview", userId),
				view.mode === "overview",
			),
			primaryButton(
				t(locale, "info.commands.randomBtn"),
				buildCustomId("cmd_random", userId),
			),
			OverflowMenu([
				{
					label: t(locale, "info.commands.quickJumpGroup"),
					components: quickJumpCats.map((cat) =>
						MenuActionItem(
							`${formatCategoryName(cat)} (${CATALOG_BY_CATEGORY.get(cat)?.length ?? 0})`,
							{
								customId: buildCustomId("cmd_jump", userId, cat),
							},
						),
					),
				},
				{
					label: t(locale, "info.commands.moreGroup"),
					components: [
						MenuActionItem(t(locale, "config.setup.customizeColors"), {
							customId: buildCustomId("setup_colors", userId),
						}),
						MenuActionItem(t(locale, "info.help.installBtn"), {
							style: MenuActionItemStyle.Link,
							url: inviteUrl,
						}),
						MenuActionItem(t(locale, "info.help.supportBtn"), {
							style: MenuActionItemStyle.Link,
							url: SUPPORT_URL,
						}),
					],
				},
			]),
		]),
	]);

	if (view.mode === "overview") {
		const shownCats = CATEGORIES.slice(0, 10);
		const perCatBudget = Math.max(
			180,
			Math.floor(2000 / Math.max(1, shownCats.length)),
		);
		const collapsibleItems = shownCats.map((cat, idx) => {
			const entries = CATALOG_BY_CATEGORY.get(cat) ?? [];
			const preview = entries
				.slice(0, 3)
				.map((e) => `/${e.fullName}`)
				.join(", ");
			return {
				label: t(locale, "info.commands.categoryItemLabel", {
					category: formatCategoryName(cat),
					count: String(entries.length),
				}),
				description:
					entries.length > 3 ? `${preview}, ...` : preview || undefined,
				expanded: idx === 0,
				components: [
					TextDisplay(
						formatCompactCategoryList(
							entries,
							client,
							locale,
							Math.min(900, perCatBudget * (entries.length > 15 ? 2 : 1)),
						),
					),
				],
			};
		});

		const overviewContainer = baseContainer([
			TextDisplay(`### ${t(locale, "info.commands.browseTitle")}`),
			TextDisplay(`-# ${t(locale, "info.commands.browseHint")}`),
			Collapsible(collapsibleItems),
		]);

		return [hubContainer, overviewContainer];
	}

	if (view.mode === "spotlight") {
		const entry =
			(view.fullName
				? commandCatalog.find((e) => e.fullName === view.fullName)
				: undefined) ??
			commandCatalog[Math.floor(Math.random() * commandCatalog.length)];

		const desc = getLocalizedCommandDescription(
			locale,
			entry.fullName,
			entry.description,
		);
		const sig = formatOptionsSignature(entry, client);
		const cmdObj = client.commands.get(entry.fullName);
		const opts = (cmdObj?.data.options ?? []) as ApplicationCommandOption[];

		const optionLines = opts.slice(0, 8).map((opt) => {
			const badge =
				opt.type === ApplicationCommandOptionType.SubCommand
					? `\`${opt.name}\``
					: opt.required
						? `\`<${opt.name}>\``
						: `\`[${opt.name}]\``;
			return `- ${badge} — ${opt.description}`;
		});

		const bodyChildren: APIMessageComponent[] = [
			TextDisplay(
				`### ${t(locale, "info.commands.spotlightTitle", { name: entry.fullName })}`,
			),
			Separator(),
			TextDisplay(
				`${buildMention(entry, client)}${sig ? ` ${sig}` : ""}\n**${t(locale, "info.commands.categoryLabel")}:** ${formatCategoryName(entry.category)}\n>>> ${desc}`,
			),
		];

		if (optionLines.length > 0) {
			bodyChildren.push(
				Collapsible([
					{
						label: t(locale, "info.commands.optionsLabel", {
							count: String(opts.length),
						}),
						expanded: true,
						components: [TextDisplay(optionLines.join("\n"))],
					},
				]),
			);
		} else {
			bodyChildren.push(Separator());
		}

		bodyChildren.push(
			ActionRow([
				primaryButton(
					t(locale, "info.commands.rollAnother"),
					buildCustomId("cmd_random", userId, "again"),
				),
				secondaryButton(
					t(locale, "info.commands.backOverview"),
					buildCustomId("cmd_overview", userId, "back"),
				),
			]),
		);

		return [hubContainer, baseContainer(bodyChildren)];
	}

	const items =
		activeValue === "all"
			? commandCatalog
			: (CATALOG_BY_CATEGORY.get(activeValue) ?? []);
	const totalPages = Math.max(1, Math.ceil(items.length / PAGE_SIZE));
	const page = Math.max(0, Math.min(totalPages - 1, Math.trunc(view.page)));
	const start = page * PAGE_SIZE;
	const slice = items.slice(start, start + PAGE_SIZE);

	const bodyText =
		slice
			.map((entry, idx) => {
				const desc = getLocalizedCommandDescription(
					locale,
					entry.fullName,
					entry.description,
				);
				const sig = formatOptionsSignature(entry, client);
				return `**${start + idx + 1}.** ${buildMention(entry, client)}${sig ? ` ${sig}` : ""}\n-# ${desc}`;
			})
			.join("\n\n") || t(locale, "info.commands.empty");

	const catTitle =
		activeValue === "all"
			? t(locale, "info.commands.allLabel")
			: formatCategoryName(activeValue);

	const detailContainer = baseContainer([
		TextDisplay(`### ${catTitle}`),
		Separator(),
		TextDisplay(bodyText.slice(0, 4000)),
		Separator(),
		TextDisplay(
			t(locale, "info.commands.footer", {
				page: page + 1,
				total: totalPages,
				count: items.length,
			}),
		),
		ActionRow([
			secondaryButton(
				t(locale, "info.commands.first").slice(0, 80),
				buildCustomId("cmd_nav", userId, `${activeValue}:0:first`),
				page <= 0,
			),
			secondaryButton(
				t(locale, "info.commands.prev").slice(0, 80),
				buildCustomId(
					"cmd_nav",
					userId,
					`${activeValue}:${Math.max(0, page - 1)}:prev`,
				),
				page <= 0,
			),
			secondaryButton(
				`${page + 1}/${totalPages}`,
				buildCustomId("cmd_noop", userId),
				true,
			),
			secondaryButton(
				t(locale, "info.commands.next").slice(0, 80),
				buildCustomId(
					"cmd_nav",
					userId,
					`${activeValue}:${Math.min(totalPages - 1, page + 1)}:next`,
				),
				page >= totalPages - 1,
			),
			secondaryButton(
				t(locale, "info.commands.last").slice(0, 80),
				buildCustomId(
					"cmd_nav",
					userId,
					`${activeValue}:${totalPages - 1}:last`,
				),
				page >= totalPages - 1,
			),
		]),
	]);

	return [hubContainer, detailContainer];
}

const command: Command = {
	data: slashCommand(
		["info", "commands"],
		"Browse all available commands by category.",
	),

	execute: async (interaction: APIInteraction, client: BotClient) => {
		const locale = resolveLocale(interaction);
		const userId = getInteractionUser(interaction).id;

		await editReply(interaction, client, {
			components: buildCommandsView(
				client,
				userId,
				{ mode: "overview" },
				locale,
			),
			flags: MessageFlags.IsComponentsV2,
		});
	},
};

export default command;
