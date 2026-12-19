/**
 * Credits: The OpenUwU Project
 * Author:  @bre4d777 and collaborators
 * Project: Assistant Chawn
 * github.com/openUwU/assistant-chawn
 */

import { randomBytes } from "node:crypto";
import type { SupportedLocale } from "../../db/users.js";
import { slashCommand } from "../../discord/builders.js";
import type { BotClient } from "../../discord/client.js";
import {
	type APIInteraction,
	type APIMessageComponent,
	MessageFlags,
} from "../../discord/types.js";
import {
	commandCatalog,
	type CommandCatalogEntry,
} from "../../generated/meta.js";
import { MemoryCache } from "../../lib/cache.js";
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
	SelectMenu,
	type SelectOption,
	Separator,
	secondaryButton,
	TextDisplay,
} from "../../utils/components.js";

export type CommandCategory = string;

export interface CommandsSession {
	category: CommandCategory;
}

export const COMMANDS_CACHE_TTL_MS = 5 * 60 * 1000;
export const PAGE_SIZE = 5;

export const commandsCache = new MemoryCache<CommandsSession>(60_000);

function formatCategoryLabel(
	category: string,
	locale: SupportedLocale = "en",
): string {
	if (category === "all") return t(locale, "info.commands.allLabel");
	return category.charAt(0).toUpperCase() + category.slice(1);
}

const CATALOG_CACHE_KEY = "commands:byCategory";

function getCatalogByCategory(
	client: BotClient,
): Map<string, CommandCatalogEntry[]> {
	const cached = client.cache.get(CATALOG_CACHE_KEY) as
		Map<string, CommandCatalogEntry[]> | undefined;
	if (cached) return cached;

	const map = new Map<string, CommandCatalogEntry[]>();
	for (const entry of commandCatalog) {
		const existing = map.get(entry.category);
		if (existing) {
			existing.push(entry);
		} else {
			map.set(entry.category, [entry]);
		}
	}
	client.cache.set(CATALOG_CACHE_KEY, map);
	return map;
}

const AVAILABLE_CATEGORIES: string[] = [
	"all",
	...Array.from(new Set(commandCatalog.map((entry) => entry.category))).sort(),
];

const CATEGORY_SET = new Set(AVAILABLE_CATEGORIES);

export function isCommandCategory(value: string): value is CommandCategory {
	return CATEGORY_SET.has(value);
}

export function getFilteredCommands(
	client: BotClient,
	category: CommandCategory,
): CommandCatalogEntry[] {
	if (category === "all") {
		return commandCatalog;
	}
	return getCatalogByCategory(client).get(category) ?? [];
}

function formatCommandEntry(
	entry: CommandCatalogEntry,
	globalIdx: number,
	client: BotClient,
	locale: SupportedLocale,
): string {
	const id = client.commandIds.get(entry.root);
	const mention = id ? `</${entry.fullName}:${id}>` : `/${entry.fullName}`;
	const desc = getLocalizedCommandDescription(
		locale,
		entry.fullName,
		entry.description,
	);
	return `**${globalIdx}.** ${mention}\n-# ${desc}`;
}

export function buildCommandsBrowser(
	client: BotClient,
	userId: string,
	sessionId: string,
	category: CommandCategory,
	requestedPage: number,
	locale: SupportedLocale = "en",
): APIMessageComponent[] {
	const items = getFilteredCommands(client, category);
	const totalPages = Math.max(1, Math.ceil(items.length / PAGE_SIZE));
	const page = Math.max(0, Math.min(totalPages - 1, requestedPage));
	const start = page * PAGE_SIZE;
	const slice = items.slice(start, start + PAGE_SIZE);

	const categoryOptions: SelectOption[] = AVAILABLE_CATEGORIES.slice(0, 25).map(
		(cat) => ({
			label: formatCategoryLabel(cat, locale),
			value: cat,
			default: category === cat,
		}),
	);

	const topContainer = baseContainer([
		TextDisplay(`### ${t(locale, "info.commands.title")}`),
		TextDisplay(t(locale, "info.commands.subtitle")),
		ActionRow([
			SelectMenu(
				t(locale, "info.commands.placeholder"),
				categoryOptions,
				buildCustomId("cmd_cat", userId, sessionId),
				1,
				1,
			),
		]),
	]);

	const bodyText =
		slice.length > 0
			? slice
					.map((entry, idx) =>
						formatCommandEntry(entry, start + idx + 1, client, locale),
					)
					.join("\n\n")
			: t(locale, "info.commands.empty");

	const bottomContainer = baseContainer([
		TextDisplay(`### ${formatCategoryLabel(category, locale)}`),
		Separator(),
		TextDisplay(bodyText),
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
				t(locale, "info.commands.first"),
				buildCustomId("cmd_first", userId, `${sessionId}:${page}`),
				page <= 0,
			),
			secondaryButton(
				t(locale, "info.commands.prev"),
				buildCustomId("cmd_prev", userId, `${sessionId}:${page}`),
				page <= 0,
			),
			secondaryButton(
				`${page + 1}/${totalPages}`,
				buildCustomId("cmd_page", userId, sessionId),
				true,
			),
			secondaryButton(
				t(locale, "info.commands.next"),
				buildCustomId("cmd_next", userId, `${sessionId}:${page}`),
				page >= totalPages - 1,
			),
			secondaryButton(
				t(locale, "info.commands.last"),
				buildCustomId("cmd_last", userId, `${sessionId}:${page}`),
				page >= totalPages - 1,
			),
		]),
	]);

	return [topContainer, bottomContainer];
}

const command: Command = {
	data: slashCommand(
		["info", "commands"],
		"Browse all available bot commands.",
	),
	cooldown: 15_000,

	execute: async (interaction: APIInteraction, client: BotClient) => {
		const locale = resolveLocale(interaction);
		const userId = getInteractionUser(interaction).id;
		const sessionId = randomBytes(6).toString("hex");
		const category: CommandCategory = "all";

		commandsCache.set(sessionId, { category }, COMMANDS_CACHE_TTL_MS);

		await editReply(interaction, client, {
			components: buildCommandsBrowser(
				client,
				userId,
				sessionId,
				category,
				0,
				locale,
			),
			flags: MessageFlags.IsComponentsV2,
		});
	},
};

export default command;
