/**
 * Credits: The OpenUwU Project
 * Author:  @bre4d777 and collaborators
 * Project: Assistant Chawn
 * github.com/openUwU/assistant-chawn
 */

export type { Command } from "../discord/client.js";

export interface BotEvent<K extends string = string> {
	name: K;
	once?: boolean;
	execute: (...args: any[]) => Promise<void> | void;
}
