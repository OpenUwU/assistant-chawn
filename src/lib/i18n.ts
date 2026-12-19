/**
 * Credits: The OpenUwU Project
 * Author:  @bre4d777 and collaborators
 * Project: Assistant Chawn
 * github.com/openUwU/assistant-chawn
 */

import { getUserLanguage, type SupportedLocale } from "../db/users.js";
import type { APIInteraction } from "../discord/types.js";
import enCommon from "../locales/en/common.json" with { type: "json" };
import enConfig from "../locales/en/config.json" with { type: "json" };
import enCrypto from "../locales/en/crypto.json" with { type: "json" };
import enFun from "../locales/en/fun.json" with { type: "json" };
import enInfo from "../locales/en/info.json" with { type: "json" };
import enUtility from "../locales/en/utility.json" with { type: "json" };
import esCommon from "../locales/es/common.json" with { type: "json" };
import esConfig from "../locales/es/config.json" with { type: "json" };
import esCrypto from "../locales/es/crypto.json" with { type: "json" };
import esFun from "../locales/es/fun.json" with { type: "json" };
import esInfo from "../locales/es/info.json" with { type: "json" };
import esUtility from "../locales/es/utility.json" with { type: "json" };
import { getInteractionUser } from "./interactions.js";

const VAR_RE = /\{([a-zA-Z0-9_]+)\}/g;

type LocaleTree = Record<string, unknown>;

const LOCALES: Record<SupportedLocale, Record<string, LocaleTree>> = {
	en: {
		common: enCommon,
		config: enConfig,
		info: enInfo,
		utility: enUtility,
		fun: enFun,
		crypto: enCrypto,
	},
	es: {
		common: esCommon,
		config: esConfig,
		info: esInfo,
		utility: esUtility,
		fun: esFun,
		crypto: esCrypto,
	},
};

export const LANGUAGE_NAMES: Record<SupportedLocale, string> = {
	en: "English",
	es: "Español",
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
