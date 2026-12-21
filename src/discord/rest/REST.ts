/**
 * Credits: The OpenUwU Project
 * Author:  @bre4d777 and collaborators
 * Project: Assistant Chawn
 * github.com/openUwU/assistant-chawn
 */

import { readFileSync } from "node:fs";
import { sanitizeMessageData } from "../../lib/messageSanitize.js";
import type {
	APIApplicationCommand,
	RESTPostAPIApplicationCommandsJSONBody,
} from "../types/commands.js";
import type { APIMessageComponent } from "../types/components.js";
import type { APIInvite, APIUser } from "../types/entities.js";
import type { APIGateway, APIGatewayBot } from "../types/gateway.js";
import type {
	APICommandAutocompleteInteractionResponse,
	APIInteractionResponse,
	APIModalInteractionResponse,
} from "../types/interactions.js";
import type {
	APIAllowedMentions,
	APIMessage,
	AttachmentFile,
	RESTPatchAPIInteractionOriginalResponseJSONBody,
	RESTPostAPIInteractionFollowupJSONBody,
} from "../types/messages.js";
import { DiscordAPIError, HTTPError, RateLimitQueueError } from "./errors.js";
import { parseRoute } from "./routes.js";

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
	return "2.6.2";
}
const DEFAULT_USER_AGENT = `DiscordBot (https://github.com/OpenUwU/assistant-chawn, ${getPackageVersion()})`;
const DEFAULT_GLOBAL_RPS = 50;
const DEFAULT_OFFSET_MS = 50;
const DEFAULT_MAX_RETRIES = 3;
const DEFAULT_TIMEOUT_MS = 15_000;
const DEFAULT_MAX_QUEUE_DEPTH = 100;
const SWEEP_INTERVAL_MS = 60_000;

const IDEMPOTENT_METHODS = new Set(["GET", "HEAD", "PUT", "DELETE", "OPTIONS"]);

class RetrySignal extends Error {}

export interface RESTMetrics {
	requests: number;
	rateLimits: number;
	globalWaits: number;
	retries: number;
	queueRejections: number;
	tokenInvalidated: boolean;
}

export interface RESTOptions {
	token: string;
	authPrefix?: "Bot" | "Bearer";
	apiVersion?: number;
	apiBase?: string;
	userAgent?: string;
	timeoutMs?: number;
	maxRetries?: number;
	globalRequestsPerSecond?: number;
	offsetMs?: number;
	maxQueueDepth?: number;
}

export interface RequestOptions {
	signal?: AbortSignal;
	timeoutMs?: number;
	deadlineMs?: number;
	headers?: Record<string, string>;
	auth?: boolean;
	/** Override idempotency check (only idempotent methods retry 5xx/network errors by default) */
	idempotent?: boolean;
	/** Explicitly mark a documented interaction endpoint as exempt from the global limiter */
	skipGlobalLimit?: boolean;
}

interface BucketHandler {
	key: string;
	remaining: number;
	limit: number;
	resetAt: number;
	queueDepth: number;
	tail: Promise<void>;
	lastUsedAt: number;
}

interface RouteBucketMapping {
	hash: string;
	lastUsedAt: number;
}

function requirePositiveInteger(name: string, value: number): number {
	if (!Number.isFinite(value) || !Number.isInteger(value) || value <= 0) {
		throw new RangeError(`${name} must be a positive finite integer`);
	}
	return value;
}

