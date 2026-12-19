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
	errorContainer,
	linkButton,
} from "../../utils/components.js";

function isValidHttpUrl(value: string): boolean {
	try {
		const u = new URL(value);
		return u.protocol === "http:" || u.protocol === "https:";
	} catch {
		return false;
	}
}

const command: Command = {
	data: slashCommand(["utility", "shorten"], "Shorten a URL using is.gd.", [
		stringOption("url", "URL to shorten", true, { maxLength: 1000 }),
	]),
	cooldown: 10_000,

	execute: async (interaction, client) => {
		const locale = resolveLocale(interaction);
		const url = (getStringOption(interaction, "url") ?? "").trim();
		if (!isValidHttpUrl(url)) {
			await editReply(interaction, client, {
				components: [
					errorContainer(t(locale, "utility.shorten.invalidUrl"), locale),
				],
				flags: MessageFlags.IsComponentsV2,
			});
			return;
		}

		try {
			const res = await fetch(
				`https://is.gd/create.php?format=json&url=${encodeURIComponent(url)}`,
				{ signal: AbortSignal.timeout(10_000) },
			);
			if (!res.ok) {
				await res.body?.cancel().catch(() => {});
				throw new Error(`HTTP ${res.status}`);
			}

			const data = (await res.json()) as {
				shorturl?: string;
				errormessage?: string;
			};
			if (
				!data.shorturl ||
				data.shorturl.length > 512 ||
				!isValidHttpUrl(data.shorturl)
			) {
				throw new Error(
					data.errormessage || t(locale, "utility.shorten.couldNotShorten"),
				);
			}

			await editReply(interaction, client, {
				content: data.shorturl,
				components: [
					ActionRow([
						linkButton(t(locale, "utility.shorten.openLink"), data.shorturl),
					]),
				],
			});
		} catch (err) {
			const msg = (
				err instanceof Error && err.message
					? err.message
					: t(locale, "utility.shorten.failed")
			).slice(0, 500);
			await editReply(interaction, client, {
				components: [errorContainer(msg, locale)],
				flags: MessageFlags.IsComponentsV2,
			});
		}
	},
};

export default command;
