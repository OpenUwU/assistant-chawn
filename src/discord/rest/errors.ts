/**
 * Credits: The OpenUwU Project
 * Author:  @bre4d777 and collaborators
 * Project: Assistant Chawn
 * github.com/openUwU/assistant-chawn
 */

const TOKEN_PATH_RE = /\/(webhooks|interactions)\/(\d+)\/([^/?]+)/g;

/**
 * Redact webhook and interaction tokens from REST paths before logging or attaching to errors.
 */
export function redactPath(path: string): string {
	return path.replace(TOKEN_PATH_RE, "/$1/$2/[REDACTED]");
}

export class HTTPError extends Error {
	readonly status: number;
	readonly method: string;
	readonly path: string;

	constructor(status: number, method: string, path: string, message?: string) {
		const safePath = redactPath(path);
		super(message ?? `HTTP ${status} on ${method} ${safePath}`);
		this.name = "HTTPError";
		this.status = status;
		this.method = method;
		this.path = safePath;
	}
}

export class DiscordAPIError extends HTTPError {
	readonly code: number;
	readonly errors?: unknown;

	constructor(
		status: number,
		method: string,
		path: string,
		code: number,
		apiMessage: string,
		errors?: unknown,
	) {
		super(
			status,
			method,
			path,
			`Discord API error: ${status} (${code}) ${apiMessage}`,
		);
		this.name = "DiscordAPIError";
		this.code = code;
		this.errors = errors;
	}
}

export class RateLimitQueueError extends Error {
	constructor(message: string) {
		super(message);
		this.name = "RateLimitQueueError";
	}
}
