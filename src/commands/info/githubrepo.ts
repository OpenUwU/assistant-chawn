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
	baseSection,
	errorContainer,
	linkButton,
	MenuActionItem,
	OverflowMenu,
	Separator,
	TextDisplay,
	Thumbnail,
	ThumbnailSize,
} from "../../utils/components.js";
import { fetchJson } from "../../utils/http.js";

interface GitHubRepoResponse {
	full_name?: string;
	description?: string | null;
	html_url?: string;
	stargazers_count?: number;
	forks_count?: number;
	open_issues_count?: number;
	language?: string | null;
	license?: { spdx_id?: string | null; name?: string | null } | null;
	owner?: { avatar_url?: string | null };
	pushed_at?: string;
}

interface GitHubReleaseResponse {
	tag_name?: string;
}

const command: Command = {
	data: slashCommand(
		["info", "githubrepo"],
		"Look up a GitHub repository (owner/repo).",
		[stringOption("repo", "Repository in owner/repo format", true)],
	),
	cooldown: 5_000,

	execute: async (interaction: APIInteraction, client: BotClient) => {
		const locale = resolveLocale(interaction);
		const raw = (getStringOption(interaction, "repo") ?? "")
			.trim()
			.replace(/^https?:\/\/github\.com\//i, "")
			.replace(/\/+$/, "");

		if (!/^[a-zA-Z0-9._-]+\/[a-zA-Z0-9._-]+$/.test(raw)) {
			await editReply(interaction, client, {
				components: [
					errorContainer(t(locale, "info.githubrepo.invalidRepo"), locale),
				],
				flags: MessageFlags.IsComponentsV2,
			});
			return;
		}

		try {
			const repo = await fetchJson<GitHubRepoResponse>(
				`https://api.github.com/repos/${raw}`,
			);
			let latestTag: string | null = null;
			try {
				const rel = await fetchJson<GitHubReleaseResponse>(
					`https://api.github.com/repos/${raw}/releases/latest`,
				);
				latestTag = rel.tag_name ?? null;
			} catch {
				// no releases
			}

			const na = t(locale, "info.githubrepo.na");
			const updatedSec = repo.pushed_at
				? Math.floor(Date.parse(repo.pushed_at) / 1000)
				: null;

			const details = [
				`>>> ${(repo.description || t(locale, "info.githubrepo.noDesc")).slice(0, 400)}`,
				`- **${t(locale, "info.githubrepo.stars")}:** ${(repo.stargazers_count ?? 0).toLocaleString()} · **${t(locale, "info.githubrepo.forks")}:** ${(repo.forks_count ?? 0).toLocaleString()}`,
				`- **${t(locale, "info.githubrepo.issues")}:** ${(repo.open_issues_count ?? 0).toLocaleString()} · **${t(locale, "info.githubrepo.language")}:** ${repo.language ?? na}`,
				`- **${t(locale, "info.githubrepo.license")}:** ${repo.license?.spdx_id || repo.license?.name || na}${latestTag ? ` · **${t(locale, "info.githubrepo.release")}:** \`${latestTag}\`` : ""}`,
				updatedSec && Number.isFinite(updatedSec)
					? `- **${t(locale, "info.githubrepo.updated")}:** <t:${updatedSec}:R>`
					: null,
			]
				.filter(Boolean)
				.join("\n");

			const avatar = repo.owner?.avatar_url?.trim();
			const repoUrl = repo.html_url || `https://github.com/${raw}`;

			const children = [
				avatar
					? baseSection(
							[
								TextDisplay(`### ${repo.full_name || raw}`),
								TextDisplay(details),
							],
							Thumbnail("GitHub", avatar, ThumbnailSize.Small),
						)
					: TextDisplay(`### ${repo.full_name || raw}\n${details}`),
				Separator(),
				ActionRow([
					linkButton(t(locale, "info.githubrepo.openBtn"), repoUrl),
					OverflowMenu([
						{
							components: [
								MenuActionItem(t(locale, "info.githubrepo.issuesBtn"), {
									style: MenuActionItemStyle.Link,
									url: `${repoUrl}/issues`,
								}),
								MenuActionItem(t(locale, "info.githubrepo.releasesBtn"), {
									style: MenuActionItemStyle.Link,
									url: `${repoUrl}/releases`,
								}),
							],
						},
					]),
				]),
			];

			await editReply(interaction, client, {
				components: [baseContainer(children)],
				flags: MessageFlags.IsComponentsV2,
			});
		} catch {
			await editReply(interaction, client, {
				components: [
					errorContainer(
						t(locale, "info.githubrepo.notFound", { repo: raw.slice(0, 64) }),
						locale,
					),
				],
				flags: MessageFlags.IsComponentsV2,
			});
		}
	},
};

export default command;
