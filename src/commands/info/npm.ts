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
	errorContainer,
	linkButton,
	Separator,
	TextDisplay,
} from "../../utils/components.js";
import { popcatJson } from "../../utils/popcat.js";

interface NpmPackage {
	name?: string;
	version?: string;
	description?: string;
	keywords?: string;
	author?: string;
	author_email?: string;
	last_published?: string;
	maintainers?: string;
	repository?: string;
	downloads_this_year?: string | number;
}

const command: Command = {
	data: slashCommand(["info", "npm"], "Look up an npm package.", [
		stringOption("package", "Package name", true, { maxLength: 100 }),
	]),
	cooldown: 8_000,

	execute: async (interaction, client) => {
		const locale = resolveLocale(interaction);
		const pkg = (getStringOption(interaction, "package") ?? "").trim();
		if (!pkg) {
			await editReply(interaction, client, {
				components: [
					errorContainer(t(locale, "info.npm.missingPackage"), locale),
				],
				flags: MessageFlags.IsComponentsV2,
			});
			return;
		}

		try {
			const data = await popcatJson<NpmPackage>(
				`/npm?q=${encodeURIComponent(pkg)}`,
			);

			const name = data.name || pkg;
			const lines = [
				data.description ? `> ${data.description.slice(0, 300)}` : null,
				`**${t(locale, "info.npm.version")}:** \`${data.version ?? t(locale, "info.npm.unknown")}\``,
				data.author
					? `**${t(locale, "info.npm.author")}:** ${data.author}`
					: null,
				data.downloads_this_year
					? `**${t(locale, "info.npm.downloads1y")}:** ${data.downloads_this_year}`
					: null,
				data.keywords && data.keywords !== "None"
					? `**${t(locale, "info.npm.keywords")}:** ${data.keywords.slice(0, 200)}`
					: null,
			]
				.filter(Boolean)
				.join("\n");

			const npmUrl = `https://www.npmjs.com/package/${encodeURIComponent(name)}`;
			const children = [
				TextDisplay(`### ${name.slice(0, 200)}`),
				Separator(),
				TextDisplay(lines.slice(0, 3800)),
				...(npmUrl.length <= 512
					? [
							Separator(),
							ActionRow([
								linkButton(t(locale, "info.npm.npmBtn").slice(0, 80), npmUrl),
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
						t(locale, "info.npm.notFound", { pkg: pkg.slice(0, 64) }),
						locale,
					),
				],
				flags: MessageFlags.IsComponentsV2,
			});
		}
	},
};

export default command;
