/**
 * Credits: The OpenUwU Project
 * Author:  @bre4d777 and collaborators
 * Project: Assistant Chawn
 * github.com/openUwU/assistant-chawn
 */

import { loadModulesFromDir } from "../lib/loader.js";
import type { BotEvent } from "../types/index.js";

export async function loadEvents(): Promise<BotEvent[]> {
	const mods = await loadModulesFromDir<{ default?: BotEvent }>(
		import.meta.url,
	);
	const loaded: BotEvent[] = [];
	for (const mod of mods) {
		if (mod.default?.name) {
			loaded.push(mod.default);
		}
	}
	return loaded;
}
