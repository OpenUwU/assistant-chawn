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
	errorContainer,
	linkButton,
} from "../../utils/components.js";

function validateHttpUrl(raw: string): string | null {
	const trimmed = raw.trim();
	if (!trimmed || trimmed.length > 512 || /\s/.test(trimmed)) {
		return null;
	}
	try {
		const parsed = new URL(trimmed);
		if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
			return null;
		}
		return parsed.toString();
	} catch {
		return null;
	}
}

const command: Command = {
	data: slashCommand(["utility", "button"], "Create a clickable link button.", [
		stringOption("label", "Button label (max 80 chars)", true),
		stringOption("url", "Destination http(s) URL", true),
		stringOption("text", "Optional message text above the button", false),
	]),

	cooldown: 5_000,
	execute: async (interaction: APIInteraction, client: BotClient) => {
		const locale = resolveLocale(interaction);
		const label = (getStringOption(interaction, "label") ?? "")
			.replace(/[\r\n]+/g, " ")
			.trim()
			.slice(0, 80);
		const rawUrl = getStringOption(interaction, "url") ?? "";
		const url = validateHttpUrl(rawUrl);
		const text = (getStringOption(interaction, "text") ?? "")
			.trim()
			.slice(0, 500);

		if (!label) {
			await editReply(interaction, client, {
				components: [
					errorContainer(t(locale, "utility.button.invalidLabel"), locale),
				],
				flags: MessageFlags.IsComponentsV2,
			});
			return;
		}

		if (!url) {
			await editReply(interaction, client, {
				components: [
					errorContainer(t(locale, "utility.button.invalidUrl"), locale),
				],
				flags: MessageFlags.IsComponentsV2,
			});
			return;
		}

		await editReply(interaction, client, {
			content: text || undefined,
			components: [ActionRow([linkButton(label, url)])],
		});
	},
};

export default command;
