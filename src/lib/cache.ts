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
	private readonly maxSize: number;

	constructor(sweepIntervalMs = 60000, maxSize = 10_000) {
		this.maxSize = maxSize;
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

		// Refresh LRU order on read
		this.store.delete(key);
		this.store.set(key, entry);
		return entry.value;
	}

	/** Non-refreshing read: returns the value without changing LRU order */
	peek(key: string): T | undefined {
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
		let expiresAt: number | null = null;
		if (ttlMs !== undefined) {
			if (!Number.isFinite(ttlMs)) {
				expiresAt = null;
			} else if (ttlMs <= 0) {
				this.store.delete(key);
				return;
			} else {
				expiresAt = Date.now() + ttlMs;
			}
		}

		if (this.store.has(key)) {
			this.store.delete(key);
		} else if (this.maxSize > 0 && this.store.size >= this.maxSize) {
			this.sweep();
			while (this.store.size >= this.maxSize) {
				const oldestKey = this.store.keys().next().value;
				if (oldestKey === undefined) break;
				this.store.delete(oldestKey);
			}
		}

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
		this.store.clear();
	}
}
