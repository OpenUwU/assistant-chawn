/**
 * Credits: The OpenUwU Project
 * Author:  @bre4d777 and collaborators
 * Project: Assistant Chawn
 * github.com/openUwU/assistant-chawn
 */

import { slashCommand } from "../../discord/builders.js";
import type { BotClient } from "../../discord/client.js";
import { type APIInteraction, MessageFlags } from "../../discord/types.js";
import { resolveLocale, t } from "../../lib/i18n.js";
import { editReply } from "../../lib/interactions.js";
import type { Command } from "../../types/index.js";
import {
	baseContainer,
	Collapsible,
	errorContainer,
	Separator,
	TextDisplay,
} from "../../utils/components.js";
import { fetchJson } from "../../utils/http.js";

interface IssLocationResponse {
	latitude?: number;
	longitude?: number;
	altitude?: number;
	velocity?: number;
	visibility?: string;
	timestamp?: number;
}

interface AstrosResponse {
	number?: number;
	people?: { name: string; craft: string }[];
}

const command: Command = {
	data: slashCommand(
		["media", "iss"],
		"View the International Space Station's live position and crew.",
	),
	cooldown: 10_000,

	execute: async (interaction: APIInteraction, client: BotClient) => {
		const locale = resolveLocale(interaction);

		try {
			const [issRes, astrosRes] = await Promise.allSettled([
				fetchJson<IssLocationResponse>(
					"https://api.wheretheiss.at/v1/satellites/25544",
				),
				fetchJson<AstrosResponse>("http://api.open-notify.org/astros.json"),
			]);

			if (issRes.status !== "fulfilled") {
				throw new Error("ISS API failed");
			}

			const iss = issRes.value;
			const lines = [
				`- **${t(locale, "info.iss.coords")}:** \`${(iss.latitude ?? 0).toFixed(4)}°, ${(iss.longitude ?? 0).toFixed(4)}°\``,
				`- **${t(locale, "info.iss.altitude")}:** \`${(iss.altitude ?? 0).toFixed(1)} km\``,
				`- **${t(locale, "info.iss.velocity")}:** \`${Math.round(iss.velocity ?? 0).toLocaleString()} km/h\``,
				iss.visibility
					? `- **${t(locale, "info.iss.visibility")}:** ${iss.visibility}`
					: null,
				iss.timestamp
					? `- **${t(locale, "info.iss.updated")}:** <t:${iss.timestamp}:R>`
					: null,
			]
				.filter(Boolean)
				.join("\n");

			const children = [
				TextDisplay(`### ${t(locale, "info.iss.title")}`),
				Separator(),
				TextDisplay(lines),
			];

			if (
				astrosRes.status === "fulfilled" &&
				Array.isArray(astrosRes.value.people) &&
				astrosRes.value.people.length > 0
			) {
				const people = astrosRes.value.people;
				const crewText = people
					.slice(0, 20)
					.map((p) => `- **${p.name}** (${p.craft})`)
					.join("\n");
				children.push(
					Collapsible([
						{
							label: t(locale, "info.iss.crew", {
								count: String(people.length),
							}),
							expanded: false,
							components: [TextDisplay(crewText)],
						},
					]),
				);
			}

			await editReply(interaction, client, {
				components: [baseContainer(children)],
				flags: MessageFlags.IsComponentsV2,
			});
		} catch {
			await editReply(interaction, client, {
				components: [errorContainer(t(locale, "info.iss.fetchError"), locale)],
				flags: MessageFlags.IsComponentsV2,
			});
		}
	},
};

export default command;
