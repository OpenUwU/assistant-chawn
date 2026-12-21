/**
 * Credits: The OpenUwU Project
 * Author:  @bre4d777 and collaborators
 * Project: Assistant Chawn
 * github.com/openUwU/assistant-chawn
 */

import { MemoryCache } from "./cache.js";

interface CooldownEntry {
	token: number;
}

export class Cooldown {
	private cache: MemoryCache<CooldownEntry>;
	private nextToken = 0;

	constructor(sweepIntervalMs = 60000) {
		this.cache = new MemoryCache<CooldownEntry>(sweepIntervalMs);
	}

	getCooldown(userId: string): number {
		const ttl = this.cache.ttl(userId);
		if (ttl === undefined || ttl === null) {
			return 0;
		}
		return ttl;
	}

	applyCooldown(userId: string, durationMs: number): number | undefined {
		if (durationMs <= 0) {
			this.cache.delete(userId);
			return undefined;
		}
		const token = ++this.nextToken;
		this.cache.set(userId, { token }, durationMs);
		return token;
	}

	hasCooldown(userId: string): boolean {
		return this.getCooldown(userId) > 0;
	}

	clearCooldown(userId: string, token?: number): void {
		if (token !== undefined) {
			const entry = this.cache.peek(userId);
			if (entry?.token !== token) return;
		}
		this.cache.delete(userId);
	}

	destroy(): void {
		this.cache.destroy();
	}
}
