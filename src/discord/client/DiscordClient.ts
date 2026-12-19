/**
 * Credits: The OpenUwU Project
 * Author:  @bre4d777 and collaborators
 * Project: Assistant Chawn
 * github.com/openUwU/assistant-chawn
 */

import { TypedEventEmitter } from "../core/EventEmitter.js";
import { ShardManager } from "../gateway/ShardManager.js";
import { WebSocketShard } from "../gateway/WebSocketShard.js";
import { DiscordREST, type RESTOptions } from "../rest/REST.js";
import type { APIUser } from "../types/entities.js";
import type {
	APIReadyDispatch,
	GatewayDispatchEvents,
	GatewayPresence,
} from "../types/gateway.js";

export interface DiscordClientOptions {
	token: string;
	applicationId?: string;
	intents?: number;
	presence?: GatewayPresence;
	shards?: number | "auto";
	rest?: Partial<RESTOptions>;
	keepAlive?: boolean;
}

/**
 * Pure, framework-agnostic Discord client composing REST and Gateway/ShardManager
 * with typed dispatch events and automatic READY state tracking.
 */
export class DiscordClient extends TypedEventEmitter<GatewayDispatchEvents> {
	readonly rest: DiscordREST;
	readonly gateway: WebSocketShard;
	readonly shardManager?: ShardManager;
	applicationId: string;
	user: APIUser | null = null;
	readyTimestamp: number | null = null;
	private readonly useKeepAlive: boolean;

	constructor(options: DiscordClientOptions) {
		super();
		this.applicationId = options.applicationId ?? "";
		this.useKeepAlive = options.keepAlive ?? true;
		this.rest = new DiscordREST({
			token: options.token,
			...options.rest,
		});

		const intents = options.intents ?? 0;
		if (options.shards !== undefined && options.shards !== 1) {
			this.shardManager = new ShardManager({
				token: options.token,
				intents,
				shardCount: options.shards,
				presence: options.presence,
				getGatewayBot: () => this.rest.getGatewayBot(),
				onDispatch: (evt, data) => this.handleGatewayDispatch(evt, data),
			});
			this.shardManager.on("error", (err) => this.emit("error", err));
			// Expose first shard once connected or fallback single-shard handle
			this.gateway = new WebSocketShard({
				token: options.token,
				intents,
				presence: options.presence,
				getGatewayUrl: () => this.rest.getGateway(),
				onDispatch: (evt, data) => this.handleGatewayDispatch(evt, data),
			});
		} else {
			this.gateway = new WebSocketShard({
				token: options.token,
				intents,
				presence: options.presence,
				getGatewayUrl: () => this.rest.getGateway(),
				onDispatch: (evt, data) => this.handleGatewayDispatch(evt, data),
			});
			this.gateway.on("error", (err) => this.emit("error", err));
		}
	}

	private handleReady(ready: APIReadyDispatch): void {
		this.user = ready.user;
		this.readyTimestamp = Date.now();
		if (ready.application?.id) {
			this.applicationId = ready.application.id;
		}
	}

	private handleGatewayDispatch(event: string, data: unknown): void {
		if (event === "READY") {
			this.handleReady(data as APIReadyDispatch);
		}
		this.emit(event, data);
	}

	get uptime(): number {
		return this.readyTimestamp ? Date.now() - this.readyTimestamp : 0;
	}

	get wsPing(): number {
		return this.shardManager ? this.shardManager.wsPing : this.gateway.wsPing;
	}

	async connect(): Promise<void> {
		if (this.shardManager) {
			await this.shardManager.connect();
		} else {
			await this.gateway.connect();
		}
		if (this.useKeepAlive) {
			this.rest.startKeepAlive();
		}
	}

	close(): void {
		this.rest.stopKeepAlive();
		if (this.shardManager) {
			this.shardManager.close();
		} else {
			this.gateway.close();
		}
	}
}
