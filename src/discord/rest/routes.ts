/**
 * Credits: The OpenUwU Project
 * Author:  @bre4d777 and collaborators
 * Project: Assistant Chawn
 * github.com/openUwU/assistant-chawn
 */

import { createHash } from "node:crypto";

const MAJOR_RESOURCES = new Set(["channels", "guilds", "webhooks"]);

export interface ParsedRoute {
	/** Normalized route template without raw tokens (e.g. `POST:/interactions/:id/:token/callback`) */
	routeKey: string;
	/** Major resource identifier for per-bucket serialization (`channelId`, `guildId`, hashed token, or `"global"`) */
	majorParameter: string;
	/** True for interaction callback and interaction/webhook token endpoints exempt from the bot global limit */
	isInteractionEndpoint: boolean;
}

function hashToken(token: string): string {
	return createHash("sha256").update(token).digest("hex").slice(0, 12);
}

/**
 * Parse a Discord REST method + path into a normalized route key, major parameter,
 * and interaction-exemption flag without leaking raw webhook/interaction tokens.
 */
export function parseRoute(method: string, path: string): ParsedRoute {
	const upperMethod = method.toUpperCase();
	const cleanPath = path.split("?")[0] ?? path;
	const parts = cleanPath.split("/");
	const normalized: string[] = [];
	let majorParameter = "global";
	let isInteractionEndpoint = false;

	for (let i = 0; i < parts.length; i++) {
		const seg = parts[i];
		if (!seg) continue;

		const prev = parts[i - 1];
		const prev2 = parts[i - 2];
		const isWebhookOrInteractionToken =
			(prev2 === "webhooks" || prev2 === "interactions") &&
			Boolean(prev) &&
			seg.length > 0;

		if (isWebhookOrInteractionToken) {
			const tokenHash = hashToken(seg);
			normalized.push(":token");
			// Isolate concurrent interaction/webhook tokens while avoiding token leakage
			majorParameter = `${prev2}:${prev}:${tokenHash}`;
		} else if (/^\d{15,25}$/.test(seg)) {
			if (prev && MAJOR_RESOURCES.has(prev)) {
				normalized.push(seg);
				majorParameter = seg;
			} else {
				normalized.push(":id");
				if (prev === "interactions") {
					majorParameter = `interactions:${seg}`;
				}
			}
		} else {
			normalized.push(seg);
		}
	}

	const nonEmptyParts = parts.filter(Boolean);
	if (
		upperMethod === "POST" &&
		nonEmptyParts.length === 4 &&
		nonEmptyParts[0] === "interactions" &&
		Boolean(nonEmptyParts[1]) &&
		Boolean(nonEmptyParts[2]) &&
		nonEmptyParts[3] === "callback"
	) {
		isInteractionEndpoint = true;
	}

	return {
		routeKey: `${upperMethod}:/${normalized.join("/")}`,
		majorParameter,
		isInteractionEndpoint,
	};
}
export function getRouteKey(method: string, path: string): string {
	return parseRoute(method, path).routeKey;
}

/**
 * Bounded LRU Map retained for general callers; REST bucket handlers use an active-safe sweeper instead.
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
