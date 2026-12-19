/**
 * Credits: The OpenUwU Project
 * Author:  @bre4d777 and collaborators
 * Project: Assistant Chawn
 * github.com/openUwU/assistant-chawn
 */

import type {
	APIApplicationCommand,
	APIGateway,
	APIGatewayBot,
	APIInteractionResponse,
	APIInvite,
	APIMessage,
	APIUser,
	AttachmentFile,
	RESTPostAPIApplicationCommandsJSONBody,
	RESTPostAPIInteractionFollowupJSONBody,
	RESTPatchAPIInteractionOriginalResponseJSONBody,
} from "./types.js";

const API_BASE = "https://discord.com/api/v10";
const MAX_RETRIES = 3;
const GLOBAL_RATE_LIMIT = 45;
const GLOBAL_WINDOW_MS = 1_000;
const MAX_BUCKET_CACHE = 512;

interface BucketState {
	remaining: number;
	resetAt: number;
}

function getRouteKey(method: string, path: string): string {
	const clean = path.split("?")[0];
	const parts = clean.split("/");
	// Keep major parameters (channels/:id, guilds/:id, webhooks/:id/:token)
	const normalized: string[] = [];
	for (let i = 0; i < parts.length; i++) {
		const seg = parts[i];
		if (!seg) continue;
		const prev = parts[i - 1];
		if (
			/^\d{15,22}$/.test(seg) &&
			prev !== "channels" &&
			prev !== "guilds" &&
			prev !== "webhooks"
		) {
			normalized.push(":id");
		} else if (parts[i - 2] === "webhooks" && seg.length > 20) {
			normalized.push(":token");
		} else {
			normalized.push(seg);
		}
	}
	return `${method}:${normalized.join("/")}`;
}

/**
 * Discord REST API client using global fetch
 * Supports JSON payloads, multipart/form-data, global 45 req/s + per-route rate limiting, and 429 retries
 */
export class DiscordREST {
	private token: string;
	private keepAliveTimer: NodeJS.Timeout | null = null;
	private globalTimestamps: number[] = [];
	private globalBlockedUntil = 0;
	private slotLock: Promise<void> = Promise.resolve();
	private routeToBucket = new Map<string, string>();
	private buckets = new Map<string, BucketState>();

	constructor(token: string) {
		this.token = token;
	}

	private async acquireRateLimitSlot(routeKey: string): Promise<void> {
		let release!: () => void;
		const prev = this.slotLock;
		this.slotLock = new Promise<void>((resolve) => {
			release = resolve;
		});
		await prev;

		try {
			while (true) {
				const now = Date.now();
				if (this.globalBlockedUntil > now) {
					await new Promise((r) =>
						setTimeout(r, this.globalBlockedUntil - now),
					);
					continue;
				}

				const bucketId = this.routeToBucket.get(routeKey);
				if (bucketId) {
					const state = this.buckets.get(bucketId);
					if (state) {
						if (state.resetAt <= now) {
							this.buckets.delete(bucketId);
						} else if (state.remaining <= 0) {
							await new Promise((r) => setTimeout(r, state.resetAt - now));
							continue;
						}
					}
				}

				const cutoff = now - GLOBAL_WINDOW_MS;
				while (
					this.globalTimestamps.length > 0 &&
					this.globalTimestamps[0] <= cutoff
				) {
					this.globalTimestamps.shift();
				}

				if (this.globalTimestamps.length >= GLOBAL_RATE_LIMIT) {
					const waitMs = Math.max(
						1,
						this.globalTimestamps[0] + GLOBAL_WINDOW_MS - now,
					);
					await new Promise((r) => setTimeout(r, waitMs));
					continue;
				}

				this.globalTimestamps.push(now);
				if (bucketId) {
					const state = this.buckets.get(bucketId);
					if (state && state.remaining > 0) {
						state.remaining -= 1;
					}
				}
				return;
			}
		} finally {
			release();
		}
	}

