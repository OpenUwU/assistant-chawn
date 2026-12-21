/**
 * Credits: The OpenUwU Project
 * Author:  @bre4d777 and collaborators
 * Project: Assistant Chawn
 * github.com/openUwU/assistant-chawn
 */

import { MemoryCache } from "./cache.js";

export class Cooldown {
	private cache: MemoryCache<number>;
	private tokens = new Map<string, number>();
	private nextToken = 0;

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

	applyCooldown(userId: string, durationMs: number): number | undefined {
		if (durationMs <= 0) {
			this.cache.delete(userId);
			this.tokens.delete(userId);
			return undefined;
		}
		const expiresAt = Date.now() + durationMs;
		this.cache.set(userId, expiresAt, durationMs);
		const token = ++this.nextToken;
		this.tokens.set(userId, token);
		return token;
	}

	hasCooldown(userId: string): boolean {
		return this.getCooldown(userId) > 0;
	}

	clearCooldown(userId: string, token?: number): void {
		if (token !== undefined && this.tokens.get(userId) !== token) return;
		this.cache.delete(userId);
		this.tokens.delete(userId);
	}

	destroy(): void {
		this.cache.destroy();
		this.tokens.clear();
	}
}
