/**
 * Credits: The OpenUwU Project
 * Author:  @bre4d777 and collaborators
 * Project: Assistant Chawn
 * github.com/openUwU/assistant-chawn
 */

import type { BotClient } from "../discord/client.js";
import type { APIInteraction } from "../discord/types.js";

export type InteractionHandlerFn = (
	interaction: APIInteraction,
	client: BotClient,
) => Promise<void>;

export interface InteractionHandlerObject {
	skipAutoDefer?: boolean;
	execute: InteractionHandlerFn;
}

export type InteractionHandler =
	InteractionHandlerFn | InteractionHandlerObject;
