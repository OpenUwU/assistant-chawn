/**
 * Credits: The OpenUwU Project
 * Author:  @bre4d777 and collaborators
 * Project: Assistant Chawn
 * github.com/openUwU/assistant-chawn
 */

import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { getUserLanguage, type SupportedLocale } from "../db/users.js";
import type { APIInteraction } from "../discord/types.js";
import { logger } from "../utils/logger.js";
import { getInteractionUser } from "./interactions.js";

const VAR_RE = /\{([a-zA-Z0-9_]+)\}/g;

type LocaleTree = Record<string, unknown>;

export const LOCALES_DIR = (() => {
	const adjacent = fileURLToPath(new URL("../../locales", import.meta.url));
	if (existsSync(adjacent)) return adjacent;
	return fileURLToPath(new URL("../../../locales", import.meta.url));
})();

const SUPPORTED_LOCALES: readonly SupportedLocale[] = [
	"en",
	"es",
	"fr",
	"pt",
	"de",
	"ja",
	"hi",
];

function loadLocaleTrees(): Record<
	SupportedLocale,
	Record<string, LocaleTree>
> {
	const result = {} as Record<SupportedLocale, Record<string, LocaleTree>>;

	for (const locale of SUPPORTED_LOCALES) {
		const dir = join(LOCALES_DIR, locale);
		const namespaces: Record<string, LocaleTree> = {};
		if (existsSync(dir)) {
			for (const file of readdirSync(dir)) {
				if (!file.endsWith(".json") || file === "commands.json") continue;
				const ns = file.slice(0, -5);
				const filePath = join(dir, file);
				try {
					namespaces[ns] = JSON.parse(
						readFileSync(filePath, "utf8"),
					) as LocaleTree;
				} catch (err) {
					logger.error(
						`Failed to load locale file "${locale}/${file}": ${(err as Error).message}`,
					);
				}
			}
		}
		result[locale] = namespaces;
	}

	return result;
}

const LOCALES = loadLocaleTrees();

export const LANGUAGE_NAMES: Record<SupportedLocale, string> = {
	en: "English",
	es: "Español",
	fr: "Français",
	pt: "Português",
	de: "Deutsch",
	ja: "日本語",
	hi: "हिन्दी",
};

function lookupKey(
	bundle: Record<string, LocaleTree>,
	key: string,
): string | null {
	const parts = key.split(".");
	let cur: unknown = bundle;
	for (const part of parts) {
		if (!cur || typeof cur !== "object" || !Object.hasOwn(cur, part)) {
			return null;
		}
		cur = (cur as Record<string, unknown>)[part];
	}
	return typeof cur === "string" ? cur : null;
}

export function resolveLocale(interaction: APIInteraction): SupportedLocale {
	try {
		const userId = getInteractionUser(interaction).id;
		const saved = getUserLanguage(userId);
		if (saved) return saved;
	} catch {
		// fall through to Discord locale
	}

	const discordLocale = interaction.locale?.toLowerCase() ?? "";
	if (discordLocale.startsWith("es")) return "es";
	if (discordLocale.startsWith("fr")) return "fr";
	if (discordLocale.startsWith("pt")) return "pt";
	if (discordLocale.startsWith("de")) return "de";
	if (discordLocale.startsWith("ja")) return "ja";
	if (discordLocale.startsWith("hi")) return "hi";
	return "en";
}

export function t(
	locale: SupportedLocale,
	key: string,
	vars?: Record<string, string | number>,
): string {
	const raw =
		lookupKey(LOCALES[locale], key) ?? lookupKey(LOCALES.en, key) ?? key;
	if (!vars) return raw;
	return raw.replace(VAR_RE, (_, name: string) =>
		Object.hasOwn(vars, name) ? String(vars[name]) : `{${name}}`,
	);
}
