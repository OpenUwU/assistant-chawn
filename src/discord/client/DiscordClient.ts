/**
 * Credits: The OpenUwU Project
 * Author:  @bre4d777 and collaborators
 * Project: Assistant Chawn
 * github.com/openUwU/assistant-chawn
 */

import { TypedEventEmitter } from "../core/EventEmitter.js";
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
	largeThreshold?: number;
	rest?: Partial<RESTOptions>;
	keepAlive?: boolean;
}

/**
 * Pure, framework-agnostic Discord client composing REST and Gateway
 * with typed dispatch events and automatic READY state tracking.
 */
export class DiscordClient extends TypedEventEmitter<GatewayDispatchEvents> {
	readonly rest: DiscordREST;
	readonly gateway: WebSocketShard;
	applicationId: string;
	user: APIUser | null = null;
	readyTimestamp: number | null = null;
	private readonly useKeepAlive: boolean;

	constructor(options: DiscordClientOptions) {
		super();
		this.applicationId = options.applicationId ?? "";
		this.useKeepAlive = options.keepAlive ?? false;
		this.rest = new DiscordREST({
			token: options.token,
			...options.rest,
		});

		this.gateway = new WebSocketShard({
			token: options.token,
			intents: options.intents ?? 0,
			presence: options.presence,
			largeThreshold: options.largeThreshold,
			getGatewayUrl: () => this.rest.getGateway(),
			onDispatch: (evt, data) => this.handleGatewayDispatch(evt, data),
		});
		this.gateway.on("error", (err) => this.emit("error", err));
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
		return this.gateway.wsPing;
	}

	getPing(): number {
		return this.gateway.wsPing;
	}

	setPresence(presence: GatewayPresence): void {
		this.gateway.setPresence(presence);
	}

	async connect(): Promise<void> {
		await this.gateway.connect();
		if (this.useKeepAlive) {
			this.rest.startKeepAlive();
		}
	}

	close(): void {
		this.rest.stopKeepAlive();
		this.gateway.close();
	}
}
