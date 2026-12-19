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
} from "../../utils/components.js";

interface WikiSummary {
	title?: string;
	description?: string;
	extract?: string;
	thumbnail?: { source?: string };
	content_urls?: { desktop?: { page?: string } };
}

const command: Command = {
	data: slashCommand(["info", "wikipedia"], "Look up a Wikipedia summary.", [
		stringOption("topic", "Topic or article title", true, { maxLength: 150 }),
	]),
	cooldown: 8_000,

	execute: async (interaction, client) => {
		const locale = resolveLocale(interaction);
		const topic = (getStringOption(interaction, "topic") ?? "").trim();
		if (!topic) {
			await editReply(interaction, client, {
				components: [
					errorContainer(t(locale, "info.wikipedia.missingTopic"), locale),
				],
				flags: MessageFlags.IsComponentsV2,
			});
			return;
		}

		try {
			const res = await fetch(
				`https://en.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(topic.replace(/\s+/g, "_"))}`,
				{
					headers: { "User-Agent": "AssistantChawn/1.0" },
					signal: AbortSignal.timeout(10_000),
				},
			);
			if (!res.ok) {
				await res.body?.cancel().catch(() => {});
				throw new Error(`HTTP ${res.status}`);
			}

			const data = (await res.json()) as WikiSummary;
			if (!data.extract) throw new Error("No summary found");

			const header = TextDisplay(`### ${data.title ?? topic}`);
			const body = TextDisplay(
				[
					data.description ? `-# ${data.description}` : null,
					data.extract.slice(0, 1500),
				]
					.filter(Boolean)
					.join("\n"),
			);

			const rawPageUrl = data.content_urls?.desktop?.page;
			const pageUrl =
				rawPageUrl && /^https?:\/\//i.test(rawPageUrl) ? rawPageUrl : null;
			const rawThumb = data.thumbnail?.source;
			const thumb =
				rawThumb && /^https?:\/\//i.test(rawThumb) ? rawThumb : null;
			const children = [
				thumb
					? baseSection([header, body], Thumbnail("article", thumb))
					: header,
				...(!thumb ? [Separator(), body] : []),
				...(pageUrl
					? [
							Separator(),
							ActionRow([
								linkButton(t(locale, "info.wikipedia.readBtn"), pageUrl),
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
						t(locale, "info.wikipedia.notFound", {
							topic: topic.slice(0, 64),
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
