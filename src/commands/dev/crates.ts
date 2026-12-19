/**
 * Credits: The OpenUwU Project
 * Author:  @bre4d777 and collaborators
 * Project: Assistant Chawn
 * github.com/openUwU/assistant-chawn
 */

import { slashCommand, stringOption } from "../../discord/builders.js";
import type { BotClient } from "../../discord/client.js";
import {
	type APIInteraction,
	MenuActionItemStyle,
	MessageFlags,
} from "../../discord/types.js";
import { resolveLocale, t } from "../../lib/i18n.js";
import { editReply, getStringOption } from "../../lib/interactions.js";
import type { Command } from "../../types/index.js";
import {
	ActionRow,
	baseContainer,
	errorContainer,
	linkButton,
	MenuActionItem,
	OverflowMenu,
	Separator,
	TextDisplay,
} from "../../utils/components.js";

interface CratesResponse {
	crate?: {
		name?: string;
		description?: string | null;
		downloads?: number;
		recent_downloads?: number | null;
		max_stable_version?: string | null;
		max_version?: string | null;
		documentation?: string | null;
		repository?: string | null;
		updated_at?: string | null;
	};
}

const command: Command = {
	data: slashCommand(["dev", "crates"], "Look up a Rust crate on crates.io.", [
		stringOption("crate", "Crate name (e.g. serde, tokio)", true),
	]),
	cooldown: 5_000,

	execute: async (interaction: APIInteraction, client: BotClient) => {
		const locale = resolveLocale(interaction);
		const name = (getStringOption(interaction, "crate") ?? "").trim();

		if (!name || !/^[a-zA-Z0-9_-]{1,64}$/.test(name)) {
			await editReply(interaction, client, {
				components: [errorContainer(t(locale, "info.crates.invalid"), locale)],
				flags: MessageFlags.IsComponentsV2,
			});
			return;
		}

		try {
			const res = await fetch(
				`https://crates.io/api/v1/crates/${encodeURIComponent(name)}`,
				{
					headers: {
						"User-Agent":
							"assistant-chawn (github.com/OpenUwU/assistant-chawn)",
						Accept: "application/json",
					},
					signal: AbortSignal.timeout(10_000),
				},
			);
			if (!res.ok) {
				await res.body?.cancel().catch(() => {});
				throw new Error(`HTTP ${res.status}`);
			}
			const json = (await res.json()) as CratesResponse;
			const c = json.crate;
			if (!c?.name) throw new Error("Not found");

			const version = c.max_stable_version || c.max_version || "N/A";
			const updatedSec = c.updated_at
				? Math.floor(Date.parse(c.updated_at) / 1000)
				: null;

			const lines = [
				`>>> ${(c.description || t(locale, "info.crates.noDesc")).slice(0, 400)}`,
				`- **${t(locale, "info.crates.version")}:** \`${version}\``,
				`- **${t(locale, "info.crates.downloads")}:** ${(c.downloads ?? 0).toLocaleString()}`,
				c.recent_downloads !== null && c.recent_downloads !== undefined
					? `- **${t(locale, "info.crates.recent")}:** ${c.recent_downloads.toLocaleString()}`
					: null,
				updatedSec && Number.isFinite(updatedSec)
					? `- **${t(locale, "info.crates.updated")}:** <t:${updatedSec}:R>`
					: null,
			]
				.filter(Boolean)
				.join("\n");

			const crateUrl = `https://crates.io/crates/${encodeURIComponent(c.name)}`;
			const docsUrl =
				c.documentation && /^https?:\/\//i.test(c.documentation)
					? c.documentation
					: `https://docs.rs/${encodeURIComponent(c.name)}`;
			const repoUrl =
				c.repository && /^https?:\/\//i.test(c.repository)
					? c.repository
					: null;

			await editReply(interaction, client, {
				components: [
					baseContainer([
						TextDisplay(`### ${c.name}`),
						Separator(),
						TextDisplay(lines),
						Separator(),
						ActionRow([
							linkButton("crates.io", crateUrl),
							OverflowMenu([
								{
									components: [
										MenuActionItem("docs.rs", {
											style: MenuActionItemStyle.Link,
											url: docsUrl.slice(0, 512),
										}),
										...(repoUrl
											? [
													MenuActionItem("Repository", {
														style: MenuActionItemStyle.Link,
														url: repoUrl.slice(0, 512),
													}),
												]
											: []),
									],
								},
							]),
						]),
					]),
				],
				flags: MessageFlags.IsComponentsV2,
			});
		} catch {
			await editReply(interaction, client, {
				components: [
					errorContainer(
						t(locale, "info.crates.notFound", { crate: name.slice(0, 64) }),
						locale,
					),
				],
				flags: MessageFlags.IsComponentsV2,
			});
		}
	},
};

export default command;
