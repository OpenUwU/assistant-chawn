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
	baseContainer,
	baseSection,
	Collapsible,
	errorContainer,
	TextDisplay,
	Thumbnail,
	ThumbnailSize,
} from "../../utils/components.js";
import { fetchJson } from "../../utils/http.js";

interface PokeApiResponse {
	id?: number;
	name?: string;
	height?: number;
	weight?: number;
	types?: { type?: { name?: string } }[];
	abilities?: { ability?: { name?: string }; is_hidden?: boolean }[];
	stats?: { base_stat?: number; stat?: { name?: string } }[];
	sprites?: {
		other?: { "official-artwork"?: { front_default?: string | null } };
		front_default?: string | null;
	};
}

function capWord(s: string): string {
	return s.charAt(0).toUpperCase() + s.slice(1);
}

const command: Command = {
	data: slashCommand(
		["media", "pokedex"],
		"Look up a Pokémon in the Pokédex.",
		[
			stringOption(
				"pokemon",
				"Pokémon name or Pokédex ID (e.g. pikachu, 25)",
				true,
			),
		],
	),
	cooldown: 5_000,

	execute: async (interaction: APIInteraction, client: BotClient) => {
		const locale = resolveLocale(interaction);
		const raw = (getStringOption(interaction, "pokemon") ?? "")
			.trim()
			.toLowerCase();

		if (!raw || !/^[a-z0-9-]{1,50}$/.test(raw)) {
			await editReply(interaction, client, {
				components: [errorContainer(t(locale, "info.pokedex.invalid"), locale)],
				flags: MessageFlags.IsComponentsV2,
			});
			return;
		}

		try {
			const p = await fetchJson<PokeApiResponse>(
				`https://pokeapi.co/api/v2/pokemon/${encodeURIComponent(raw)}`,
			);
			if (!p.name || !p.id) throw new Error("Not found");

			const types = (p.types ?? [])
				.map((x) => x.type?.name)
				.filter(Boolean)
				.map((x) => capWord(x!))
				.join(", ");

			const abilities = (p.abilities ?? [])
				.map((a) =>
					a.ability?.name
						? `${capWord(a.ability.name.replace(/-/g, " "))}${a.is_hidden ? " *(Hidden)*" : ""}`
						: null,
				)
				.filter(Boolean)
				.join(", ");

			const metaLines = [
				`> **${t(locale, "info.pokedex.types")}:** ${types || "N/A"}`,
				`> **${t(locale, "info.pokedex.size")}:** ${((p.height ?? 0) / 10).toFixed(1)}m · ${((p.weight ?? 0) / 10).toFixed(1)}kg`,
				abilities
					? `> **${t(locale, "info.pokedex.abilities")}:** ${abilities}`
					: null,
			]
				.filter(Boolean)
				.join("\n");

			const sprite =
				p.sprites?.other?.["official-artwork"]?.front_default ||
				p.sprites?.front_default ||
				null;

			const title = `### #${p.id} · ${capWord(p.name)}`;
			const children = [
				sprite
					? baseSection(
							[TextDisplay(title), TextDisplay(metaLines)],
							Thumbnail(p.name, sprite, ThumbnailSize.Medium),
						)
					: TextDisplay(`${title}\n${metaLines}`),
			];

			const stats = p.stats ?? [];
			if (stats.length > 0) {
				let total = 0;
				const statLines = stats.map((s) => {
					const val = s.base_stat ?? 0;
					total += val;
					const label = (s.stat?.name ?? "stat")
						.replace("special-attack", "Sp. Atk")
						.replace("special-defense", "Sp. Def")
						.toUpperCase();
					return `- **${label}:** \`${val}\``;
				});
				statLines.push(
					`- **${t(locale, "info.pokedex.total")}:** **${total}**`,
				);
				children.push(
					Collapsible([
						{
							label: t(locale, "info.pokedex.stats"),
							expanded: true,
							components: [TextDisplay(statLines.join("\n"))],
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
				components: [
					errorContainer(
						t(locale, "info.pokedex.notFound", { pokemon: raw.slice(0, 50) }),
						locale,
					),
				],
				flags: MessageFlags.IsComponentsV2,
			});
		}
	},
};

export default command;
