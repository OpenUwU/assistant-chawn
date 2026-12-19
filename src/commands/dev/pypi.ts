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

interface PyPiResponse {
	info?: {
		name?: string;
		version?: string;
		summary?: string;
		author?: string;
		license?: string;
		requires_python?: string;
		package_url?: string;
	};
}

const command: Command = {
	data: slashCommand(["dev", "pypi"], "Look up a Python package on PyPI.", [
		stringOption("package", "PyPI package name", true),
	]),
	cooldown: 5_000,

	execute: async (interaction: APIInteraction, client: BotClient) => {
		const locale = resolveLocale(interaction);
		const pkg = (getStringOption(interaction, "package") ?? "").trim();

		if (!pkg) {
			await editReply(interaction, client, {
				components: [errorContainer(t(locale, "info.pypi.missingPkg"), locale)],
				flags: MessageFlags.IsComponentsV2,
			});
			return;
		}

		try {
			const data = await fetchJson<PyPiResponse>(
				`https://pypi.org/pypi/${encodeURIComponent(pkg)}/json`,
			);
			const info = data.info;
			if (!info?.name) {
				throw new Error("Not found");
			}

			const na = t(locale, "info.pypi.na");
			const author = (info.author || na).slice(0, 120);
			const license = (info.license || na).slice(0, 120);
			const lines = [
				`>>> ${(info.summary || t(locale, "info.pypi.noDesc")).slice(0, 500)}`,
				`**${t(locale, "info.pypi.version")}:** \`${(info.version ?? na).slice(0, 64)}\``,
				`**${t(locale, "info.pypi.author")}:** ${author}`,
				`**${t(locale, "info.pypi.license")}:** ${license}`,
				info.requires_python
					? `**${t(locale, "info.pypi.python")}:** \`${info.requires_python.slice(0, 120)}\``
					: null,
			]
				.filter(Boolean)
				.join("\n")
				.slice(0, 4000);

			const url =
				info.package_url ||
				`https://pypi.org/project/${encodeURIComponent(info.name)}/`;

			const children = [
				TextDisplay(`### ${info.name.slice(0, 200)}`),
				Separator(),
				TextDisplay(lines),
			];

			if (url.length <= 512) {
				children.push(
					Separator(),
					ActionRow([linkButton(t(locale, "info.pypi.openBtn"), url)]),
				);
			}

			await editReply(interaction, client, {
				components: [baseContainer(children)],
				flags: MessageFlags.IsComponentsV2,
			});
		} catch {
			await editReply(interaction, client, {
				components: [
					errorContainer(
						t(locale, "info.pypi.notFound", { pkg: pkg.slice(0, 64) }),
						locale,
					),
				],
				flags: MessageFlags.IsComponentsV2,
			});
		}
	},
};

export default command;
