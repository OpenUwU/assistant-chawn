/**
 * Credits: The OpenUwU Project
 * Author:  @bre4d777 and collaborators
 * Project: Assistant Chawn
 * github.com/openUwU/assistant-chawn
 */

import type { InteractionHandler } from "../../interactions/index.js";
import { MemoryCache } from "../../lib/cache.js";
import {
	buildDeployPayload,
	getCommandKey,
	resolveCommandFromInteraction,
} from "../commandTree.js";
import {
	ApplicationIntegrationType,
	type RESTPostAPIApplicationCommandsJSONBody,
} from "../types/commands.js";
import type { APIInteraction } from "../types/interactions.js";
import { DiscordClient, type DiscordClientOptions } from "./DiscordClient.js";

export interface Command {
	data: any;
	skipAutoDefer?: boolean;
	ephemeral?: boolean;
	/** Per-command cooldown in ms (bypasses default 5s global cooldown if set; 0 disables) */
	cooldown?: number;
	autocomplete?: (interaction: any, client: BotClient) => Promise<void>;
	execute: (interaction: any, client: BotClient) => Promise<void>;
}

/**
 * Bot-framework client extending DiscordClient with slash-command registry,
 * interaction routing, and in-memory caching.
 */
export class BotClient extends DiscordClient {
	commands: Map<string, Command>;
	commandIds: Map<string, string>;
	interactionHandlers: Map<string, InteractionHandler>;
	cache: MemoryCache<unknown>;
	commandsDeployed = false;

	constructor(
		tokenOrOptions: string | DiscordClientOptions,
		applicationId = "",
	) {
		const opts: DiscordClientOptions =
			typeof tokenOrOptions === "string"
				? { token: tokenOrOptions, applicationId, intents: 0 }
				: tokenOrOptions;
		super(opts);

		this.commands = new Map();
		this.commandIds = new Map();
		this.interactionHandlers = new Map();
		this.cache = new MemoryCache<unknown>(60_000);
	}

	registerCommand(command: Command): void {
		const key = getCommandKey(command);
		if (this.commands.has(key)) {
			throw new Error(`Duplicate command registration for "/${key}".`);
		}
		this.commands.set(key, command);
	}

	resolveCommand(
		interaction: APIInteraction,
	): { command: Command; key: string } | null {
		return resolveCommandFromInteraction(this.commands, interaction);
	}

	getDeployPayload(): RESTPostAPIApplicationCommandsJSONBody[] {
		return buildDeployPayload(this.commands.values());
	}

	/**
	 * Proactive DMs (outside interaction responses) require a server-installed
	 * bot. That capability is enabled when at least one registered command is
	 * deployed with GUILD_INSTALL (see ENABLE_GUILD_INSTALL in commands/index.ts).
	 */
	supportsProactiveDms(): boolean {
		for (const command of this.commands.values()) {
			const types = (
				command.data as { integration_types?: unknown } | undefined
			)?.integration_types;
			if (
				Array.isArray(types) &&
				types.includes(ApplicationIntegrationType.GuildInstall)
			) {
				return true;
			}
		}
		return false;
	}

	registerInteractionHandler(
		customId: string,
		handler: InteractionHandler,
	): void {
		if (!customId) {
			throw new Error("Interaction handler custom_id must be non-empty.");
		}
		if (this.interactionHandlers.has(customId)) {
			throw new Error(
				`Duplicate interaction handler registration for "${customId}".`,
			);
		}
		this.interactionHandlers.set(customId, handler);
	}

	getCommand(name: string): Command | undefined {
		return this.commands.get(name);
	}

	getInteractionHandler(customId: string): InteractionHandler | undefined {
		const exact = this.interactionHandlers.get(customId);
		if (exact) {
			return exact;
		}

		const colonIndex = customId.indexOf(":");
		if (colonIndex !== -1) {
			return this.interactionHandlers.get(customId.substring(0, colonIndex));
		}

		return undefined;
	}

	override close(): void {
		super.close();
		this.cache.destroy();
	}
}
