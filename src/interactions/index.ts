/**
 * Credits: The OpenUwU Project
 * Author:  @bre4d777 and collaborators
 * Project: Assistant Chawn
 * github.com/openUwU/assistant-chawn
 */

import { loadButtonHandlers } from "./buttons/index.js";
import { loadMenuHandlers } from "./menus/index.js";
import { loadModalHandlers } from "./modals/index.js";
import type { InteractionHandler } from "./types.js";

export type { InteractionHandler } from "./types.js";

export const interactionHandlers: Record<string, InteractionHandler> = {};

export async function loadInteractionHandlers(): Promise<
	Record<string, InteractionHandler>
> {
	const [buttons, menus, modals] = await Promise.all([
		loadButtonHandlers(),
		loadMenuHandlers(),
		loadModalHandlers(),
	]);
	Object.assign(interactionHandlers, buttons, menus, modals);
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
