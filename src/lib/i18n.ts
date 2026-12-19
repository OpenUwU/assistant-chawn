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
import frCommon from "../locales/fr/common.json" with { type: "json" };
import frConfig from "../locales/fr/config.json" with { type: "json" };
import frCrypto from "../locales/fr/crypto.json" with { type: "json" };
import frFun from "../locales/fr/fun.json" with { type: "json" };
import frInfo from "../locales/fr/info.json" with { type: "json" };
import frUtility from "../locales/fr/utility.json" with { type: "json" };
import ptCommon from "../locales/pt/common.json" with { type: "json" };
import ptConfig from "../locales/pt/config.json" with { type: "json" };
import ptCrypto from "../locales/pt/crypto.json" with { type: "json" };
import ptFun from "../locales/pt/fun.json" with { type: "json" };
import ptInfo from "../locales/pt/info.json" with { type: "json" };
import ptUtility from "../locales/pt/utility.json" with { type: "json" };
import deCommon from "../locales/de/common.json" with { type: "json" };
import deConfig from "../locales/de/config.json" with { type: "json" };
import deCrypto from "../locales/de/crypto.json" with { type: "json" };
import deFun from "../locales/de/fun.json" with { type: "json" };
import deInfo from "../locales/de/info.json" with { type: "json" };
import deUtility from "../locales/de/utility.json" with { type: "json" };
import jaCommon from "../locales/ja/common.json" with { type: "json" };
import jaConfig from "../locales/ja/config.json" with { type: "json" };
import jaCrypto from "../locales/ja/crypto.json" with { type: "json" };
import jaFun from "../locales/ja/fun.json" with { type: "json" };
import jaInfo from "../locales/ja/info.json" with { type: "json" };
import jaUtility from "../locales/ja/utility.json" with { type: "json" };
import hiCommon from "../locales/hi/common.json" with { type: "json" };
import hiConfig from "../locales/hi/config.json" with { type: "json" };
import hiCrypto from "../locales/hi/crypto.json" with { type: "json" };
import hiFun from "../locales/hi/fun.json" with { type: "json" };
import hiInfo from "../locales/hi/info.json" with { type: "json" };
import hiUtility from "../locales/hi/utility.json" with { type: "json" };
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
	fr: {
		common: frCommon,
		config: frConfig,
		info: frInfo,
		utility: frUtility,
		fun: frFun,
		crypto: frCrypto,
	},
	pt: {
		common: ptCommon,
		config: ptConfig,
		info: ptInfo,
		utility: ptUtility,
		fun: ptFun,
		crypto: ptCrypto,
	},
	de: {
		common: deCommon,
		config: deConfig,
		info: deInfo,
		utility: deUtility,
		fun: deFun,
		crypto: deCrypto,
	},
	ja: {
		common: jaCommon,
		config: jaConfig,
		info: jaInfo,
		utility: jaUtility,
		fun: jaFun,
		crypto: jaCrypto,
	},
	hi: {
		common: hiCommon,
		config: hiConfig,
		info: hiInfo,
		utility: hiUtility,
		fun: hiFun,
		crypto: hiCrypto,
	},
};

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
