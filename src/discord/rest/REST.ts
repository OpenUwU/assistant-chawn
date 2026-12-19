/**
 * Credits: The OpenUwU Project
 * Author:  @bre4d777 and collaborators
 * Project: Assistant Chawn
 * github.com/openUwU/assistant-chawn
 */

import { readFileSync } from "node:fs";
import type {
	APIApplicationCommand,
	RESTPostAPIApplicationCommandsJSONBody,
} from "../types/commands.js";
import type { APIGateway, APIGatewayBot } from "../types/gateway.js";
import type {
	APIInteractionResponse,
	APIModalInteractionResponse,
	APICommandAutocompleteInteractionResponse,
} from "../types/interactions.js";
import type { APIInvite, APIUser } from "../types/entities.js";
import type {
	APIMessage,
	AttachmentFile,
	RESTPatchAPIInteractionOriginalResponseJSONBody,
	RESTPostAPIInteractionFollowupJSONBody,
} from "../types/messages.js";
import { DiscordAPIError, HTTPError } from "./errors.js";
import { getRouteKey, LRUMap } from "./routes.js";

const DEFAULT_API_VERSION = 10;
function getPackageVersion(): string {
	try {
		const pkgUrl = new URL("../../../package.json", import.meta.url);
		const pkg = JSON.parse(readFileSync(pkgUrl, "utf8")) as {
			version?: string;
		};
		if (pkg.version) return pkg.version;
	} catch {
		// Fallback when packaged standalone without package.json
	}
	return "2.6.0";
}
const DEFAULT_USER_AGENT = `DiscordBot (https://github.com/OpenUwU/assistant-chawn, ${getPackageVersion()})`;
const GLOBAL_RATE_LIMIT = 45;
const GLOBAL_WINDOW_MS = 1000;
const DEFAULT_MAX_RETRIES = 3;
const DEFAULT_TIMEOUT_MS = 30_000;
const MAX_BUCKET_CACHE = 512;
const KEEPALIVE_INTERVAL_MS = 25_000;

export interface RESTOptions {
	token: string;
	authPrefix?: "Bot" | "Bearer";
	apiVersion?: number;
	apiBase?: string;
	userAgent?: string;
	timeoutMs?: number;
	maxRetries?: number;
}

export interface RequestOptions {
	signal?: AbortSignal;
	timeoutMs?: number;
	headers?: Record<string, string>;
	auth?: boolean;
}

interface BucketState {
	remaining: number;
	resetAt: number;
}

function parseRetryAfterMs(header: string | null, fallbackMs = 1000): number {
	if (!header) return fallbackMs;
	const num = Number.parseFloat(header);
	if (Number.isFinite(num) && num >= 0) {
		return Math.ceil(num * 1000);
	}
	const dateMs = Date.parse(header);
	if (Number.isFinite(dateMs)) {
		return Math.max(0, dateMs - Date.now());
	}
	return fallbackMs;
}

function parseResetAfterMs(headers: Headers): number | null {
	const resetAfter = headers.get("X-RateLimit-Reset-After");
	if (resetAfter !== null) {
		const sec = Number.parseFloat(resetAfter);
		if (Number.isFinite(sec)) {
			return Math.max(0, Math.ceil(sec * 1000));
		}
	}
	const resetEpoch = headers.get("X-RateLimit-Reset");
	if (resetEpoch !== null) {
		const epochSec = Number.parseFloat(resetEpoch);
		if (Number.isFinite(epochSec)) {
			return Math.max(0, Math.ceil(epochSec * 1000 - Date.now()));
		}
	}
	return null;
}

function sleep(ms: number, signal?: AbortSignal): Promise<void> {
	if (ms <= 0) return Promise.resolve();
	return new Promise((resolve, reject) => {
		if (signal?.aborted) {
			reject(signal.reason ?? new DOMException("Aborted", "AbortError"));
			return;
		}
		const onAbort = () => {
			clearTimeout(timer);
			reject(signal?.reason ?? new DOMException("Aborted", "AbortError"));
		};
		const timer = setTimeout(() => {
			signal?.removeEventListener("abort", onAbort);
			resolve();
		}, ms);
		signal?.addEventListener("abort", onAbort, { once: true });
	});
}

export class DiscordREST {
	private readonly token: string;
	private readonly authPrefix: string;
	private readonly apiBase: string;
	private readonly userAgent: string;
	private readonly defaultTimeoutMs: number;
	private readonly maxRetries: number;

	private readonly buckets = new LRUMap<string, BucketState>(MAX_BUCKET_CACHE);
	private readonly routeToBucket = new LRUMap<string, string>(MAX_BUCKET_CACHE);
	private readonly routeQueues = new Map<string, Promise<void>>();
	private globalTimestamps: number[] = [];
	private globalBlockedUntil = 0;
	private globalLock: Promise<void> = Promise.resolve();
	private keepAliveTimer: ReturnType<typeof setInterval> | null = null;

