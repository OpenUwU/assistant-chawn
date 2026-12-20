/**
 * Credits: The OpenUwU Project
 * Author:  @bre4d777 and collaborators
 * Project: Assistant Chawn
 * github.com/openUwU/assistant-chawn
 */

import { readdirSync } from "node:fs";
import { dirname, extname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

function collectFiles(
	dir: string,
	targetExt: string,
	recursive: boolean,
): string[] {
	const results: string[] = [];
	const entries = readdirSync(dir, { withFileTypes: true }).sort((a, b) =>
		a.name.localeCompare(b.name),
	);

	for (const entry of entries) {
		const fullPath = join(dir, entry.name);
		if (entry.isDirectory()) {
			if (recursive) {
				results.push(...collectFiles(fullPath, targetExt, true));
			}
			continue;
		}
		if (!entry.isFile()) continue;
		if (entry.name.endsWith(".d.ts")) continue;
		if (entry.name === `index${targetExt}`) continue;
		if (extname(entry.name) !== targetExt) continue;
		results.push(fullPath);
	}

	return results;
}

export interface LoadedModuleWithSource<T> {
	file: string;
	module: T;
}

export async function loadModulesWithSourcesFromDir<
	T = Record<string, unknown>,
>(
	callerMetaUrl: string,
	options: { recursive?: boolean } = {},
): Promise<LoadedModuleWithSource<T>[]> {
	const callerPath = fileURLToPath(callerMetaUrl);
	const dir = dirname(callerPath);
	const targetExt = extname(callerPath) || ".js";
	const files = collectFiles(dir, targetExt, options.recursive ?? false);

	const results = await Promise.allSettled(
		files.map(async (file) => ({
			file,
			module: (await import(pathToFileURL(file).href)) as T,
		})),
	);

	const loaded: LoadedModuleWithSource<T>[] = [];
	for (let i = 0; i < results.length; i++) {
		const res = results[i];
		if (res.status === "fulfilled") {
			loaded.push(res.value);
		} else {
			console.error(`Failed to load module ${files[i]}:`, res.reason);
		}
	}
	return loaded;
}

export async function loadModulesFromDir<T = Record<string, unknown>>(
	callerMetaUrl: string,
	options: { recursive?: boolean } = {},
): Promise<T[]> {
	const loaded = await loadModulesWithSourcesFromDir<T>(callerMetaUrl, options);
	return loaded.map((entry) => entry.module);
}
