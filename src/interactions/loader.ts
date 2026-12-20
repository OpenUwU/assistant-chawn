/**
 * Credits: The OpenUwU Project
 * Author:  @bre4d777 and collaborators
 * Project: Assistant Chawn
 * github.com/openUwU/assistant-chawn
 */

import { relative } from "node:path";
import { loadModulesWithSourcesFromDir } from "../lib/loader.js";
import type { InteractionHandler } from "./types.js";

export interface LoadedInteractionHandler {
	handler: InteractionHandler;
	source: string;
}

export function formatLoaderSource(file: string): string {
	const rel = relative(process.cwd(), file);
	return rel && !rel.startsWith("..") ? rel : file;
}

export async function loadHandlerEntries(
	callerMetaUrl: string,
): Promise<Map<string, LoadedInteractionHandler>> {
	const mods =
		await loadModulesWithSourcesFromDir<
			Record<string, Record<string, InteractionHandler> | undefined>
		>(callerMetaUrl);
	const merged = new Map<string, LoadedInteractionHandler>();
	for (const { file, module: mod } of mods) {
		const source = formatLoaderSource(file);
		for (const exported of Object.values(mod)) {
			if (!exported || typeof exported !== "object") continue;
			for (const [customId, handler] of Object.entries(exported)) {
				if (!customId) {
					throw new Error(
						`Invalid interaction handler with empty custom_id in ${source}.`,
					);
				}
				const isValidHandler =
					typeof handler === "function" ||
					(handler !== null &&
						typeof handler === "object" &&
						typeof handler.execute === "function");
				if (!isValidHandler) {
					throw new TypeError(
						`Invalid interaction handler "${customId}" in ${source}: expected a function or { execute }.`,
					);
				}
				const existing = merged.get(customId);
				if (existing) {
					throw new Error(
						`Duplicate interaction handler "${customId}" in ${existing.source} and ${source}.`,
					);
				}
				merged.set(customId, { handler, source });
			}
		}
	}
	return merged;
}

export async function loadHandlerRecord(
	callerMetaUrl: string,
): Promise<Record<string, InteractionHandler>> {
	const entries = await loadHandlerEntries(callerMetaUrl);
	const record: Record<string, InteractionHandler> = {};
	for (const [customId, entry] of entries) {
		record[customId] = entry.handler;
	}
	return record;
}
