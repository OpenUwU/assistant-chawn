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

export async function loadModulesFromDir<T = Record<string, unknown>>(
	callerMetaUrl: string,
	options: { recursive?: boolean } = {},
): Promise<T[]> {
	const callerPath = fileURLToPath(callerMetaUrl);
	const dir = dirname(callerPath);
	const targetExt = extname(callerPath) || ".js";
	const files = collectFiles(dir, targetExt, options.recursive ?? false);

	const modules = await Promise.all(
		files.map((file) => import(pathToFileURL(file).href) as Promise<T>),
	);
	return modules;
}
