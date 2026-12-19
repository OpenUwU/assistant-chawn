/**
 * Credits: The OpenUwU Project
 * Author:  @bre4d777 and collaborators
 * Project: Assistant Chawn
 * github.com/openUwU/assistant-chawn
 */

import type { AttachmentFile } from "../discord/types.js";

const POPCAT_BASE = "https://api.popcat.xyz/v2";
const TIMEOUT_MS = 10_000;

interface PopcatEnvelope<T> {
	error?: boolean | { message?: string };
	message?: T;
}

export async function popcatJson<T>(path: string): Promise<T> {
	const res = await fetch(`${POPCAT_BASE}${path}`, {
		signal: AbortSignal.timeout(TIMEOUT_MS),
	});
	if (!res.ok) {
		await res.body?.cancel().catch(() => {});
		throw new Error(`PopCat API error (${res.status})`);
	}

	const json = (await res.json()) as PopcatEnvelope<T>;
	if (json.error || json.message === undefined) {
		const msg =
			typeof json.error === "object" && json.error?.message
				? json.error.message
				: "No results found.";
		throw new Error(msg);
	}

	return json.message;
}

export async function popcatImage(
	path: string,
	filename: string,
): Promise<AttachmentFile> {
	const res = await fetch(`${POPCAT_BASE}${path}`, {
		signal: AbortSignal.timeout(TIMEOUT_MS),
	});
	if (!res.ok) {
		await res.body?.cancel().catch(() => {});
		throw new Error(`PopCat image API error (${res.status})`);
	}

	const contentType = res.headers.get("content-type") ?? "image/png";
	const data = new Uint8Array(await res.arrayBuffer());
	return { name: filename, data, contentType };
}