	constructor(tokenOrOptions: string | RESTOptions) {
		const opts: RESTOptions =
			typeof tokenOrOptions === "string"
				? { token: tokenOrOptions }
				: tokenOrOptions;
		this.token = opts.token;
		this.authPrefix = opts.authPrefix ?? "Bot";
		const version = opts.apiVersion ?? DEFAULT_API_VERSION;
		this.apiBase = opts.apiBase ?? `https://discord.com/api/v${version}`;
		this.userAgent = opts.userAgent ?? DEFAULT_USER_AGENT;
		this.defaultTimeoutMs = opts.timeoutMs ?? DEFAULT_TIMEOUT_MS;
		this.maxRetries = opts.maxRetries ?? DEFAULT_MAX_RETRIES;
	}

	private async enqueueRoute<T>(
		routeKey: string,
		fn: () => Promise<T>,
	): Promise<T> {
		const prev = this.routeQueues.get(routeKey) ?? Promise.resolve();
		let release!: () => void;
		const next = new Promise<void>((resolve) => {
			release = resolve;
		});
		this.routeQueues.set(routeKey, next);

		await prev;
		try {
			return await fn();
		} finally {
			release();
			if (this.routeQueues.get(routeKey) === next) {
				this.routeQueues.delete(routeKey);
			}
		}
	}

	private async acquireGlobalSlot(signal?: AbortSignal): Promise<void> {
		signal?.throwIfAborted?.();
		while (true) {
			let release!: () => void;
			const prev = this.globalLock;
			this.globalLock = new Promise<void>((resolve) => {
				release = resolve;
			});
			await prev;

			let waitMs: number;
			try {
				const now = Date.now();
				if (this.globalBlockedUntil > now) {
					waitMs = this.globalBlockedUntil - now;
				} else {
					const cutoff = now - GLOBAL_WINDOW_MS;
					while (
						this.globalTimestamps.length > 0 &&
						this.globalTimestamps[0] <= cutoff
					) {
						this.globalTimestamps.shift();
					}

					if (this.globalTimestamps.length >= GLOBAL_RATE_LIMIT) {
						waitMs = Math.max(
							1,
							this.globalTimestamps[0] + GLOBAL_WINDOW_MS - now,
						);
					} else {
						this.globalTimestamps.push(now);
						return;
					}
				}
			} finally {
				release();
			}

			await sleep(waitMs, signal);
		}
	}

	private async waitForBucket(
		routeKey: string,
		signal?: AbortSignal,
	): Promise<void> {
		signal?.throwIfAborted?.();
		const bucketId = this.routeToBucket.get(routeKey);
		if (!bucketId) return;

		const state = this.buckets.get(bucketId);
		if (!state) return;

		const now = Date.now();
		if (state.resetAt <= now) {
			if (this.buckets.get(bucketId) === state) {
				this.buckets.delete(bucketId);
			}
			return;
		}
		if (state.remaining <= 0) {
			await sleep(state.resetAt - now, signal);
			if (this.buckets.get(bucketId) === state) {
				this.buckets.delete(bucketId);
			}
		}
	}

	private updateBucketFromHeaders(routeKey: string, headers: Headers): void {
		const bucketId = headers.get("X-RateLimit-Bucket");
		if (!bucketId) return;

		this.routeToBucket.set(routeKey, bucketId);

		const remainingHeader = headers.get("X-RateLimit-Remaining");
		const resetAfterMs = parseResetAfterMs(headers);
		if (remainingHeader !== null && resetAfterMs !== null) {
			const remaining = Number.parseInt(remainingHeader, 10);
			if (Number.isFinite(remaining)) {
				this.buckets.set(bucketId, {
					remaining,
					resetAt: Date.now() + resetAfterMs,
				});
			}
		}
	}

	/**
	 * Pre-warm the TLS/TCP connection pool to discord.com so first
	 * interaction callbacks avoid cold TLS handshakes.
	 */
	startKeepAlive(): void {
		this.stopKeepAlive();
		this.keepAliveTimer = setInterval(() => {
			fetch(`${this.apiBase}/gateway`, {
				method: "HEAD",
				headers: { "User-Agent": this.userAgent },
				signal: AbortSignal.timeout(5_000),
			}).catch(() => {});
		}, KEEPALIVE_INTERVAL_MS);
		this.keepAliveTimer.unref?.();
	}

	stopKeepAlive(): void {
		if (this.keepAliveTimer) {
			clearInterval(this.keepAliveTimer);
			this.keepAliveTimer = null;
		}
	}

