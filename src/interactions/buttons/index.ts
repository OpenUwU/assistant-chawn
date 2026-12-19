/**
 * Credits: The OpenUwU Project
 * Author:  @bre4d777 and collaborators
 * Project: Assistant Chawn
 * github.com/openUwU/assistant-chawn
 */

import { loadModulesFromDir } from "../../lib/loader.js";
import type { InteractionHandler } from "../types.js";

export async function loadButtonHandlers(): Promise<
	Record<string, InteractionHandler>
> {
	const mods = await loadModulesFromDir<
		Record<string, Record<string, InteractionHandler> | undefined>
	>(import.meta.url);
	const merged: Record<string, InteractionHandler> = {};
	for (const mod of mods) {
		for (const exported of Object.values(mod)) {
			if (exported && typeof exported === "object") {
				Object.assign(merged, exported);
			}
		}
	}
	return merged;
}