function requireNonNegativeInteger(name: string, value: number): number {
	if (!Number.isFinite(value) || !Number.isInteger(value) || value < 0) {
		throw new RangeError(`${name} must be a non-negative finite integer`);
	}
	return value;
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

function jitteredBackoff(attempt: number): number {
	const base = 500 * 2 ** (attempt - 1);
	return Math.round(base * (0.75 + Math.random() * 0.5));
}

async function waitForTurn(
	prev: Promise<void>,
	signal: AbortSignal | undefined,
	deadlineAt: number | undefined,
	routeKey: string,
): Promise<void> {
	if (!signal && deadlineAt === undefined) {
		await prev;
		return;
	}
	if (deadlineAt !== undefined && Date.now() >= deadlineAt) {
		throw new RateLimitQueueError(`Request deadline exceeded for ${routeKey}`);
	}
	if (signal?.aborted) {
		throw signal.reason ?? new DOMException("Aborted", "AbortError");
	}
	await new Promise<void>((resolve, reject) => {
		let settled = false;
		let timer: ReturnType<typeof setTimeout> | undefined;
		const finish = (fn: () => void) => {
			if (settled) return;
			settled = true;
			if (timer) clearTimeout(timer);
			signal?.removeEventListener("abort", onAbort);
			fn();
		};
		const onAbort = () => {
			finish(() =>
				reject(signal?.reason ?? new DOMException("Aborted", "AbortError")),
			);
		};
		signal?.addEventListener("abort", onAbort, { once: true });
		if (deadlineAt !== undefined) {
			const remaining = Math.max(1, deadlineAt - Date.now());
			timer = setTimeout(() => {
				finish(() =>
					reject(
						new RateLimitQueueError(
							`Request deadline exceeded for ${routeKey}`,
						),
					),
				);
			}, remaining);
		}
		void prev.then(() => finish(resolve));
	});
}

export class DiscordREST {
	private readonly token: string;
	private readonly authPrefix: string;
	private readonly apiBase: string;
	readonly userAgent: string;
	private readonly defaultTimeoutMs: number;
	private readonly maxRetries: number;
	private readonly globalRps: number;
	private readonly offsetMs: number;
	private readonly maxQueueDepth: number;

	// Shared bucket handlers keyed by `${bucketHash}:${majorParameter}` or fallback `routeKey`
	private readonly routeToBucketHash = new Map<string, RouteBucketMapping>();
	private readonly handlers = new Map<string, BucketHandler>();
	private totalQueueDepth = 0;

	// Global counter-based rate limiter (50/s documented default)
	private globalRemaining: number;
	private globalResetAt = 0;
	private tokenInvalidated = false;
	private readonly metrics = {
		requests: 0,
		rateLimits: 0,
		globalWaits: 0,
		retries: 0,
		queueRejections: 0,
	};

	private sweepTimer: ReturnType<typeof setInterval> | null = null;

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
		this.defaultTimeoutMs = requirePositiveInteger(
			"timeoutMs",
			opts.timeoutMs ?? DEFAULT_TIMEOUT_MS,
		);
		this.maxRetries = requireNonNegativeInteger(
			"maxRetries",
			opts.maxRetries ?? DEFAULT_MAX_RETRIES,
		);
		this.globalRps = requirePositiveInteger(
			"globalRequestsPerSecond",
			opts.globalRequestsPerSecond ?? DEFAULT_GLOBAL_RPS,
		);
		this.offsetMs = requireNonNegativeInteger(
			"offsetMs",
			opts.offsetMs ?? DEFAULT_OFFSET_MS,
		);
		this.maxQueueDepth = requirePositiveInteger(
			"maxQueueDepth",
			opts.maxQueueDepth ?? DEFAULT_MAX_QUEUE_DEPTH,
		);
		this.globalRemaining = this.globalRps;

		this.sweepTimer = setInterval(
			() => this.sweepInactive(),
			SWEEP_INTERVAL_MS,
		);
		this.sweepTimer.unref?.();
	}

	private getOrCreateHandler(handlerKey: string): BucketHandler {
		let handler = this.handlers.get(handlerKey);
		if (!handler) {
			handler = {
				key: handlerKey,
				remaining: 1,
				limit: 1,
				resetAt: 0,
				queueDepth: 0,
				tail: Promise.resolve(),
				lastUsedAt: Date.now(),
			};
			this.handlers.set(handlerKey, handler);
		}
		handler.lastUsedAt = Date.now();
		return handler;
	}

	private resolveHandlerKey(routeKey: string, majorParameter: string): string {
		const mapping = this.routeToBucketHash.get(routeKey);
		if (!mapping) return `${routeKey}:${majorParameter}`;
		mapping.lastUsedAt = Date.now();
		return `${mapping.hash}:${majorParameter}`;
	}

	private hasActiveBucket(hash: string): boolean {
		const prefix = `${hash}:`;
		for (const [key, handler] of this.handlers) {
			if (key.startsWith(prefix) && handler.queueDepth > 0) return true;
		}
		return false;
	}

	/**
	 * Active-safe cleanup: only removes handlers whose queue is empty and
	 * whose rate-limit window has expired. Route→hash mappings are swept with
	 * the same inactivity policy and never while the bucket has queued work.
	 */
	private sweepInactive(): void {
		const now = Date.now();
		for (const [key, handler] of this.handlers) {
			if (
				handler.queueDepth === 0 &&
				handler.resetAt <= now &&
				now - handler.lastUsedAt > SWEEP_INTERVAL_MS * 5
			) {
				this.handlers.delete(key);
			}
		}
		for (const [routeKey, mapping] of this.routeToBucketHash) {
			if (
				now - mapping.lastUsedAt > SWEEP_INTERVAL_MS * 5 &&
				!this.hasActiveBucket(mapping.hash)
			) {
				this.routeToBucketHash.delete(routeKey);
			}
		}
	}

	private throwIfDeadlineExceeded(
		deadlineAt: number | undefined,
		routeKey: string,
	): void {
		if (deadlineAt !== undefined && Date.now() >= deadlineAt) {
			throw new RateLimitQueueError(
				`Request deadline exceeded for ${routeKey}`,
			);
		}
	}

	private async sleepWithDeadline(
		ms: number,
		deadlineAt: number | undefined,
		signal: AbortSignal | undefined,
		routeKey: string,
	): Promise<void> {
		const wakeAt = Date.now() + Math.max(0, ms);
		while (true) {
			this.throwIfDeadlineExceeded(deadlineAt, routeKey);
			const remainingWake = wakeAt - Date.now();
			if (remainingWake <= 0) return;
			if (deadlineAt !== undefined) {
				const remainingDeadline = deadlineAt - Date.now();
				if (remainingDeadline <= 0) {
					this.throwIfDeadlineExceeded(deadlineAt, routeKey);
				}
				await sleep(Math.min(remainingWake, remainingDeadline), signal);
			} else {
				await sleep(remainingWake, signal);
			}
		}
	}

	private async enqueueBucket<T>(
		routeKey: string,
		majorParameter: string,
		signal: AbortSignal | undefined,
		deadlineAt: number | undefined,
		fn: (handler: BucketHandler) => Promise<T>,
	): Promise<T> {
		while (true) {
			if (this.totalQueueDepth >= this.maxQueueDepth) {
				this.metrics.queueRejections += 1;
				throw new RateLimitQueueError(
					`Global rate limit queue full (${this.maxQueueDepth}) for ${routeKey}`,
				);
			}
			const handlerKey = this.resolveHandlerKey(routeKey, majorParameter);
			const handler = this.getOrCreateHandler(handlerKey);
			if (handler.queueDepth >= this.maxQueueDepth) {
				this.metrics.queueRejections += 1;
				throw new RateLimitQueueError(
					`Rate limit queue full (${this.maxQueueDepth}) for ${routeKey}`,
				);
			}

			handler.queueDepth += 1;
			this.totalQueueDepth += 1;
			const prev = handler.tail;
			let release!: () => void;
			handler.tail = new Promise<void>((resolve) => {
				release = resolve;
			});
			let entered = false;
			let released = false;
			const releaseChain = () => {
				if (released) return;
				released = true;
				release();
			};
			const cleanup = () => {
				handler.queueDepth -= 1;
				this.totalQueueDepth -= 1;
				handler.lastUsedAt = Date.now();
			};

			try {
				await waitForTurn(prev, signal, deadlineAt, routeKey);
				signal?.throwIfAborted?.();
				this.throwIfDeadlineExceeded(deadlineAt, routeKey);

				// If a response learned this route's bucket hash while this request
				// was waiting, move to the shared bucket queue before sending.
				if (this.resolveHandlerKey(routeKey, majorParameter) !== handlerKey) {
					cleanup();
					releaseChain();
					continue;
				}

				entered = true;
				return await fn(handler);
			} catch (err) {
				if (!entered) {
					cleanup();
					// Keep the queue tail intact for requests behind an aborted waiter.
					void prev.then(() => releaseChain());
				}
				throw err;
			} finally {
				if (entered) {
					cleanup();
					releaseChain();
				}
			}
		}
	}

	private async acquireGlobalSlot(
		signal: AbortSignal | undefined,
		deadlineAt: number | undefined,
		routeKey: string,
	): Promise<void> {
		while (true) {
			signal?.throwIfAborted?.();
			this.throwIfDeadlineExceeded(deadlineAt, routeKey);

			const now = Date.now();
			if (this.globalResetAt <= now) {
				this.globalResetAt = now + 1000;
				this.globalRemaining = this.globalRps;
			}

			if (this.globalRemaining > 0) {
				this.globalRemaining -= 1;
				return;
			}

			this.metrics.globalWaits += 1;
			const waitMs = Math.max(1, this.globalResetAt - now + this.offsetMs);
			await this.sleepWithDeadline(waitMs, deadlineAt, signal, routeKey);
		}
	}

	private updateBucketFromHeaders(
		routeKey: string,
		majorParameter: string,
		currentHandler: BucketHandler,
		headers: Headers,
	): void {
		const bucketHash = headers.get("X-RateLimit-Bucket");
		const limitHeader = headers.get("X-RateLimit-Limit");
		const remainingHeader = headers.get("X-RateLimit-Remaining");
		const resetAfterMs = parseResetAfterMs(headers);

		const targetHandler = bucketHash
			? this.getOrCreateHandler(`${bucketHash}:${majorParameter}`)
			: currentHandler;

		if (bucketHash) {
			this.routeToBucketHash.set(routeKey, {
				hash: bucketHash,
				lastUsedAt: Date.now(),
			});
		}

		if (limitHeader !== null) {
			const limit = Number.parseInt(limitHeader, 10);
			if (Number.isFinite(limit) && limit > 0) {
				targetHandler.limit = limit;
			}
		}

		if (remainingHeader !== null && resetAfterMs !== null) {
			const remaining = Number.parseInt(remainingHeader, 10);
			if (Number.isFinite(remaining)) {
				targetHandler.remaining = remaining;
				targetHandler.resetAt = Date.now() + resetAfterMs + this.offsetMs;
			}
		}
	}

	getMetrics(): RESTMetrics {
		return {
			...this.metrics,
			tokenInvalidated: this.tokenInvalidated,
		};
	}

	destroy(): void {
		if (this.sweepTimer) {
			clearInterval(this.sweepTimer);
			this.sweepTimer = null;
		}
		this.handlers.clear();
		this.routeToBucketHash.clear();
		this.totalQueueDepth = 0;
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
		const upperMethod = method.toUpperCase();
		const timeoutMs =
			options?.timeoutMs !== undefined
				? requirePositiveInteger("timeoutMs", options.timeoutMs)
				: this.defaultTimeoutMs;
		const deadlineMs =
			options?.deadlineMs !== undefined
				? requireNonNegativeInteger("deadlineMs", options.deadlineMs)
				: undefined;
		const { routeKey, majorParameter, isInteractionEndpoint } = parseRoute(
			upperMethod,
			path,
		);
		const isIdempotent =
			options?.idempotent ?? IDEMPOTENT_METHODS.has(upperMethod);
		const skipGlobalLimit =
			options?.skipGlobalLimit === true || isInteractionEndpoint;
		const deadlineAt =
			deadlineMs !== undefined ? Date.now() + deadlineMs : undefined;

		if (options?.auth !== false && this.tokenInvalidated) {
			throw new HTTPError(
				401,
				upperMethod,
				path,
				"REST client token invalidated after 401 Unauthorized; refusing further authenticated requests",
			);
		}

		let attempt = 0;
		while (true) {
			try {
				return await this.enqueueBucket(
					routeKey,
					majorParameter,
					options?.signal,
					deadlineAt,
					async (handler) => {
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

						while (true) {
							this.throwIfDeadlineExceeded(deadlineAt, routeKey);
							options?.signal?.throwIfAborted?.();

							// Refresh active handler in case routeToBucketHash was populated by an earlier request
							const activeHandler = this.getOrCreateHandler(
								this.resolveHandlerKey(routeKey, majorParameter),
							);
							const now = Date.now();
							if (activeHandler.resetAt > now && activeHandler.remaining <= 0) {
								await this.sleepWithDeadline(
									activeHandler.resetAt - now,
									deadlineAt,
									options?.signal,
									routeKey,
								);
							}
							if (activeHandler.remaining > 0) {
								activeHandler.remaining -= 1;
							}

							if (!skipGlobalLimit) {
								await this.acquireGlobalSlot(
									options?.signal,
									deadlineAt,
									routeKey,
								);
							}

							this.throwIfDeadlineExceeded(deadlineAt, routeKey);
							const remainingDeadline =
								deadlineAt !== undefined
									? Math.max(1, deadlineAt - Date.now())
									: timeoutMs;
							const timeoutSignal = AbortSignal.timeout(
								Math.min(timeoutMs, remainingDeadline),
							);
							const signal = options?.signal
								? AbortSignal.any([options.signal, timeoutSignal])
								: timeoutSignal;

							if (options?.auth !== false && this.tokenInvalidated) {
								throw new HTTPError(
									401,
									upperMethod,
									path,
									"REST client token invalidated after 401 Unauthorized; refusing further authenticated requests",
								);
							}
							let response: Response;
							this.metrics.requests += 1;
							try {
								response = await fetch(`${this.apiBase}${path}`, {
									method: upperMethod,
									headers,
									body: fetchBody,
									signal,
								});
							} catch (err) {
								if (
									options?.signal?.aborted ||
									!isIdempotent ||
									attempt >= this.maxRetries
								) {
									throw err;
								}
								attempt++;
								this.metrics.retries += 1;
								await this.sleepWithDeadline(
									jitteredBackoff(attempt),
									deadlineAt,
									options?.signal,
									routeKey,
								);
								continue;
							}

							// Always consume rate-limit headers BEFORE branching on 429
							this.updateBucketFromHeaders(
								routeKey,
								majorParameter,
								handler,
								response.headers,
							);

							if (response.status === 429) {
								this.metrics.rateLimits += 1;
								const retryMs = parseRetryAfterMs(
									response.headers.get("Retry-After"),
								);
								const scope = response.headers.get("X-RateLimit-Scope");
								let isGlobal =
									scope === "global" ||
									response.headers.get("X-RateLimit-Global") === "true";

								let waitMs = retryMs + this.offsetMs;
								try {
									const errData = (await response.json()) as {
										retry_after?: number;
										global?: boolean;
									};
									if (
										typeof errData.retry_after === "number" &&
										Number.isFinite(errData.retry_after) &&
										errData.retry_after >= 0
									) {
										waitMs =
											Math.ceil(errData.retry_after * 1000) + this.offsetMs;
									}
									if (errData.global) isGlobal = true;
								} catch {
									await response.body?.cancel().catch(() => {});
								}

								const holdUntil = Date.now() + waitMs;
								if (isGlobal) {
									this.globalRemaining = 0;
									this.globalResetAt = Math.max(this.globalResetAt, holdUntil);
								} else {
									const bucketHandler = this.getOrCreateHandler(
										this.resolveHandlerKey(routeKey, majorParameter),
									);
									bucketHandler.remaining = 0;
									bucketHandler.resetAt = Math.max(
										bucketHandler.resetAt,
										holdUntil,
									);
								}

								if (attempt >= this.maxRetries) {
									throw new HTTPError(
										429,
										upperMethod,
										path,
										`Rate limited on ${routeKey} after ${attempt} retries`,
									);
								}
								attempt++;
								this.metrics.retries += 1;
								await this.sleepWithDeadline(
									waitMs,
									deadlineAt,
									options?.signal,
									routeKey,
								);
								// Leave the old queue so the retry joins the bucket learned from headers.
								throw new RetrySignal();
							}

							if (
								response.status >= 500 &&
								isIdempotent &&
								attempt < this.maxRetries
							) {
								await response.body?.cancel().catch(() => {});
								attempt++;
								this.metrics.retries += 1;
								await this.sleepWithDeadline(
									jitteredBackoff(attempt),
									deadlineAt,
									options?.signal,
									routeKey,
								);
								continue;
							}

							if (!response.ok) {
								if (response.status === 401 && options?.auth !== false) {
									this.tokenInvalidated = true;
								}
								const errText = await response.text().catch(() => "");
								let parsed:
									| { code?: number; message?: string; errors?: unknown }
									| undefined;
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
										upperMethod,
										path,
										parsed.code,
										parsed.message ?? response.statusText,
										parsed.errors,
									);
								}
								throw new HTTPError(response.status, upperMethod, path);
							}

							if (response.status === 204) {
								return undefined as T;
							}

							return (await response.json()) as T;
						}
					},
				);
			} catch (err) {
				if (err instanceof RetrySignal) continue;
				throw err;
			}
		}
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
			const bytes =
				file.data.buffer instanceof ArrayBuffer &&
				file.data.byteOffset === 0 &&
				file.data.byteLength === file.data.buffer.byteLength
					? file.data.buffer
					: new Uint8Array(file.data).buffer;
			const blob = new Blob([bytes], {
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
			{ auth: false, skipGlobalLimit: true },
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
			{ auth: false, skipGlobalLimit: true },
		);
	}

	async deleteOriginalInteractionResponse(
		applicationId: string,
		interactionToken: string,
	): Promise<void> {
		return this.delete<void>(
			`/webhooks/${applicationId}/${interactionToken}/messages/@original`,
			{ auth: false, skipGlobalLimit: true },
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
			{ auth: false, skipGlobalLimit: true },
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
		data: {
			content?: string;
			components?: APIMessageComponent[];
			flags?: number;
			allowed_mentions?: APIAllowedMentions;
		},
	): Promise<APIMessage> {
		const sanitized = sanitizeMessageData({ ...data }, recipientId);
		const dm = await this.createDM(recipientId);
		return this.post<APIMessage>(`/channels/${dm.id}/messages`, sanitized);
	}

	async getInvite(code: string): Promise<APIInvite> {
		return this.get<APIInvite>(
			`/invites/${encodeURIComponent(code)}?with_counts=true&with_expiration=true`,
		);
	}
}