	async get<T>(path: string, options?: RequestOptions): Promise<T> {
		return this.request<T>("GET", path, undefined, undefined, options);
	}

	async post<T>(
		path: string,
		body?: unknown,
		files?: AttachmentFile[],
		options?: RequestOptions,
	): Promise<T> {
		return this.request<T>("POST", path, body, files, options);
	}

	async patch<T>(
		path: string,
		body?: unknown,
		files?: AttachmentFile[],
		options?: RequestOptions,
	): Promise<T> {
		return this.request<T>("PATCH", path, body, files, options);
	}

	async put<T>(
		path: string,
		body?: unknown,
		files?: AttachmentFile[],
		options?: RequestOptions,
	): Promise<T> {
		return this.request<T>("PUT", path, body, files, options);
	}

	async delete<T>(path: string, options?: RequestOptions): Promise<T> {
		return this.request<T>("DELETE", path, undefined, undefined, options);
	}

	async request<T>(
		method: string,
		path: string,
		body?: unknown,
		files?: AttachmentFile[],
		options?: RequestOptions,
	): Promise<T> {
		const routeKey = getRouteKey(method, path);

		return this.enqueueRoute(routeKey, async () => {
			const headers: Record<string, string> = {
				"User-Agent": this.userAgent,
				...options?.headers,
			};
			if (options?.auth !== false) {
				headers.Authorization = `${this.authPrefix} ${this.token}`;
			}

			let fetchBody: string | FormData | undefined;
			if (files && files.length > 0) {
				fetchBody = this.buildFormData(body, files);
			} else if (body !== undefined) {
				headers["Content-Type"] = "application/json";
				fetchBody = JSON.stringify(body);
			}

			const timeoutMs = options?.timeoutMs ?? this.defaultTimeoutMs;
			const isInteractionRoute = options?.auth === false;
			let attempt = 0;

			while (true) {
				await this.waitForBucket(routeKey, options?.signal);
				if (!isInteractionRoute) {
					await this.acquireGlobalSlot(options?.signal);
				}

				const timeoutSignal = AbortSignal.timeout(timeoutMs);
				const signal = options?.signal
					? AbortSignal.any([options.signal, timeoutSignal])
					: timeoutSignal;

				let response: Response;
				try {
					response = await fetch(`${this.apiBase}${path}`, {
						method,
						headers,
						body: fetchBody,
						signal,
					});
				} catch (err) {
					if (options?.signal?.aborted || attempt >= this.maxRetries) {
						throw err;
					}
					attempt++;
					const backoff = 500 * 2 ** (attempt - 1) + Math.random() * 250;
					await sleep(backoff, options?.signal);
					continue;
				}

				this.updateBucketFromHeaders(routeKey, response.headers);

				if (response.status === 429) {
					const retryMs = parseRetryAfterMs(
						response.headers.get("Retry-After"),
					);
					const scope = response.headers.get("X-RateLimit-Scope");
					const isGlobal =
						scope === "global" ||
						response.headers.get("X-RateLimit-Global") === "true";

					let waitMs = retryMs + 50;
					try {
						const errData = (await response.json()) as {
							retry_after?: number;
							global?: boolean;
						};
						if (errData.retry_after !== undefined) {
							waitMs = Math.ceil(errData.retry_after * 1000) + 50;
						}
						if (isGlobal || errData.global) {
							this.globalBlockedUntil = Date.now() + waitMs;
						} else if (scope !== "shared") {
							const bucketId = this.routeToBucket.get(routeKey);
							if (bucketId) {
								this.buckets.set(bucketId, {
									remaining: 0,
									resetAt: Date.now() + waitMs,
								});
							}
						}
					} catch {
						await response.body?.cancel().catch(() => {});
						if (isGlobal) {
							this.globalBlockedUntil = Date.now() + waitMs;
						}
					}

					if (attempt >= this.maxRetries + 2) {
						throw new HTTPError(
							429,
							method,
							path,
							`Rate limited after ${attempt} retries`,
						);
					}
					attempt++;
					await sleep(waitMs, options?.signal);
					continue;
				}

				if (response.status >= 500 && attempt < this.maxRetries) {
					await response.body?.cancel().catch(() => {});
					attempt++;
					const backoff = 500 * 2 ** (attempt - 1) + Math.random() * 250;
					await sleep(backoff, options?.signal);
					continue;
				}

				if (!response.ok) {
					const errText = await response.text().catch(() => "");
					let parsed:
						{ code?: number; message?: string; errors?: unknown } | undefined;
					try {
						parsed = JSON.parse(errText) as {
							code?: number;
							message?: string;
							errors?: unknown;
						};
					} catch {
						// Non-JSON error response
					}
					if (parsed && typeof parsed.code === "number") {
						throw new DiscordAPIError(
							response.status,
							method,
							path,
							errText,
							parsed.code,
							parsed.message ?? response.statusText,
							parsed.errors,
						);
					}
					throw new HTTPError(response.status, method, path, errText);
				}

				if (response.status === 204) {
					return undefined as T;
				}

				return (await response.json()) as T;
			}
		});
	}

