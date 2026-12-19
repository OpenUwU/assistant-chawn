/**
 * Credits: The OpenUwU Project
 * Author:  @bre4d777 and collaborators
 * Project: Assistant Chawn
 * github.com/openUwU/assistant-chawn
 */

import { MemoryCache } from "./cache.js";

export class Cooldown {
	private cache: MemoryCache<number>;

	constructor(sweepIntervalMs = 60000) {
		this.cache = new MemoryCache<number>(sweepIntervalMs);
	}

	getCooldown(userId: string): number {
		const ttl = this.cache.ttl(userId);
		if (ttl === undefined || ttl === null) {
			return 0;
		}
		return ttl;
	}

	applyCooldown(userId: string, durationMs: number): void {
		if (durationMs <= 0) {
			this.cache.delete(userId);
			return;
		}
		const expiresAt = Date.now() + durationMs;
		this.cache.set(userId, expiresAt, durationMs);
	}

	hasCooldown(userId: string): boolean {
		return this.getCooldown(userId) > 0;
	}

	clearCooldown(userId: string): void {
		this.cache.delete(userId);
	}

	destroy(): void {
		this.cache.destroy();
	}
}
