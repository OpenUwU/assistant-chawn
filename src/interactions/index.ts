/**
 * Credits: The OpenUwU Project
 * Author:  @bre4d777 and collaborators
 * Project: Assistant Chawn
 * github.com/openUwU/assistant-chawn
 */

import { extname } from "node:path";
import { fileURLToPath } from "node:url";
import { loadHandlerEntries } from "./loader.js";
import type { InteractionHandler } from "./types.js";

export type { InteractionHandler } from "./types.js";

export const interactionHandlers: Record<string, InteractionHandler> = {};

export async function loadInteractionHandlers(): Promise<
	Record<string, InteractionHandler>
> {
	const ext = extname(fileURLToPath(import.meta.url)) || ".js";
	const categories = ["buttons", "menus", "modals"] as const;
	const loaded = await Promise.all(
		categories.map(async (category) => ({
			category,
			entries: await loadHandlerEntries(
				new URL(`./${category}/index${ext}`, import.meta.url).href,
			),
		})),
	);
	const merged = new Map<
		string,
		{ handler: InteractionHandler; source: string }
	>();
	for (const { category, entries } of loaded) {
		for (const [customId, entry] of entries) {
			const existing = merged.get(customId);
			if (existing) {
				throw new Error(
					`Duplicate interaction handler "${customId}" across categories in ${existing.source} and ${entry.source} (category ${category}).`,
				);
			}
			merged.set(customId, entry);
		}
	}
	for (const key of Object.keys(interactionHandlers)) {
		delete interactionHandlers[key];
	}
	for (const [customId, entry] of merged) {
		interactionHandlers[customId] = entry.handler;
	}
	return interactionHandlers;
}

export function getInteractionHandler(
	customId: string,
): InteractionHandler | null {
	if (Object.hasOwn(interactionHandlers, customId)) {
		return interactionHandlers[customId];
	}

	const colonIndex = customId.indexOf(":");
	if (colonIndex !== -1) {
		const baseAction = customId.substring(0, colonIndex);
		if (Object.hasOwn(interactionHandlers, baseAction)) {
			return interactionHandlers[baseAction];
		}
	}

	return null;
}
