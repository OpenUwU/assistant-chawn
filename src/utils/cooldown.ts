/**
 * Credits: The OpenUwU Project
 * Author:  @bre4d777 and collaborators
 * Project: Assistant Chawn
 * github.com/openUwU/assistant-chawn
 */

import { Cooldown } from "../lib/cooldown.js";

export const DEFAULT_COOLDOWN_MS = 5000;
const cooldowns = new Cooldown();

export async function getRemainingCooldown(key: string): Promise<number> {
	return cooldowns.getCooldown(key);
}

export async function applyCooldown(
	key: string,
	durationMs = DEFAULT_COOLDOWN_MS,
): Promise<number | undefined> {
	if (durationMs <= 0) return undefined;
	return cooldowns.applyCooldown(key, durationMs);
}

export async function clearCooldown(
	key: string,
	token?: number,
): Promise<void> {
	cooldowns.clearCooldown(key, token);
}
