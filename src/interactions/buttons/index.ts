/**
 * Credits: The OpenUwU Project
 * Author:  @bre4d777 and collaborators
 * Project: Assistant Chawn
 * github.com/openUwU/assistant-chawn
 */

import { loadHandlerRecord } from "../loader.js";
import type { InteractionHandler } from "../types.js";

export async function loadButtonHandlers(): Promise<
	Record<string, InteractionHandler>
> {
	return loadHandlerRecord(import.meta.url);
}
