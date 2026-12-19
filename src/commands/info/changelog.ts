/**
 * Credits: The OpenUwU Project
 * Author:  @bre4d777 and collaborators
 * Project: Assistant Chawn
 * github.com/openUwU/assistant-chawn
 */

import { existsSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import type { SupportedLocale } from "../../db/users.js";
import { slashCommand } from "../../discord/builders.js";
import type { BotClient } from "../../discord/client.js";
import {
	type APIInteraction,
	type APIMessageComponent,
	MenuActionItemStyle,
	MessageFlags,
} from "../../discord/types.js";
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
	errorContainer,
	MenuActionItem,
	OverflowMenu,
	SelectMenu,
	type SelectOption,
	Separator,
	secondaryButton,
	TextDisplay,
} from "../../utils/components.js";

const REPO_URL = "https://github.com/OpenUwU/assistant-chawn";

export interface ChangelogEntry {
	version: string;
	date?: string;
	title?: string;
	changes: string[];
}

function resolveChangelogPath(): string {
	const fromSrc = fileURLToPath(
		new URL("../../../changelog.json", import.meta.url),
	);
	if (existsSync(fromSrc)) return fromSrc;
	return fileURLToPath(new URL("../../changelog.json", import.meta.url));
}

export function loadChangelog(): ChangelogEntry[] {
	try {
		const raw = readFileSync(resolveChangelogPath(), "utf8");
		const parsed = JSON.parse(raw);
		if (!Array.isArray(parsed)) return [];
		return parsed.filter(
			(item): item is ChangelogEntry =>
				Boolean(item) &&
				typeof item.version === "string" &&
				Array.isArray(item.changes),
		);
	} catch {
		return [];
	}
}

export function buildChangelogView(
	entries: ChangelogEntry[],
	userId: string,
	requestedPage: number,
	locale: SupportedLocale = "en",
): APIMessageComponent[] {
	const total = entries.length;
	if (total === 0) {
		return [errorContainer(t(locale, "info.changelog.empty"), locale)];
	}
	const safePage = Math.max(0, Math.min(total - 1, Math.trunc(requestedPage)));
	const entry = entries[safePage];

	const selectOptions: SelectOption[] = entries.slice(0, 25).map((item, i) => ({
		label: `v${item.version}`.slice(0, 100),
		value: String(i),
		description: (item.title || item.date || "").slice(0, 100) || undefined,
		default: i === safePage,
	}));

	const headerLines = [
		`### ${t(locale, "info.changelog.title", { version: entry.version })}`,
	];
	if (entry.title || entry.date) {
		const metaParts = [
			entry.title ? `**${entry.title}**` : null,
			entry.date ? `\`${entry.date}\`` : null,
		].filter(Boolean);
		headerLines.push(metaParts.join(" · "));
	}

	const changesText =
		entry.changes
			.map((line) => `- ${line}`)
			.join("\n")
			.slice(0, 3500) || t(locale, "info.changelog.empty");

	const children: APIMessageComponent[] = [
		TextDisplay(headerLines.join("\n")),
		Separator(),
		TextDisplay(changesText),
		Separator(),
		TextDisplay(
			t(locale, "info.changelog.footer", {
				page: safePage + 1,
				total,
			}),
		),
	];

	if (selectOptions.length > 1) {
		children.push(
			ActionRow([
				SelectMenu(
					t(locale, "info.changelog.selectPlaceholder").slice(0, 150),
					selectOptions,
					buildCustomId("cl_sel", userId),
					1,
					1,
				),
			]),
		);
	}

	const overflow = OverflowMenu([
		{
			components: [
				MenuActionItem(
					t(locale, "info.changelog.thisReleaseBtn", {
						version: entry.version,
					}),
					{
						style: MenuActionItemStyle.Link,
						url: `${REPO_URL}/releases/tag/v${entry.version}`,
					},
				),
				MenuActionItem(t(locale, "info.changelog.releasesBtn"), {
					style: MenuActionItemStyle.Link,
					url: `${REPO_URL}/releases`,
				}),
				MenuActionItem(t(locale, "info.changelog.repoBtn"), {
					style: MenuActionItemStyle.Link,
					url: REPO_URL,
				}),
			],
		},
	]);

	if (total > 1) {
		children.push(
			ActionRow([
				secondaryButton(
					t(locale, "info.commands.prev").slice(0, 80),
					buildCustomId("cl_nav", userId, `${Math.max(0, safePage - 1)}:prev`),
					safePage <= 0,
				),
				secondaryButton(
					`${safePage + 1}/${total}`,
					buildCustomId("cl_noop", userId),
					true,
				),
				secondaryButton(
					t(locale, "info.commands.next").slice(0, 80),
					buildCustomId(
						"cl_nav",
						userId,
						`${Math.min(total - 1, safePage + 1)}:next`,
					),
					safePage >= total - 1,
				),
				overflow,
			]),
		);
	} else {
		children.push(ActionRow([overflow]));
	}

	return [baseContainer(children)];
}

const command: Command = {
	data: slashCommand(
		["info", "changelog"],
		"View recent bot updates and version history.",
	),

	execute: async (interaction: APIInteraction, client: BotClient) => {
		const locale = resolveLocale(interaction);
		const userId = getInteractionUser(interaction).id;
		const entries = loadChangelog();

		if (entries.length === 0) {
			await editReply(interaction, client, {
				components: [errorContainer(t(locale, "info.changelog.empty"), locale)],
				flags: MessageFlags.IsComponentsV2,
			});
			return;
		}

		await editReply(interaction, client, {
			components: buildChangelogView(entries, userId, 0, locale),
			flags: MessageFlags.IsComponentsV2,
		});
	},
};

export default command;
