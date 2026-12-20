/**
 * Credits: The OpenUwU Project
 * Author:  @bre4d777 and collaborators
 * Project: Assistant Chawn
 * github.com/openUwU/assistant-chawn
 */

export class HttpError extends Error {
	public readonly status: number;

	constructor(status: number, message: string) {
		super(message);
		this.name = "HttpError";
		this.status = status;
	}
}

const MAX_JSON_BYTES = 5 * 1024 * 1024;

export async function fetchJson<T>(
	url: string,
	init: RequestInit = {},
	timeoutMs = 8000,
	maxBytes = MAX_JSON_BYTES,
): Promise<T> {
	const safeTimeout =
		Number.isFinite(timeoutMs) && timeoutMs > 0 ? timeoutMs : 8000;
	if (
		typeof maxBytes !== "number" ||
		!Number.isFinite(maxBytes) ||
		!Number.isInteger(maxBytes) ||
		maxBytes <= 0
	) {
		throw new RangeError(
			`fetchJson: maxBytes must be a positive finite integer (got ${String(maxBytes)}).`,
		);
	}
	const controller = new AbortController();
	const timer = setTimeout(() => controller.abort(), safeTimeout);
	const signal = init.signal
		? AbortSignal.any([init.signal, controller.signal])
		: controller.signal;

	try {
		const res = await fetch(url, { ...init, signal });
		if (!res.ok) {
			await res.body?.cancel().catch(() => {});
			throw new HttpError(
				res.status,
				`Request to ${url} failed with status ${res.status}`,
			);
		}
		const contentLength = Number(res.headers.get("content-length"));
		if (Number.isFinite(contentLength) && contentLength > maxBytes) {
			await res.body?.cancel().catch(() => {});
			throw new Error(
				`Response from ${url} exceeds ${maxBytes} bytes (${contentLength})`,
			);
		}
		const text = await res.text();
		if (Buffer.byteLength(text, "utf8") > maxBytes) {
			throw new Error(`Response from ${url} exceeds ${maxBytes} bytes`);
		}
		return JSON.parse(text) as T;
	} finally {
		clearTimeout(timer);
	}
}
