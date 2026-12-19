/**
 * Credits: The OpenUwU Project
 * Author:  @bre4d777 and collaborators
 * Project: Assistant Chawn
 * github.com/openUwU/assistant-chawn
 */

const MAJOR_RESOURCES = new Set(["channels", "guilds", "webhooks"]);

/**
 * Normalize a Discord REST method + path into a rate-limit route key,
 * preserving major parameters (channel/guild/webhook IDs) while collapsing
 * ephemeral tokens (webhooks, interactions) and minor IDs.
 */
export function getRouteKey(method: string, path: string): string {
	const cleanPath = path.split("?")[0] ?? path;
	const parts = cleanPath.split("/");
	const normalized: string[] = [];

	for (let i = 0; i < parts.length; i++) {
		const seg = parts[i];
		if (!seg) continue;

		const prev = parts[i - 1];
		const prev2 = parts[i - 2];

		if (prev2 === "webhooks" && seg.length > 20) {
			normalized.push(`token:${seg.slice(0, 12)}`);
		} else if (prev2 === "interactions" && seg.length > 20) {
			normalized.push(":token");
		} else if (/^\d{15,25}$/.test(seg)) {
			if (prev && (MAJOR_RESOURCES.has(prev) || prev === "interactions")) {
				normalized.push(seg);
			} else {
				normalized.push(":id");
			}
		} else {
			normalized.push(seg);
		}
	}

	return `${method.toUpperCase()}:/${normalized.join("/")}`;
}

/**
 * Bounded LRU Map that evicts only the oldest entry when full instead of
 * clearing all active rate-limit state.
 */
export class LRUMap<K, V> extends Map<K, V> {
	private readonly maxSize: number;

	constructor(maxSize: number) {
		super();
		this.maxSize = Math.max(1, maxSize);
	}

	override get(key: K): V | undefined {
		const val = super.get(key);
		if (val !== undefined) {
			super.delete(key);
			super.set(key, val);
		}
		return val;
	}

	override set(key: K, value: V): this {
		if (super.has(key)) {
			super.delete(key);
		} else if (this.size >= this.maxSize) {
			const oldest = this.keys().next();
			if (!oldest.done) {
				super.delete(oldest.value);
			}
		}
		return super.set(key, value);
	}
}
