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

export async function fetchJson<T>(
	url: string,
	init: RequestInit = {},
	timeoutMs = 8000,
): Promise<T> {
	const controller = new AbortController();
	const timer = setTimeout(() => controller.abort(), timeoutMs);

	try {
		const res = await fetch(url, { ...init, signal: controller.signal });
		if (!res.ok) {
			await res.body?.cancel().catch(() => {});
			throw new HttpError(
				res.status,
				`Request to ${url} failed with status ${res.status}`,
			);
		}
		return (await res.json()) as T;
	} finally {
		clearTimeout(timer);
	}
}
