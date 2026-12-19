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
	baseContainer,
	baseSection,
	errorContainer,
	Separator,
	TextDisplay,
	Thumbnail,
	ThumbnailSize,
} from "../../utils/components.js";
import { popcatJson } from "../../utils/popcat.js";

interface ColorInfo {
	hex?: string;
	name?: string;
	rgb?: string;
	hsl_string?: string;
	color_image?: string;
	brightened?: string;
}

const command: Command = {
	data: slashCommand(
		["info", "color"],
		"Inspect a hex color or generate a random color.",
		[stringOption("hex", "Hex color (e.g. ffcc99 or #5865f2)", false)],
	),
	cooldown: 5_000,

	execute: async (interaction, client) => {
		const locale = resolveLocale(interaction);
		const rawHex = getStringOption(interaction, "hex")?.trim();
		let endpoint = "/randomcolor";

		if (rawHex) {
			const clean = rawHex.replace(/^#/, "");
			if (!/^[0-9a-fA-F]{6}$/.test(clean)) {
				await editReply(interaction, client, {
					components: [
						errorContainer(t(locale, "info.color.invalidHex"), locale),
					],
					flags: MessageFlags.IsComponentsV2,
				});
				return;
			}
			endpoint = `/color/${clean}`;
		}

		try {
			const c = await popcatJson<ColorInfo>(endpoint);
			const hexClean = (c.hex ?? "#5865f2").replace(/^#/, "");
			const accent = Number.parseInt(hexClean, 16);
			const na = t(locale, "info.color.na");

			const headerText = `### ${c.name || t(locale, "info.color.defaultName")} (${c.hex ?? ""})`;
			const header = TextDisplay(headerText.slice(0, 4000));
			const detailsText = [
				`**${t(locale, "info.color.hex")}:** \`${c.hex ?? na}\``,
				`**${t(locale, "info.color.rgb")}:** \`${c.rgb ?? na}\``,
				c.hsl_string
					? `**${t(locale, "info.color.hsl")}:** \`${c.hsl_string}\``
					: null,
				c.brightened
					? `**${t(locale, "info.color.brightened")}:** \`${c.brightened}\``
					: null,
			]
				.filter(Boolean)
				.join("\n")
				.slice(0, 3800);
			const details = TextDisplay(detailsText || na);

			const rawColorImage = c.color_image?.trim();
			const colorImage =
				rawColorImage &&
				/^https?:\/\/\S+$/i.test(rawColorImage) &&
				rawColorImage.length <= 2048
					? rawColorImage
					: null;
			const children = colorImage
				? [
						baseSection(
							[header, details],
							Thumbnail("color", colorImage, ThumbnailSize.Small),
						),
					]
				: [header, Separator(), details];

			await editReply(interaction, client, {
				components: [
					baseContainer(
						children,
						Number.isInteger(accent) && accent >= 0 && accent <= 0xffffff
							? accent
							: undefined,
					),
				],
				flags: MessageFlags.IsComponentsV2,
			});
		} catch {
			await editReply(interaction, client, {
				components: [
					errorContainer(t(locale, "info.color.fetchError"), locale),
				],
				flags: MessageFlags.IsComponentsV2,
			});
		}
	},
};

export default command;
