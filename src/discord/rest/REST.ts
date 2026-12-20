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
import type { APIInvite, APIUser } from "../types/entities.js";
import type { APIGateway, APIGatewayBot } from "../types/gateway.js";
import type {
	APICommandAutocompleteInteractionResponse,
	APIInteractionResponse,
	APIModalInteractionResponse,
} from "../types/interactions.js";
import type {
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
const KEEPALIVE_INTERVAL_MS = 25_000;

const IDEMPOTENT_METHODS = new Set(["GET", "HEAD", "PUT", "DELETE", "OPTIONS"]);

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
	private readonly routeToBucketHash = new Map<string, string>();
	private readonly handlers = new Map<string, BucketHandler>();

	// Global counter-based rate limiter (50/s documented default, shared delay promise)
	private globalRemaining: number;
	private globalResetAt = 0;
	private globalDelay: Promise<void> | null = null;

	private sweepTimer: ReturnType<typeof setInterval> | null = null;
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
		this.globalRps = Math.max(
			1,
			opts.globalRequestsPerSecond ?? DEFAULT_GLOBAL_RPS,
		);
		this.offsetMs = Math.max(0, opts.offsetMs ?? DEFAULT_OFFSET_MS);
		this.maxQueueDepth = Math.max(
			1,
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
		const hash = this.routeToBucketHash.get(routeKey);
		return hash ? `${hash}:${majorParameter}` : routeKey;
	}

	/**
	 * Active-safe cleanup: only removes handlers whose queue is empty and
	 * whose rate-limit window has expired.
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
	}

	private async enqueueBucket<T>(
		routeKey: string,
		majorParameter: string,
		signal: AbortSignal | undefined,
		fn: (handler: BucketHandler) => Promise<T>,
	): Promise<T> {
		const handlerKey = this.resolveHandlerKey(routeKey, majorParameter);
		const handler = this.getOrCreateHandler(handlerKey);
		if (handler.queueDepth >= this.maxQueueDepth) {
			throw new RateLimitQueueError(
				`Rate limit queue full (${this.maxQueueDepth}) for ${routeKey}`,
			);
		}

		handler.queueDepth += 1;
		const prev = handler.tail;
		let release!: () => void;
		handler.tail = new Promise<void>((resolve) => {
			release = resolve;
		});

		try {
			await prev;
			signal?.throwIfAborted?.();
			return await fn(handler);
		} finally {
			handler.queueDepth -= 1;
			handler.lastUsedAt = Date.now();
			release();
		}
	}

	private async acquireGlobalSlot(signal?: AbortSignal): Promise<void> {
		while (true) {
			signal?.throwIfAborted?.();
			if (this.globalDelay) {
				await this.globalDelay;
				continue;
			}

			const now = Date.now();
			if (this.globalResetAt <= now) {
				this.globalResetAt = now + 1000;
				this.globalRemaining = this.globalRps;
			}

			if (this.globalRemaining > 0) {
				this.globalRemaining -= 1;
				return;
			}

			const waitMs = Math.max(1, this.globalResetAt - now + this.offsetMs);
			if (!this.globalDelay) {
				this.globalDelay = sleep(waitMs).finally(() => {
					this.globalDelay = null;
					this.globalRemaining = this.globalRps;
					this.globalResetAt = Date.now() + 1000;
				});
			}
			await this.globalDelay;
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
			this.routeToBucketHash.set(routeKey, bucketHash);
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

	startKeepAlive(): void {
		this.stopKeepAlive();
		this.keepAliveTimer = setInterval(() => {
			this.getGateway().catch(() => {});
		}, KEEPALIVE_INTERVAL_MS);
		this.keepAliveTimer.unref?.();
	}

	stopKeepAlive(): void {
		if (this.keepAliveTimer) {
			clearInterval(this.keepAliveTimer);
			this.keepAliveTimer = null;
		}
	}

	destroy(): void {
		this.stopKeepAlive();
		if (this.sweepTimer) {
			clearInterval(this.sweepTimer);
			this.sweepTimer = null;
		}
		this.handlers.clear();
		this.routeToBucketHash.clear();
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
		const { routeKey, majorParameter, isInteractionEndpoint } = parseRoute(
			upperMethod,
			path,
		);
		const isIdempotent =
			options?.idempotent ?? IDEMPOTENT_METHODS.has(upperMethod);
		const deadlineAt =
			options?.deadlineMs !== undefined
				? Date.now() + options.deadlineMs
				: undefined;

		return this.enqueueBucket(
			routeKey,
			majorParameter,
			options?.signal,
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

				const timeoutMs = options?.timeoutMs ?? this.defaultTimeoutMs;
				let attempt = 0;

				while (true) {
					if (deadlineAt !== undefined && Date.now() >= deadlineAt) {
						throw new RateLimitQueueError(
							`Request deadline exceeded for ${routeKey}`,
						);
					}

					// Refresh active handler in case routeToBucketHash was populated by an earlier request
					const activeHandler = this.getOrCreateHandler(
						this.resolveHandlerKey(routeKey, majorParameter),
					);
					const now = Date.now();
					if (activeHandler.resetAt > now && activeHandler.remaining <= 0) {
						await sleep(activeHandler.resetAt - now, options?.signal);
					}
					if (activeHandler.remaining > 0) {
						activeHandler.remaining -= 1;
					}

					if (!isInteractionEndpoint) {
						await this.acquireGlobalSlot(options?.signal);
					}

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

					let response: Response;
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
						await sleep(jitteredBackoff(attempt), options?.signal);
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
						const retryMs = parseRetryAfterMs(
							response.headers.get("Retry-After"),
						);
						const scope = response.headers.get("X-RateLimit-Scope");
						const isGlobal =
							scope === "global" ||
							response.headers.get("X-RateLimit-Global") === "true";

						let waitMs = retryMs + this.offsetMs;
						try {
							const errData = (await response.json()) as {
								retry_after?: number;
								global?: boolean;
							};
							if (errData.retry_after !== undefined) {
								waitMs = Math.ceil(errData.retry_after * 1000) + this.offsetMs;
							}
							if (isGlobal || errData.global) {
								this.globalRemaining = 0;
								this.globalResetAt = Date.now() + waitMs;
							} else {
								// Apply sublimit / shared-scope backoff to the active bucket handler too
								const bucketHandler = this.getOrCreateHandler(
									this.resolveHandlerKey(routeKey, majorParameter),
								);
								bucketHandler.remaining = 0;
								bucketHandler.resetAt = Date.now() + waitMs;
							}
						} catch {
							await response.body?.cancel().catch(() => {});
							if (isGlobal) {
								this.globalRemaining = 0;
								this.globalResetAt = Date.now() + waitMs;
							}
						}

						if (attempt >= this.maxRetries + 2) {
							throw new HTTPError(
								429,
								upperMethod,
								path,
								`Rate limited on ${routeKey} after ${attempt} retries`,
							);
						}
						attempt++;
						await sleep(waitMs, options?.signal);
						continue;
					}

					if (
						response.status >= 500 &&
						isIdempotent &&
						attempt < this.maxRetries
					) {
						await response.body?.cancel().catch(() => {});
						attempt++;
						await sleep(jitteredBackoff(attempt), options?.signal);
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
		data: {
			content?: string;
			components?: unknown[];
			flags?: number;
			allowed_mentions?: unknown;
		},
	): Promise<APIMessage> {
		const dm = await this.createDM(recipientId);
		return this.post<APIMessage>(`/channels/${dm.id}/messages`, {
			...data,
			allowed_mentions: data.allowed_mentions ?? { parse: [] },
		});
	}

	async getInvite(code: string): Promise<APIInvite> {
		return this.get<APIInvite>(
			`/invites/${encodeURIComponent(code)}?with_counts=true&with_expiration=true`,
		);
	}
}
