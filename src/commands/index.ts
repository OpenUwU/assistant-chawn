/**
 * Credits: The OpenUwU Project
 * Author:  @bre4d777 and collaborators
 * Project: Assistant Chawn
 * github.com/openUwU/assistant-chawn
 */

import type { Command } from "../discord/client.js";
import { getCommandKey } from "../discord/commandTree.js";
import { ApplicationIntegrationType } from "../discord/types.js";
import { loadModulesWithSourcesFromDir } from "../lib/loader.js";
import { formatLoaderSource } from "../interactions/loader.js";

/**
 * By default every command is USER_INSTALL only. Deployments that need
 * server-installed bot capabilities (for example reliable proactive DM
 * reminders) can opt in to GUILD_INSTALL as well with
 * ENABLE_GUILD_INSTALL=true and install the bot in a server.
 */
function applyDeploymentIntegrationTypes(command: Command): void {
	const raw = process.env.ENABLE_GUILD_INSTALL?.trim().toLowerCase();
	if (raw !== "1" && raw !== "true" && raw !== "yes") return;
	const data = command.data;
	if (!data || typeof data !== "object") return;
	const current = Array.isArray(data.integration_types)
		? (data.integration_types as ApplicationIntegrationType[])
		: [ApplicationIntegrationType.UserInstall];
	if (!current.includes(ApplicationIntegrationType.GuildInstall)) {
		data.integration_types = [
			...current,
			ApplicationIntegrationType.GuildInstall,
		];
	}
}

export async function loadCommands(): Promise<Command[]> {
	const mods = await loadModulesWithSourcesFromDir<{ default?: Command }>(
		import.meta.url,
		{ recursive: true },
	);
	const loaded: Command[] = [];
	const seen = new Map<string, string>();
	for (const { file, module: mod } of mods) {
		if (!mod.default?.data) continue;
		const source = formatLoaderSource(file);
		const key = getCommandKey(mod.default);
		const existing = seen.get(key);
		if (existing) {
			throw new Error(
				`Duplicate command key "/${key}" in ${existing} and ${source}.`,
			);
		}
		seen.set(key, source);
		applyDeploymentIntegrationTypes(mod.default);
		loaded.push(mod.default);
	}
	return loaded;
}
