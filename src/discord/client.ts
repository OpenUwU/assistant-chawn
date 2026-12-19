/**
 * Credits: The OpenUwU Project
 * Author:  @bre4d777 and collaborators
 * Project: Assistant Chawn
 * github.com/openUwU/assistant-chawn
 */

import {
	buildDeployPayload,
	getCommandKey,
	resolveCommandFromInteraction,
} from "./commandTree.js";
import { DiscordREST } from "./rest.js";
import { DiscordGateway } from "./gateway.js";
import type {
	APIInteraction,
	APIUser,
	RESTPostAPIApplicationCommandsJSONBody,
} from "./types.js";
import type { InteractionHandler } from "../interactions/index.js";
import { MemoryCache } from "../lib/cache.js";

export interface Command {
	data: any;
	skipAutoDefer?: boolean;
	ephemeral?: boolean;
	/** Per-command cooldown in ms (bypasses default 5s global cooldown if set; 0 disables) */
	cooldown?: number;
	autocomplete?: (interaction: any, client: BotClient) => Promise<void>;
	execute: (interaction: any, client: BotClient) => Promise<void>;
}

export class BotClient {
	rest: DiscordREST;
	gateway: DiscordGateway;
	commands: Map<string, Command>;
	commandIds: Map<string, string>;
	interactionHandlers: Map<string, InteractionHandler>;
	cache: MemoryCache<unknown>;
	applicationId: string;
	user: APIUser | null = null;
	readyTimestamp: number | null = null;

	constructor(token: string, applicationId: string) {
		this.applicationId = applicationId;

		this.rest = new DiscordREST(token);

		// UserInstall Guild + BotDM + PrivateChannel — no guild intents needed
		this.gateway = new DiscordGateway(token, 0, this.rest);

		this.commands = new Map();
		this.commandIds = new Map();
		this.interactionHandlers = new Map();
		this.cache = new MemoryCache<unknown>(60_000);
	}

	get uptime(): number {
		return this.readyTimestamp ? Date.now() - this.readyTimestamp : 0;
	}

	async connect(): Promise<void> {
		await this.gateway.connect();
		this.rest.startKeepAlive();
	}

	registerCommand(command: Command): void {
		this.commands.set(getCommandKey(command), command);
	}

	resolveCommand(
		interaction: APIInteraction,
	): { command: Command; key: string } | null {
		return resolveCommandFromInteraction(this.commands, interaction);
	}

	getDeployPayload(): RESTPostAPIApplicationCommandsJSONBody[] {
		return buildDeployPayload(this.commands.values());
	}

	registerInteractionHandler(
		customId: string,
		handler: InteractionHandler,
	): void {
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

	on(event: string, handler: (data: any) => void): void {
		this.gateway.on(event, handler);
	}

	close(): void {
		this.rest.stopKeepAlive();
		this.gateway.close();
		this.cache.destroy();
	}
}
