/**
 * Credits: The OpenUwU Project
 * Author:  @bre4d777 and collaborators
 * Project: Assistant Chawn
 * github.com/openUwU/assistant-chawn
 */

import { slashCommand, stringOption } from "../../discord/builders.js";
import type { BotClient } from "../../discord/client.js";
import { type APIInteraction, MessageFlags } from "../../discord/types.js";
import { resolveLocale, t } from "../../lib/i18n.js";
import { editReply, getStringOption } from "../../lib/interactions.js";
import type { Command } from "../../types/index.js";
import {
	ActionRow,
	baseContainer,
	errorContainer,
	linkButton,
	Separator,
	TextDisplay,
} from "../../utils/components.js";
import { fetchJson } from "../../utils/http.js";

interface DockerRepoResponse {
	user?: string;
	name?: string;
	namespace?: string;
	description?: string | null;
	star_count?: number;
	pull_count?: number;
	last_updated?: string | null;
	is_official?: boolean;
}

const command: Command = {
	data: slashCommand(["info", "docker"], "Look up a public Docker Hub image.", [
		stringOption(
			"image",
			"Image name (e.g. nginx, postgres, linuxserver/plex)",
			true,
		),
	]),
	cooldown: 5_000,

	execute: async (interaction: APIInteraction, client: BotClient) => {
		const locale = resolveLocale(interaction);
		const raw = (getStringOption(interaction, "image") ?? "")
			.trim()
			.toLowerCase();

		if (!/^[a-z0-9._-]+(\/[a-z0-9._-]+)?$/.test(raw)) {
			await editReply(interaction, client, {
				components: [errorContainer(t(locale, "info.docker.invalid"), locale)],
				flags: MessageFlags.IsComponentsV2,
			});
			return;
		}

		const [namespace, repo] = raw.includes("/")
			? raw.split("/", 2)
			: ["library", raw];

		try {
			const data = await fetchJson<DockerRepoResponse>(
				`https://hub.docker.com/v2/repositories/${encodeURIComponent(namespace)}/${encodeURIComponent(repo)}/`,
			);

			const fullName = namespace === "library" ? repo : `${namespace}/${repo}`;
			const updatedSec = data.last_updated
				? Math.floor(Date.parse(data.last_updated) / 1000)
				: null;

			const lines = [
				`>>> ${(data.description || t(locale, "info.docker.noDesc")).slice(0, 400)}`,
				`- **${t(locale, "info.docker.pulls")}:** ${(data.pull_count ?? 0).toLocaleString()}`,
				`- **${t(locale, "info.docker.stars")}:** ${(data.star_count ?? 0).toLocaleString()}`,
				updatedSec && Number.isFinite(updatedSec)
					? `- **${t(locale, "info.docker.updated")}:** <t:${updatedSec}:R>`
					: null,
			]
				.filter(Boolean)
				.join("\n");

			const hubUrl =
				namespace === "library"
					? `https://hub.docker.com/_/${repo}`
					: `https://hub.docker.com/r/${namespace}/${repo}`;

			await editReply(interaction, client, {
				components: [
					baseContainer([
						TextDisplay(`### ${fullName}`),
						Separator(),
						TextDisplay(lines),
						Separator(),
						ActionRow([linkButton(t(locale, "info.docker.openBtn"), hubUrl)]),
					]),
				],
				flags: MessageFlags.IsComponentsV2,
			});
		} catch {
			await editReply(interaction, client, {
				components: [
					errorContainer(
						t(locale, "info.docker.notFound", { image: raw.slice(0, 64) }),
						locale,
					),
				],
				flags: MessageFlags.IsComponentsV2,
			});
		}
	},
};

export default command;
