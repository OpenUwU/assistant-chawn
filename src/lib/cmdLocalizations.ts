/**
 * Credits: The OpenUwU Project
 * Author:  @bre4d777 and collaborators
 * Project: Assistant Chawn
 * github.com/openUwU/assistant-chawn
 */

import type { SupportedLocale } from "../db/users.js";
import type {
	ApplicationCommandOption,
	RESTPostAPIApplicationCommandsJSONBody,
} from "../discord/types.js";
import esCommands from "../locales/es/commands.json" with { type: "json" };

interface LocalizedMeta {
	name?: string;
	description?: string;
}

interface CommandLocaleBundle {
	commands: Record<string, LocalizedMeta>;
	options: Record<string, LocalizedMeta>;
	choices: Record<string, string>;
}

const ES_BUNDLE = esCommands as CommandLocaleBundle;
const ES_LOCALES = ["es-ES", "es-419"] as const;

function makeLocMap(
	value: string,
	maxLen: number,
	lowercase = false,
): Record<string, string> {
	const normalized = (lowercase ? value.toLowerCase() : value).slice(0, maxLen);
	const out: Record<string, string> = {};
	for (const loc of ES_LOCALES) {
		out[loc] = normalized;
	}
	return out;
}

function localizeOptions(
	options: ApplicationCommandOption[] | undefined,
	parentPath: string,
): void {
	if (!options) return;
	for (const opt of options) {
		if (opt.type === 1 || opt.type === 2) {
			const subPath = `${parentPath}.${opt.name}`;
			const meta = ES_BUNDLE.commands[subPath];
			if (meta?.name) opt.name_localizations = makeLocMap(meta.name, 32, true);
			if (meta?.description) {
				opt.description_localizations = makeLocMap(meta.description, 100);
			}
			localizeOptions(opt.options, subPath);
		} else {
			const meta = ES_BUNDLE.options[opt.name];
			if (meta?.name) opt.name_localizations = makeLocMap(meta.name, 32, true);
			if (meta?.description) {
				opt.description_localizations = makeLocMap(meta.description, 100);
			}
			if (opt.choices) {
				for (const choice of opt.choices) {
					const locChoice = ES_BUNDLE.choices[String(choice.value)];
					if (locChoice) {
						choice.name_localizations = makeLocMap(locChoice, 100);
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
	if (locale !== "es") return fallback;
	const key = fullName.trim().replace(/\s+/g, ".");
	return ES_BUNDLE.commands[key]?.description ?? fallback;
}

export function applyCommandLocalizations(
	payload: RESTPostAPIApplicationCommandsJSONBody[],
): RESTPostAPIApplicationCommandsJSONBody[] {
	for (const root of payload) {
		const isChatInput = (root.type ?? 1) === 1;
		const meta = ES_BUNDLE.commands[root.name];
		if (meta?.name) {
			root.name_localizations = makeLocMap(meta.name, 32, isChatInput);
		}
		if (meta?.description) {
			root.description_localizations = makeLocMap(meta.description, 100);
		}
		localizeOptions(root.options, root.name);
	}
	return payload;
}
