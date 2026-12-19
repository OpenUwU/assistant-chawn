/**
 * Credits: The OpenUwU Project
 * Author:  @bre4d777 and collaborators
 * Project: Assistant Chawn
 * github.com/openUwU/assistant-chawn
 */

import type { Command } from "../discord/client.js";
import { loadModulesFromDir } from "../lib/loader.js";

export async function loadCommands(): Promise<Command[]> {
	const mods = await loadModulesFromDir<{ default?: Command }>(
		import.meta.url,
		{ recursive: true },
	);
	const loaded: Command[] = [];
	for (const mod of mods) {
		if (mod.default?.data) {
			loaded.push(mod.default);
		}
	}
	return loaded;
}
