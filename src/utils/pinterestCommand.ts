/**
 * Credits: The OpenUwU Project
 * Author:  @bre4d777 and collaborators
 * Project: Assistant Chawn
 * github.com/openUwU/assistant-chawn
 */

import { mediaGallery } from "../discord/builders.js";
import type { BotClient } from "../discord/client.js";
import { type APIInteraction, MessageFlags } from "../discord/types.js";
import { resolveLocale, t } from "../lib/i18n.js";
import {
	editReply,
	getFocusedOption,
	getStringOption,
	respondAutocomplete,
} from "../lib/interactions.js";
import {
	baseContainer,
	errorContainer,
	Separator,
	TextDisplay,
} from "./components.js";
import {
	getPinterestScraper,
	matchStyleNames,
	normalizeStyle,
	type PinterestCategory,
	PinterestValidationError,
} from "./pinterest.js";

export const PINTEREST_COMMAND_COOLDOWN_MS = 60_000;
export const PINTEREST_IMAGE_COUNT = 10;

export async function autocompletePinterestStyle(
	interaction: APIInteraction,
	client: BotClient,
): Promise<void> {
	const focused = getFocusedOption(interaction);
	if (!focused || focused.name !== "style") {
		await respondAutocomplete(interaction, client, []);
		return;
	}
	const choices = matchStyleNames(focused.value).map((name) => ({
		name,
		value: name,
	}));
	await respondAutocomplete(interaction, client, choices);
}

function validImageUrl(url: unknown): url is string {
	return (
		typeof url === "string" &&
		url.length > 0 &&
		url.length <= 2048 &&
		/^https?:\/\/\S+$/i.test(url)
	);
}

export async function executePinterestMedia(
	interaction: APIInteraction,
	client: BotClient,
	category: PinterestCategory,
): Promise<void> {
	const locale = resolveLocale(interaction);
	const rawStyle = (getStringOption(interaction, "style") ?? "").trim();

	let style: string;
	try {
		style = normalizeStyle(rawStyle);
	} catch (err) {
		const message =
			err instanceof PinterestValidationError
				? t(locale, `info.${category}.unknownStyle`, {
						style: rawStyle.slice(0, 64) || "?",
					})
				: t(locale, `info.${category}.fetchError`, {
						style: rawStyle.slice(0, 64) || "?",
					});
		await editReply(interaction, client, {
			components: [errorContainer(message, locale)],
			flags: MessageFlags.IsComponentsV2,
		});
		return;
	}

	try {
		const result = await getPinterestScraper().randomImages(
			category,
			style,
			PINTEREST_IMAGE_COUNT,
		);
		const usable = result.images
			.filter((image) => validImageUrl(image.image_url))
			.slice(0, PINTEREST_IMAGE_COUNT);

		if (usable.length === 0) {
			await editReply(interaction, client, {
				components: [
					errorContainer(
						t(locale, `info.${category}.empty`, { style }),
						locale,
					),
				],
				flags: MessageFlags.IsComponentsV2,
			});
			return;
		}

		const gallery = usable.map((image) => ({
			media: { url: image.image_url as string },
			...(image.title && image.title.trim()
				? { description: image.title.trim().slice(0, 1024) }
				: {}),
		}));

		await editReply(interaction, client, {
			components: [
				baseContainer([
					TextDisplay(`### ${t(locale, `info.${category}.title`, { style })}`),
					TextDisplay(
						t(locale, `info.${category}.footer`, {
							count: usable.length,
							style,
						}),
					),
					Separator(),
					mediaGallery(gallery),
				]),
			],
			flags: MessageFlags.IsComponentsV2,
		});
	} catch {
		await editReply(interaction, client, {
			components: [
				errorContainer(
					t(locale, `info.${category}.fetchError`, { style }),
					locale,
				),
			],
			flags: MessageFlags.IsComponentsV2,
		});
	}
}
