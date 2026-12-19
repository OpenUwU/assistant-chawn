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

/**
 * Discord REST API client using global fetch
 * Supports JSON payloads, multipart/form-data with attachments, and 429 retry handling
 */
export class DiscordREST {
	private token: string;
	private keepAliveTimer: NodeJS.Timeout | null = null;

	constructor(token: string) {
		this.token = token;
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

		const response = await fetch(url, {
			method,
			headers,
			body: requestBody,
			signal: AbortSignal.timeout(30_000),
		});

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
			body: { recipient_id: recipientId },
		});
	}

	async sendDM(
		recipientId: string,
		data: { content?: string; components?: unknown[]; flags?: number },
	): Promise<APIMessage> {
		const dm = await this.createDM(recipientId);
		return this.request<APIMessage>("POST", `/channels/${dm.id}/messages`, {
			body: data,
		});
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
