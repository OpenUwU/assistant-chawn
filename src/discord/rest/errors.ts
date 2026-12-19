/**
 * Credits: The OpenUwU Project
 * Author:  @bre4d777 and collaborators
 * Project: Assistant Chawn
 * github.com/openUwU/assistant-chawn
 */

export class HTTPError extends Error {
	readonly status: number;
	readonly method: string;
	readonly path: string;
	readonly rawBody: string;

	constructor(
		status: number,
		method: string,
		path: string,
		rawBody: string,
		message?: string,
	) {
		super(message ?? `HTTP ${status} on ${method} ${path} - ${rawBody}`);
		this.name = "HTTPError";
		this.status = status;
		this.method = method;
		this.path = path;
		this.rawBody = rawBody;
	}
}

export class DiscordAPIError extends HTTPError {
	readonly code: number;
	readonly errors?: unknown;

	constructor(
		status: number,
		method: string,
		path: string,
		rawBody: string,
		code: number,
		apiMessage: string,
		errors?: unknown,
	) {
		super(
			status,
			method,
			path,
			rawBody,
			`Discord API error: ${status} (${code}) ${apiMessage}`,
		);
		this.name = "DiscordAPIError";
		this.code = code;
		this.errors = errors;
	}
}
