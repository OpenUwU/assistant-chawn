/**
 * Credits: The OpenUwU Project
 * Author:  @bre4d777 and collaborators
 * Project: Assistant Chawn
 * github.com/openUwU/assistant-chawn
 */

import { readFileSync } from "node:fs";
import { join } from "node:path";
import type { SupportedLocale } from "../db/users.js";
import type {
	ApplicationCommandOption,
	RESTPostAPIApplicationCommandsJSONBody,
} from "../discord/types.js";
import { logger } from "../utils/logger.js";
import { LOCALES_DIR } from "./i18n.js";

interface LocalizedMeta {
	name?: string;
	description?: string;
}

interface CommandLocaleBundle {
	commands: Record<string, LocalizedMeta>;
	options: Record<string, LocalizedMeta>;
	choices: Record<string, string>;
}

const NON_EN_LOCALES = ["es", "fr", "pt", "de", "ja", "hi"] as const;

function loadCommandLocaleBundle(
	lang: Exclude<SupportedLocale, "en">,
): CommandLocaleBundle {
	const filePath = join(LOCALES_DIR, lang, "commands.json");
	try {
		return JSON.parse(readFileSync(filePath, "utf8")) as CommandLocaleBundle;
	} catch (err) {
		logger.error(
			`Failed to load command localizations for "${lang}": ${(err as Error).message}`,
		);
		return { commands: {}, options: {}, choices: {} };
	}
}

const BUNDLES = Object.fromEntries(
	NON_EN_LOCALES.map((lang) => [lang, loadCommandLocaleBundle(lang)]),
) as Record<Exclude<SupportedLocale, "en">, CommandLocaleBundle>;

const DISCORD_LOCALES: Record<
	Exclude<SupportedLocale, "en">,
	readonly string[]
> = {
	es: ["es-ES", "es-419"],
	fr: ["fr"],
	pt: ["pt-BR"],
	de: ["de"],
	ja: ["ja"],
	hi: ["hi"],
};

// Cut on a code point so an emoji is never split into a broken half.
function sliceSafe(value: string, maxLen: number): string {
	if (value.length <= maxLen) return value;
	let end = maxLen;
	const code = value.charCodeAt(end - 1);
	if (code >= 0xd800 && code <= 0xdbff) end -= 1;
	return value.slice(0, end);
}

function buildLocMap(
	getter: (bundle: CommandLocaleBundle) => string | undefined,
	maxLen: number,
	lowercase = false,
): Record<string, string> | undefined {
	const out: Record<string, string> = {};
	let hasAny = false;
	for (const lang of ["es", "fr", "pt", "de", "ja", "hi"] as const) {
		const raw = getter(BUNDLES[lang]);
		if (!raw) continue;
		const normalized = sliceSafe(lowercase ? raw.toLowerCase() : raw, maxLen);
		if (!normalized) continue;
		for (const discordLoc of DISCORD_LOCALES[lang]) {
			out[discordLoc] = normalized;
			hasAny = true;
		}
	}
	return hasAny ? out : undefined;
}

function localizeOptions(
	options: ApplicationCommandOption[] | undefined,
	parentPath: string,
): void {
	if (!options) return;
	for (const opt of options) {
		if (opt.type === 1 || opt.type === 2) {
			const subPath = `${parentPath}.${opt.name}`;
			const nameLocs = buildLocMap((b) => b.commands[subPath]?.name, 32, true);
			const descLocs = buildLocMap(
				(b) => b.commands[subPath]?.description,
				100,
			);
			if (nameLocs) opt.name_localizations = nameLocs;
			if (descLocs) opt.description_localizations = descLocs;
			localizeOptions(opt.options, subPath);
		} else {
			const nameLocs = buildLocMap((b) => b.options[opt.name]?.name, 32, true);
			const descLocs = buildLocMap(
				(b) => b.options[opt.name]?.description,
				100,
			);
			if (nameLocs) opt.name_localizations = nameLocs;
			if (descLocs) opt.description_localizations = descLocs;
			if (opt.choices) {
				for (const choice of opt.choices) {
					const choiceLocs = buildLocMap(
						(b) => b.choices[String(choice.value)],
						100,
					);
					if (choiceLocs) {
						choice.name_localizations = choiceLocs;
					}
				}
			}
		}
	}
}

export function getLocalizedCommandDescription(
	locale: SupportedLocale,
	fullName: string,
	fallback: string,
): string {
	if (locale === "en") return fallback;
	const key = fullName.trim().replace(/\s+/g, ".");
	return BUNDLES[locale].commands[key]?.description ?? fallback;
}

export function applyCommandLocalizations(
	payload: RESTPostAPIApplicationCommandsJSONBody[],
): RESTPostAPIApplicationCommandsJSONBody[] {
	for (const root of payload) {
		const isChatInput = (root.type ?? 1) === 1;
		const nameLocs = buildLocMap(
			(b) => b.commands[root.name]?.name,
			32,
			isChatInput,
		);
		const descLocs = buildLocMap(
			(b) => b.commands[root.name]?.description,
			100,
		);
		if (nameLocs) root.name_localizations = nameLocs;
		if (descLocs) root.description_localizations = descLocs;
		localizeOptions(root.options, root.name);
	}
	return payload;
}