	private updateBucketFromHeaders(routeKey: string, headers: Headers): void {
		const bucketId = headers.get("X-RateLimit-Bucket");
		const remRaw = headers.get("X-RateLimit-Remaining");
		const resetRaw = headers.get("X-RateLimit-Reset-After");
		if (!bucketId || remRaw === null || resetRaw === null) return;

		const remaining = Number.parseInt(remRaw, 10);
		const resetAfterSec = Number.parseFloat(resetRaw);
		if (!Number.isFinite(remaining) || !Number.isFinite(resetAfterSec)) return;

		if (this.routeToBucket.size >= MAX_BUCKET_CACHE) {
			this.routeToBucket.clear();
		}
		if (this.buckets.size >= MAX_BUCKET_CACHE) {
			const now = Date.now();
			for (const [k, v] of this.buckets) {
				if (v.resetAt <= now) this.buckets.delete(k);
			}
			if (this.buckets.size >= MAX_BUCKET_CACHE) {
				this.buckets.clear();
			}
		}

		this.routeToBucket.set(routeKey, bucketId);
		this.buckets.set(bucketId, {
			remaining,
			resetAt: Date.now() + Math.max(0, resetAfterSec * 1000),
		});
	}

	/**
	 * Periodically ping the Discord API to keep the TLS connection warm
	 */
	startKeepAlive(intervalMs = 25_000): void {
		if (this.keepAliveTimer !== null) return;
		this.keepAliveTimer = setInterval(() => {
			fetch(`${API_BASE}/gateway`, {
				method: "HEAD",
				signal: AbortSignal.timeout(5_000),
			})
				.then((r) => r.body?.cancel().catch(() => {}))
				.catch(() => {});
		}, intervalMs);
		this.keepAliveTimer.unref();
	}

	stopKeepAlive(): void {
		if (this.keepAliveTimer === null) return;
		clearInterval(this.keepAliveTimer);
		this.keepAliveTimer = null;
	}

	/**
	 * Make an authenticated request to the Discord API
	 * Automatically retries on 429 rate limits using Retry-After header
	 */
	private async request<T>(
		method: string,
		path: string,
		body?: unknown | FormData,
		retryCount = 0,
	): Promise<T> {
		const url = `${API_BASE}${path}`;
		const headers: Record<string, string> = {
			Authorization: `Bot ${this.token}`,
		};

		let requestBody: string | FormData | undefined;

		if (body instanceof FormData) {
			requestBody = body;
			// Let fetch set Content-Type with boundary for FormData
		} else if (body !== undefined) {
			headers["Content-Type"] = "application/json";
			requestBody = JSON.stringify(body);
		}

		const routeKey = getRouteKey(method, path);
		await this.acquireRateLimitSlot(routeKey);

		const response = await fetch(url, {
			method,
			headers,
			body: requestBody,
			signal: AbortSignal.timeout(30_000),
		});

		this.updateBucketFromHeaders(routeKey, response.headers);

		if (response.status === 429) {
			if (retryCount >= MAX_RETRIES) {
				await response.body?.cancel().catch(() => {});
				throw new Error(
					`Rate limit exceeded after ${MAX_RETRIES} retries on ${method} ${path}`,
				);
			}

			const retryAfter =
				response.headers.get("Retry-After") ??
				response.headers.get("X-RateLimit-Reset-After");
			const parsedRetry = retryAfter ? Number.parseFloat(retryAfter) : NaN;
			const waitMs =
				Number.isFinite(parsedRetry) && parsedRetry >= 0
					? parsedRetry * 1000
					: 1000;

			if (response.headers.get("X-RateLimit-Global") === "true") {
				this.globalBlockedUntil = Math.max(
					this.globalBlockedUntil,
					Date.now() + waitMs,
				);
			}

			await response.body?.cancel().catch(() => {});

			console.warn(
				`Rate limited on ${method} ${path}, retrying after ${waitMs}ms (attempt ${retryCount + 1}/${MAX_RETRIES})`,
			);

			await new Promise((resolve) => setTimeout(resolve, waitMs));
			return this.request<T>(method, path, body, retryCount + 1);
		}

		if (!response.ok) {
			const errorText = await response.text();
			throw new Error(
				`Discord API error: ${response.status} ${response.statusText} - ${errorText}`,
			);
		}

		if (
			response.status === 204 ||
			response.headers.get("content-length") === "0"
		) {
			await response.body?.cancel().catch(() => {});
			return undefined as T;
		}

		return (await response.json()) as T;
	}

