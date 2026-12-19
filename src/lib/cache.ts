/**
 * Credits: The OpenUwU Project
 * Author:  @bre4d777 and collaborators
 * Project: Assistant Chawn
 * github.com/openUwU/assistant-chawn
 */

interface CacheEntry<T> {
	value: T;
	expiresAt: number | null;
}

/**
 * In-memory cache with TTL support and periodic sweep
 */
export class MemoryCache<T> {
	private store = new Map<string, CacheEntry<T>>();
	private sweepInterval: NodeJS.Timeout | null = null;

	constructor(sweepIntervalMs = 60000) {
		if (sweepIntervalMs > 0) {
			this.sweepInterval = setInterval(() => this.sweep(), sweepIntervalMs);
			// Allow process to exit even if sweep is pending
			this.sweepInterval.unref?.();
		}
	}

	get(key: string): T | undefined {
		const entry = this.store.get(key);
		if (!entry) {
			return undefined;
		}

		if (entry.expiresAt !== null && Date.now() >= entry.expiresAt) {
			this.store.delete(key);
			return undefined;
		}

		return entry.value;
	}

	set(key: string, value: T, ttlMs?: number): void {
		const expiresAt = ttlMs !== undefined ? Date.now() + ttlMs : null;
		this.store.set(key, { value, expiresAt });
	}

	has(key: string): boolean {
		return this.get(key) !== undefined;
	}

	/** Returns null if key has no expiration, undefined if key doesn't exist */
	ttl(key: string): number | null | undefined {
		const entry = this.store.get(key);
		if (!entry) {
			return undefined;
		}

		if (entry.expiresAt === null) {
			return null;
		}

		const remaining = entry.expiresAt - Date.now();
		if (remaining <= 0) {
			this.store.delete(key);
			return undefined;
		}

		return remaining;
	}

	delete(key: string): boolean {
		return this.store.delete(key);
	}

	clear(): void {
		this.store.clear();
	}

	sweep(): void {
		if (this.store.size === 0) {
			return;
		}
		const now = Date.now();
		for (const [key, entry] of this.store.entries()) {
			if (entry.expiresAt !== null && now >= entry.expiresAt) {
				this.store.delete(key);
			}
		}
	}

	destroy(): void {
		if (this.sweepInterval) {
			clearInterval(this.sweepInterval);
			this.sweepInterval = null;
		}
	}
}
