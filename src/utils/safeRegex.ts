/**
 * Credits: The OpenUwU Project
 * Author:  @bre4d777 and collaborators
 * Project: Assistant Chawn
 * github.com/openUwU/assistant-chawn
 */

import { Worker } from "node:worker_threads";

const DEFAULT_TIMEOUT_MS = 250;
const MAX_WORKER_HEAP_MB = 32;

export interface RegexMatch {
	index: number;
	text: string;
	groups: string[];
}

export interface RegexRunResult {
	ok: boolean;
	error?: string;
	timedOut?: boolean;
	matches: RegexMatch[];
}

// The worker source is a string so the same code runs from src (tsx) and dist.
const WORKER_SOURCE = `
const { parentPort, workerData } = require("node:worker_threads");
const { pattern, flags, text, maxMatches } = workerData;
try {
	const re = new RegExp(pattern, flags);
	const matches = [];
	for (;;) {
		const m = re.exec(text);
		if (!m) break;
		matches.push({
			index: m.index,
			text: m[0],
			groups: m.slice(1).map((g) => (typeof g === "string" ? g : "")),
		});
		if (!re.global || matches.length >= maxMatches) break;
		if (m[0].length === 0) re.lastIndex += 1;
	}
	parentPort.postMessage({ ok: true, matches });
} catch (err) {
	parentPort.postMessage({
		ok: false,
		error: err && err.message ? String(err.message) : String(err),
	});
}
`;

/**
 * Run a user-supplied regex in a separate thread. A runaway pattern would
 * otherwise block the event loop (and the gateway heartbeat) for minutes.
 */
export function runRegex(
	pattern: string,
	flags: string,
	text: string,
	maxMatches: number,
	timeoutMs = DEFAULT_TIMEOUT_MS,
): Promise<RegexRunResult> {
	return new Promise((resolve) => {
		let settled = false;
		let worker: Worker;
		try {
			worker = new Worker(WORKER_SOURCE, {
				eval: true,
				workerData: { pattern, flags, text, maxMatches },
				resourceLimits: { maxOldGenerationSizeMb: MAX_WORKER_HEAP_MB },
			});
		} catch (err) {
			resolve({
				ok: false,
				error: err instanceof Error ? err.message : String(err),
				matches: [],
			});
			return;
		}

		const finish = (result: RegexRunResult): void => {
			if (settled) return;
			settled = true;
			clearTimeout(timer);
			worker.removeAllListeners();
			void worker.terminate();
			resolve(result);
		};

		const timer = setTimeout(() => {
			finish({ ok: false, timedOut: true, matches: [] });
		}, timeoutMs);
		timer.unref?.();

		worker.on("message", (message: RegexRunResult) => finish(message));
		worker.on("error", (err) => {
			finish({
				ok: false,
				error: err instanceof Error ? err.message : String(err),
				matches: [],
			});
		});
		worker.on("exit", (code) => {
			finish({
				ok: false,
				error: `Regex worker exited with code ${code}.`,
				matches: [],
			});
		});
	});
}
