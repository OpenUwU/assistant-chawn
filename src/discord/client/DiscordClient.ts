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
	private readonly singleGateway?: WebSocketShard;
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
		} else {
			this.singleGateway = new WebSocketShard({
				token: options.token,
				intents,
				presence: options.presence,
				getGatewayUrl: () => this.rest.getGateway(),
				onDispatch: (evt, data) => this.handleGatewayDispatch(evt, data),
			});
			this.singleGateway.on("error", (err) => this.emit("error", err));
		}
	}

	get gateway(): WebSocketShard {
		if (this.singleGateway) return this.singleGateway;
		const first = this.shardManager?.shards.get(0);
		if (first) return first;
		throw new Error("Gateway shard not initialized yet; call connect() first.");
	}

	private handleReady(ready: APIReadyDispatch): void {
		this.user = ready.user;
		this.readyTimestamp ??= Date.now();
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
		return this.shardManager
			? this.shardManager.wsPing
			: (this.singleGateway?.wsPing ?? -1);
	}

	getPing(): number {
		return this.wsPing;
	}

	setPresence(presence: GatewayPresence): void {
		if (this.shardManager) {
			this.shardManager.setPresence(presence);
		} else {
			this.singleGateway?.setPresence(presence);
		}
	}

	async connect(): Promise<void> {
		if (this.shardManager) {
			await this.shardManager.connect();
		} else {
			await this.singleGateway?.connect();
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
			this.singleGateway?.close();
		}
	}
}