	private buildFormData(
		payload: unknown,
		attachments?: AttachmentFile[],
	): FormData {
		const formData = new FormData();
		formData.append("payload_json", JSON.stringify(payload));

		if (attachments && attachments.length > 0) {
			for (let i = 0; i < attachments.length; i++) {
				const attachment = attachments[i];
				const blob = new Blob([attachment.data as Uint8Array<ArrayBuffer>], {
					type: attachment.contentType || "application/octet-stream",
				});
				formData.append(`files[${i}]`, blob, attachment.name);
			}
		}

		return formData;
	}

	async getGateway(): Promise<APIGateway> {
		return this.request<APIGateway>("GET", "/gateway");
	}

	async getGatewayBot(): Promise<APIGatewayBot> {
		return this.request<APIGatewayBot>("GET", "/gateway/bot");
	}

	async setApplicationCommands(
		applicationId: string,
		commands: RESTPostAPIApplicationCommandsJSONBody[],
	): Promise<APIApplicationCommand[]> {
		return this.request<APIApplicationCommand[]>(
			"PUT",
			`/applications/${applicationId}/commands`,
			commands,
		);
	}

	async createInteractionResponse(
		interactionId: string,
		interactionToken: string,
		response: APIInteractionResponse,
		attachments?: AttachmentFile[],
	): Promise<void> {
		const body =
			attachments && attachments.length > 0
				? this.buildFormData(response, attachments)
				: response;

		return this.request<void>(
			"POST",
			`/interactions/${interactionId}/${interactionToken}/callback`,
			body,
		);
	}

	async editOriginalInteractionResponse(
		applicationId: string,
		interactionToken: string,
		response: RESTPatchAPIInteractionOriginalResponseJSONBody,
		attachments?: AttachmentFile[],
	): Promise<APIMessage> {
		const body =
			attachments && attachments.length > 0
				? this.buildFormData(response, attachments)
				: response;

		return this.request<APIMessage>(
			"PATCH",
			`/webhooks/${applicationId}/${interactionToken}/messages/@original`,
			body,
		);
	}

	async createFollowupMessage(
		applicationId: string,
		interactionToken: string,
		message: RESTPostAPIInteractionFollowupJSONBody,
		attachments?: AttachmentFile[],
	): Promise<APIMessage> {
		const body =
			attachments && attachments.length > 0
				? this.buildFormData(message, attachments)
				: message;

		return this.request<APIMessage>(
			"POST",
			`/webhooks/${applicationId}/${interactionToken}`,
			body,
		);
	}

	async deleteFollowupMessage(
		applicationId: string,
		interactionToken: string,
		messageId: string,
	): Promise<void> {
		return this.request<void>(
			"DELETE",
			`/webhooks/${applicationId}/${interactionToken}/messages/${messageId}`,
		);
	}

	async getOriginalInteractionResponse(
		applicationId: string,
		interactionToken: string,
	): Promise<APIMessage> {
		return this.request<APIMessage>(
			"GET",
			`/webhooks/${applicationId}/${interactionToken}/messages/@original`,
		);
	}

	async getUser(userId: string): Promise<APIUser> {
		return this.request<APIUser>("GET", `/users/${userId}`);
	}

	async createDM(recipientId: string): Promise<{ id: string }> {
		return this.request<{ id: string }>("POST", "/users/@me/channels", {
			recipient_id: recipientId,
		});
	}

	async sendDM(
		recipientId: string,
		data: { content?: string; components?: unknown[]; flags?: number },
	): Promise<APIMessage> {
		const dm = await this.createDM(recipientId);
		return this.request<APIMessage>(
			"POST",
			`/channels/${dm.id}/messages`,
			data,
		);
	}

	async getInvite(code: string): Promise<APIInvite> {
		return this.request<APIInvite>(
			"GET",
			`/invites/${encodeURIComponent(code)}?with_counts=true&with_expiration=true`,
		);
	}

	async deleteOriginalInteractionResponse(
		applicationId: string,
		interactionToken: string,
	): Promise<void> {
		return this.request<void>(
			"DELETE",
			`/webhooks/${applicationId}/${interactionToken}/messages/@original`,
		);
	}
}