	private buildFormData(body: unknown, files: AttachmentFile[]): FormData {
		const formData = new FormData();
		const payload: Record<string, unknown> =
			body && typeof body === "object" ? { ...(body as object) } : {};

		const existing = Array.isArray(payload.attachments)
			? (payload.attachments as Array<Record<string, unknown>>)
			: [];
		const fileAttachments = files.map((file, index) => {
			const match = existing.find((e) => e.id === index);
			return {
				...match,
				id: index,
				filename: file.name,
			};
		});
		const preserved = existing.filter(
			(e) => typeof e.id !== "number" || e.id < 0 || e.id >= files.length,
		);
		payload.attachments = [...preserved, ...fileAttachments];

		formData.append(
			"payload_json",
			new Blob([JSON.stringify(payload)], { type: "application/json" }),
		);

		for (let i = 0; i < files.length; i++) {
			const file = files[i];
			const copy = new Uint8Array(file.data);
			const blob = new Blob([copy], {
				type: file.contentType ?? "application/octet-stream",
			});
			formData.append(`files[${i}]`, blob, file.name);
		}

		return formData;
	}

	// Gateway
	async getGateway(): Promise<APIGateway> {
		return this.get<APIGateway>("/gateway");
	}

	async getGatewayBot(): Promise<APIGatewayBot> {
		return this.get<APIGatewayBot>("/gateway/bot");
	}

	// Application Commands
	async setApplicationCommands(
		applicationId: string,
		commands: RESTPostAPIApplicationCommandsJSONBody[],
	): Promise<APIApplicationCommand[]> {
		return this.put<APIApplicationCommand[]>(
			`/applications/${applicationId}/commands`,
			commands,
		);
	}

	async getApplicationCommands(
		applicationId: string,
	): Promise<APIApplicationCommand[]> {
		return this.get<APIApplicationCommand[]>(
			`/applications/${applicationId}/commands`,
		);
	}

	// Interactions
	async createInteractionResponse(
		interactionId: string,
		interactionToken: string,
		data:
			| APIInteractionResponse
			| APIModalInteractionResponse
			| APICommandAutocompleteInteractionResponse,
		files?: AttachmentFile[],
	): Promise<void> {
		return this.post<void>(
			`/interactions/${interactionId}/${interactionToken}/callback`,
			data,
			files,
			{ auth: false },
		);
	}

	async editOriginalInteractionResponse(
		applicationId: string,
		interactionToken: string,
		data: RESTPatchAPIInteractionOriginalResponseJSONBody,
		files?: AttachmentFile[],
	): Promise<APIMessage> {
		return this.patch<APIMessage>(
			`/webhooks/${applicationId}/${interactionToken}/messages/@original`,
			data,
			files,
			{ auth: false },
		);
	}

	async deleteOriginalInteractionResponse(
		applicationId: string,
		interactionToken: string,
	): Promise<void> {
		return this.delete<void>(
			`/webhooks/${applicationId}/${interactionToken}/messages/@original`,
			{ auth: false },
		);
	}

	async createFollowupMessage(
		applicationId: string,
		interactionToken: string,
		data: RESTPostAPIInteractionFollowupJSONBody,
		files?: AttachmentFile[],
	): Promise<APIMessage> {
		return this.post<APIMessage>(
			`/webhooks/${applicationId}/${interactionToken}`,
			data,
			files,
			{ auth: false },
		);
	}

	// Users & DMs
	async getUser(userId: string): Promise<APIUser> {
		return this.get<APIUser>(`/users/${userId}`);
	}

	async createDM(recipientId: string): Promise<{ id: string }> {
		return this.post<{ id: string }>("/users/@me/channels", {
			recipient_id: recipientId,
		});
	}

	async sendDM(
		recipientId: string,
		data: { content?: string; components?: unknown[]; flags?: number },
	): Promise<APIMessage> {
		const dm = await this.createDM(recipientId);
		return this.post<APIMessage>(`/channels/${dm.id}/messages`, {
			...data,
			allowed_mentions: { parse: [] },
		});
	}

	async getInvite(code: string): Promise<APIInvite> {
		return this.get<APIInvite>(
			`/invites/${encodeURIComponent(code)}?with_counts=true&with_expiration=true`,
		);
	}
}
