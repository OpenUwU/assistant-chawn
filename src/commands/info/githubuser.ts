/**
 * Credits: The OpenUwU Project
 * Author:  @bre4d777 and collaborators
 * Project: Assistant Chawn
 * github.com/openUwU/assistant-chawn
 */

import { slashCommand, stringOption } from "../../discord/builders.js";
import { MessageFlags } from "../../discord/types.js";
import { resolveLocale, t } from "../../lib/i18n.js";
import { editReply, getStringOption } from "../../lib/interactions.js";
import type { Command } from "../../types/index.js";
import {
	ActionRow,
	baseContainer,
	baseSection,
	errorContainer,
	linkButton,
	Separator,
	TextDisplay,
	Thumbnail,
	ThumbnailSize,
} from "../../utils/components.js";
import { popcatJson } from "../../utils/popcat.js";

interface GithubUser {
	url?: string;
	avatar?: string;
	account_type?: string;
	name?: string;
	company?: string;
	blog?: string;
	location?: string;
	bio?: string;
	public_repos?: string | number;
	public_gists?: string | number;
	followers?: string | number;
	following?: string | number;
	created_at?: string;
}

const command: Command = {
	data: slashCommand(["info", "githubuser"], "Look up a GitHub user profile.", [
		stringOption("username", "GitHub username", true, { maxLength: 64 }),
	]),
	cooldown: 8_000,

	execute: async (interaction, client) => {
		const locale = resolveLocale(interaction);
		const username = (getStringOption(interaction, "username") ?? "").trim();
		if (!username) {
			await editReply(interaction, client, {
				components: [
					errorContainer(t(locale, "info.githubuser.missingUsername"), locale),
				],
				flags: MessageFlags.IsComponentsV2,
			});
			return;
		}

		try {
			const user = await popcatJson<GithubUser>(
				`/github/${encodeURIComponent(username)}`,
			);

			const details = [
				user.bio ? `> ${user.bio.slice(0, 300)}` : null,
				`**${t(locale, "info.githubuser.type")}:** ${user.account_type ?? t(locale, "info.githubuser.defaultType")}`,
				`**${t(locale, "info.githubuser.repos")}:** ${user.public_repos ?? 0} • **${t(locale, "info.githubuser.gists")}:** ${user.public_gists ?? 0}`,
				`**${t(locale, "info.githubuser.followers")}:** ${user.followers ?? 0} • **${t(locale, "info.githubuser.following")}:** ${user.following ?? 0}`,
				user.company && user.company !== "None"
					? `**${t(locale, "info.githubuser.company")}:** ${user.company}`
					: null,
				user.location && user.location !== "None"
					? `**${t(locale, "info.githubuser.location")}:** ${user.location}`
					: null,
			]
				.filter(Boolean)
				.join("\n");

			const header = TextDisplay(
				`### ${(user.name || username).slice(0, 200)}`,
			);
			const body = TextDisplay(details.slice(0, 3800));
			const rawAvatar = user.avatar?.trim();
			const avatarUrl =
				rawAvatar &&
				/^https?:\/\/\S+$/i.test(rawAvatar) &&
				rawAvatar.length <= 2048
					? rawAvatar
					: null;
			const rawProfile = user.url?.trim();
			const profileUrl =
				rawProfile &&
				/^https?:\/\/\S+$/i.test(rawProfile) &&
				rawProfile.length <= 512
					? rawProfile
					: null;
			const children = [
				avatarUrl
					? baseSection(
							[header, body],
							Thumbnail("GitHub avatar", avatarUrl, ThumbnailSize.Medium),
						)
					: header,
				...(!avatarUrl ? [Separator(), body] : []),
				...(profileUrl
					? [
							Separator(),
							ActionRow([
								linkButton(
									t(locale, "info.githubuser.openProfile"),
									profileUrl,
								),
							]),
						]
					: []),
			];

			await editReply(interaction, client, {
				components: [baseContainer(children)],
				flags: MessageFlags.IsComponentsV2,
			});
		} catch {
			await editReply(interaction, client, {
				components: [
					errorContainer(
						t(locale, "info.githubuser.notFound", {
							username: username.slice(0, 64),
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
