/**
 * Credits: The OpenUwU Project
 * Author:  @bre4d777 and collaborators
 * Project: Assistant Chawn
 * github.com/openUwU/assistant-chawn
 */

import { TypedEventEmitter } from "../core/EventEmitter.js";
import type {
	APIGateway,
	APIReadyDispatch,
	GatewayDispatchEvents,
	GatewayPresence,
} from "../types/gateway.js";

export enum GatewayOpcode {
	Dispatch = 0,
	Heartbeat = 1,
	Identify = 2,
	PresenceUpdate = 3,
	VoiceStateUpdate = 4,
	Resume = 6,
	Reconnect = 7,
	RequestGuildMembers = 8,
	InvalidSession = 9,
	Hello = 10,
	HeartbeatAck = 11,
}

export interface GatewayPayload<T = unknown> {
	op: GatewayOpcode;
	d?: T;
	s?: number | null;
	t?: string | null;
}

export interface WebSocketShardOptions {
	token: string;
	intents: number;
	shard?: [number, number];
	presence?: GatewayPresence;
	largeThreshold?: number;
	properties?: {
		os?: string;
		browser?: string;
		device?: string;
	};
	getGatewayUrl: () => Promise<string | APIGateway>;
	onDispatch?: (event: string, data: unknown) => void;
	log?: (message: string) => void;
	error?: (message: string, err?: unknown) => void;
}

export interface GatewayMetrics {
	reconnects: number;
	outboundDrops: number;
	fatalCloses: number;
	wsPing: number;
}

const FATAL_CLOSE_CODES = new Set([4004, 4010, 4011, 4012, 4013, 4014]);
const RESET_SESSION_CLOSE_CODES = new Set([1000, 1001, 4003, 4007, 4009]);
const HELLO_TIMEOUT_MS = 15_000;
const CONNECT_TIMEOUT_MS = 15_000;
const MIN_HEARTBEAT_INTERVAL_MS = 1000;
const MAX_HEARTBEAT_INTERVAL_MS = 24 * 60 * 60 * 1000;
const OUTBOUND_LIMIT = 115;
const OUTBOUND_WINDOW_MS = 60_000;
const MAX_PAYLOAD_BYTES = 4096;
// Discord resets the bot token when a session sends more than 1000 IDENTIFY
// payloads in 24 hours, so a persistent Invalid Session loop must stop.
const MAX_INVALID_SESSION_ATTEMPTS = 5;
// Stop retrying a saved resume endpoint after this many failures and fall back
// to gateway discovery so a stale endpoint cannot keep the bot offline.
const MAX_RESUME_ENDPOINT_ATTEMPTS = 3;
// Only heartbeats are exempt from the 120 events/60s connection budget.
// Identify/Resume are sent on a fresh socket where the window is empty, and
// presence updates are normal gateway events counted against the budget.
const CONTROL_OPCODES = new Set([GatewayOpcode.Heartbeat]);

function buildGatewayUrl(baseUrl: string): string {
	const url = new URL(baseUrl);
	if (!url.searchParams.has("v")) url.searchParams.set("v", "10");
	if (!url.searchParams.has("encoding"))
		url.searchParams.set("encoding", "json");
	return url.toString();
}

export class WebSocketShard extends TypedEventEmitter<GatewayDispatchEvents> {
	private ws: WebSocket | null = null;
	private readonly token: string;
	private readonly intents: number;
	private readonly shard?: [number, number];
	private readonly largeThreshold?: number;
	private readonly properties: { os: string; browser: string; device: string };
	private readonly getGatewayUrl: () => Promise<string | APIGateway>;
	private readonly onDispatch?: (event: string, data: unknown) => void;
	private readonly logFn: (msg: string) => void;
	private readonly errFn: (msg: string, err?: unknown) => void;

	private heartbeatTimer: ReturnType<typeof setInterval> | null = null;
	private firstHeartbeatTimer: ReturnType<typeof setTimeout> | null = null;
	private helloTimer: ReturnType<typeof setTimeout> | null = null;
	private reconnectTimer: ReturnType<typeof setTimeout> | null = null;

	private heartbeatInterval = 0;
	private lastHeartbeatAck = true;
	private lastHeartbeatSentAt = 0;
	public wsPing = -1;

	private sessionId: string | null = null;
	private sequence: number | null = null;
	private resumeGatewayUrl: string | null = null;
	private shouldReconnect = true;
	private isReconnecting = false;
	private reconnectAttempts = 0;
	private invalidSessionAttempts = 0;
	private resumeEndpointAttempts = 0;
	private pendingPresence: GatewayPresence | undefined;
	private outboundTimestamps: number[] = [];
	private connectingPromise: Promise<void> | null = null;
	private helloReceived = false;
	public fatalCloseCode: number | null = null;
	public fatalError: Error | null = null;
	private readonly metrics = {
		reconnects: 0,
		outboundDrops: 0,
		fatalCloses: 0,
	};

	constructor(options: WebSocketShardOptions);
	constructor(
		token: string,
		intents: number,
		gatewayProvider: { getGateway: () => Promise<APIGateway> },
	);
	constructor(
		tokenOrOptions: string | WebSocketShardOptions,
		intentsArg?: number,
		gatewayProviderArg?: { getGateway: () => Promise<APIGateway> },
	) {
		super();
		if (typeof tokenOrOptions === "string") {
			this.token = tokenOrOptions;
			this.intents = intentsArg ?? 0;
			this.getGatewayUrl = () => gatewayProviderArg!.getGateway();
			this.properties = {
				os: process.platform,
				browser: "assistant-chawn",
				device: "assistant-chawn",
			};
			this.logFn = (m) => console.log(`[Gateway] ${m}`);
			this.errFn = (m, e) => console.error(`[Gateway] ${m}`, e ?? "");
		} else {
			this.token = tokenOrOptions.token;
			this.intents = tokenOrOptions.intents;
			this.shard = tokenOrOptions.shard;
			this.pendingPresence = tokenOrOptions.presence;
			this.largeThreshold = tokenOrOptions.largeThreshold;
			this.properties = {
				os: tokenOrOptions.properties?.os ?? process.platform,
				browser: tokenOrOptions.properties?.browser ?? "assistant-chawn",
				device: tokenOrOptions.properties?.device ?? "assistant-chawn",
			};
			this.getGatewayUrl = tokenOrOptions.getGatewayUrl;
			this.onDispatch = tokenOrOptions.onDispatch;
			this.logFn = tokenOrOptions.log ?? ((m) => console.log(`[Gateway] ${m}`));
			this.errFn =
				tokenOrOptions.error ??
				((m, e) => console.error(`[Gateway] ${m}`, e ?? ""));
		}
	}

	get shardId(): number {
		return this.shard?.[0] ?? 0;
	}

	get ping(): number {
		return this.wsPing;
	}

	getPing(): number {
		return this.wsPing;
	}

	getMetrics(): GatewayMetrics {
		return {
			...this.metrics,
			wsPing: this.wsPing,
		};
	}

	async connect(): Promise<void> {
		if (this.fatalCloseCode !== null) {
			throw new Error(
				`Gateway is permanently closed after fatal code ${this.fatalCloseCode}`,
			);
		}
		if (this.connectingPromise) {
			return this.connectingPromise;
		}
		this.shouldReconnect = true;
		this.connectingPromise = (async () => {
			let timer: ReturnType<typeof setTimeout> | undefined;
			try {
				const gw = await Promise.race([
					this.getGatewayUrl(),
					new Promise<never>((_, reject) => {
						timer = setTimeout(() => {
							reject(
								new Error(
									`Gateway URL lookup timed out after ${CONNECT_TIMEOUT_MS}ms`,
								),
							);
						}, CONNECT_TIMEOUT_MS);
						timer.unref?.();
					}),
				]);
				if (!this.shouldReconnect || this.fatalCloseCode !== null) return;
				const baseUrl = typeof gw === "string" ? gw : gw.url;
				this.openWebSocket(buildGatewayUrl(baseUrl));
			} finally {
				if (timer) clearTimeout(timer);
			}
		})();
		try {
			await this.connectingPromise;
		} finally {
			this.connectingPromise = null;
		}
	}

	private clearSession(): void {
		this.sessionId = null;
		this.sequence = null;
		this.resumeGatewayUrl = null;
		this.resumeEndpointAttempts = 0;
	}

	private openWebSocket(url: string): void {
		this.cleanupSocket();
		this.helloReceived = false;
		this.logFn(`Connecting to ${url}`);

		const socket = new WebSocket(url);
		this.ws = socket;

		this.helloTimer = setTimeout(() => {
			if (this.ws === socket) {
				this.errFn("Gateway Hello timeout; closing zombie socket");
				try {
					socket.close(4000, "Hello timeout");
				} catch {
					/* the socket closed on its own */
				}
				this.scheduleReconnect(false);
			}
		}, HELLO_TIMEOUT_MS);

		socket.addEventListener("open", () => {
			if (this.ws !== socket) return;
			this.logFn("WebSocket connection established");
		});

		socket.addEventListener("message", (event) => {
			if (this.ws !== socket) return;
			this.handleMessage(String(event.data));
		});

		socket.addEventListener("close", (event) => {
			if (this.ws !== socket) return;
			this.handleClose(event.code, event.reason);
		});

		socket.addEventListener("error", (event) => {
			if (this.ws !== socket) return;
			this.errFn("WebSocket error:", event);
		});
	}

	private handleMessage(raw: string): void {
		let parsed: unknown;
		try {
			parsed = JSON.parse(raw);
		} catch (err) {
			this.errFn("Failed to parse payload:", err);
			return;
		}
		if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
			this.errFn("Ignoring malformed non-object gateway payload");
			return;
		}
		const payload = parsed as GatewayPayload;

		switch (payload.op) {
			case GatewayOpcode.Hello: {
				if (this.helloTimer) {
					clearTimeout(this.helloTimer);
					this.helloTimer = null;
				}
				if (this.helloReceived) {
					this.errFn(
						"Duplicate Hello received on an active connection; reconnecting...",
					);
					this.scheduleReconnect(false);
					break;
				}
				const d = payload.d as { heartbeat_interval?: number } | undefined;
				const interval = d?.heartbeat_interval;
				if (
					typeof interval !== "number" ||
					!Number.isFinite(interval) ||
					!Number.isInteger(interval) ||
					interval < MIN_HEARTBEAT_INTERVAL_MS ||
					interval > MAX_HEARTBEAT_INTERVAL_MS
				) {
					this.errFn(
						`Malformed Hello heartbeat_interval (${String(interval)}); reconnecting...`,
					);
					this.scheduleReconnect(false);
					break;
				}
				this.helloReceived = true;
				this.handleHello(interval);
				break;
			}
			case GatewayOpcode.HeartbeatAck:
				this.lastHeartbeatAck = true;
				if (this.lastHeartbeatSentAt > 0) {
					this.wsPing = Date.now() - this.lastHeartbeatSentAt;
				}
				break;
			case GatewayOpcode.Heartbeat:
				// Server-requested heartbeat: reply immediately without clobbering scheduled ACK state
				this.sendPayload({ op: GatewayOpcode.Heartbeat, d: this.sequence });
				break;
			case GatewayOpcode.Reconnect:
				this.logFn("Received Reconnect (op 7); reconnecting with backoff...");
				this.scheduleReconnect(false);
				break;
			case GatewayOpcode.InvalidSession:
				this.handleInvalidSession(Boolean(payload.d));
				break;
			case GatewayOpcode.Dispatch: {
				if (!payload.t) {
					this.errFn("Ignoring Dispatch payload without an event name");
					break;
				}
				if (typeof payload.s !== "number" || !Number.isFinite(payload.s)) {
					this.errFn(
						`Ignoring Dispatch "${payload.t}" without a valid sequence number`,
					);
					break;
				}
				this.sequence = payload.s;
				this.handleDispatch(payload.t, payload.d);
				break;
			}
		}
	}

	private handleHello(interval: number): void {
		this.heartbeatInterval = interval;
		this.lastHeartbeatAck = true;
		this.logFn(`Received Hello, heartbeat interval: ${interval}ms`);

		this.startHeartbeat();

		if (this.sessionId && this.sequence !== null) {
			this.resume();
		} else {
			this.identify();
		}
	}

	private handleDispatch(eventName: string, data: unknown): void {
		if (eventName === "READY") {
			const ready = data as APIReadyDispatch;
			this.sessionId = ready.session_id;
			this.resumeGatewayUrl = ready.resume_gateway_url ?? null;
			this.reconnectAttempts = 0;
			this.invalidSessionAttempts = 0;
			this.resumeEndpointAttempts = 0;
			this.isReconnecting = false;
			this.logFn(
				`Ready! Session ID: ${this.sessionId}, User: ${ready.user.username}#${ready.user.discriminator}`,
			);
		} else if (eventName === "RESUMED") {
			this.reconnectAttempts = 0;
			this.invalidSessionAttempts = 0;
			this.resumeEndpointAttempts = 0;
			this.isReconnecting = false;
			this.logFn("Session resumed successfully");
		}

		this.onDispatch?.(eventName, data);
		this.emit(eventName, data);
	}

	private startHeartbeat(): void {
		this.stopHeartbeat();
		const firstDelay = Math.floor(this.heartbeatInterval * Math.random());
		this.logFn(`First heartbeat in ${firstDelay}ms (jittered)`);

		this.firstHeartbeatTimer = setTimeout(() => {
			this.firstHeartbeatTimer = null;
			this.sendHeartbeat(false);
			this.heartbeatTimer = setInterval(() => {
				this.sendHeartbeat(true);
			}, this.heartbeatInterval);
		}, firstDelay);
	}

	private stopHeartbeat(): void {
		if (this.firstHeartbeatTimer) {
			clearTimeout(this.firstHeartbeatTimer);
			this.firstHeartbeatTimer = null;
		}
		if (this.heartbeatTimer) {
			clearInterval(this.heartbeatTimer);
			this.heartbeatTimer = null;
		}
	}

	private sendHeartbeat(checkAck: boolean): void {
		if (checkAck && !this.lastHeartbeatAck) {
			this.errFn("Heartbeat ACK missed (zombie connection); reconnecting...");
			this.scheduleReconnect(false);
			return;
		}

		this.lastHeartbeatAck = false;
		this.lastHeartbeatSentAt = Date.now();
		this.sendPayload({ op: GatewayOpcode.Heartbeat, d: this.sequence });
	}

	private identify(): void {
		this.logFn("Sending Identify");
		const d: Record<string, unknown> = {
			token: this.token,
			intents: this.intents,
			properties: this.properties,
		};
		if (this.shard) {
			d.shard = this.shard;
		}
		if (this.largeThreshold !== undefined) {
			d.large_threshold = this.largeThreshold;
		}
		if (this.pendingPresence) {
			d.presence = this.pendingPresence;
		}
		this.sendPayload({ op: GatewayOpcode.Identify, d });
	}

	private resume(): void {
		this.logFn(
			`Attempting to resume session ${this.sessionId} from sequence ${this.sequence}`,
		);
		this.sendPayload({
			op: GatewayOpcode.Resume,
			d: {
				token: this.token,
				session_id: this.sessionId,
				seq: this.sequence,
			},
		});
	}

	private handleInvalidSession(resumable: boolean): void {
		this.logFn(`Received Invalid Session (resumable: ${resumable})`);
		this.invalidSessionAttempts++;

		if (this.invalidSessionAttempts > MAX_INVALID_SESSION_ATTEMPTS) {
			const err = new Error(
				`Received ${this.invalidSessionAttempts} consecutive Invalid Sessions; stopping reconnects.`,
			);
			this.errFn(err.message);
			this.shouldReconnect = false;
			this.isReconnecting = false;
			this.metrics.fatalCloses += 1;
			this.fatalError = err;
			this.clearSession();
			this.cleanupSocket();
			this.emit("error", err);
			this.emit("closed", { code: 1000, reason: err.message, fatal: true });
			return;
		}

		if (resumable && this.sessionId && this.sequence !== null) {
			// Preserve the session and retry Resume through the shared backoff path.
			this.scheduleReconnect(false);
			return;
		}

		// Non-resumable Invalid Session requires a fresh Identify.
		this.clearSession();
		this.scheduleReconnect(false);
	}

	private handleClose(code: number, reason: string): void {
		this.logFn(`Connection closed (code: ${code}, reason: ${reason})`);
		this.cleanupSocket();

		if (!this.shouldReconnect) {
			this.logFn("Manual close; not reconnecting.");
			return;
		}

		if (FATAL_CLOSE_CODES.has(code)) {
			this.metrics.fatalCloses += 1;
			const err = new Error(`Fatal Gateway close code ${code}: ${reason}`);
			this.errFn(err.message);
			this.shouldReconnect = false;
			this.isReconnecting = false;
			this.fatalCloseCode = code;
			this.fatalError = err;
			this.emit("error", err);
			this.emit("closed", { code, reason, fatal: true });
			return;
		}

		if (RESET_SESSION_CLOSE_CODES.has(code)) {
			this.clearSession();
		}

		this.scheduleReconnect(false);
	}

	private scheduleReconnect(_immediate = false): void {
		if (
			!this.shouldReconnect ||
			this.fatalCloseCode !== null ||
			this.isReconnecting
		) {
			return;
		}
		this.isReconnecting = true;
		this.metrics.reconnects += 1;
		this.cleanupSocket();

		this.reconnectAttempts++;
		const base = Math.min(
			30_000,
			1000 * 2 ** Math.min(this.reconnectAttempts - 1, 5),
		);
		const delay = Math.max(
			250,
			Math.round(base * (0.75 + Math.random() * 0.5)),
		);

		this.logFn(
			`Reconnecting in ${delay}ms (attempt ${this.reconnectAttempts})`,
		);

		if (this.reconnectTimer) {
			clearTimeout(this.reconnectTimer);
		}
		this.reconnectTimer = setTimeout(() => {
			this.reconnectTimer = null;
			this.isReconnecting = false;
			if (!this.shouldReconnect || this.fatalCloseCode !== null) return;

			if (
				this.resumeGatewayUrl &&
				this.sessionId &&
				this.sequence !== null &&
				this.resumeEndpointAttempts < MAX_RESUME_ENDPOINT_ATTEMPTS
			) {
				this.resumeEndpointAttempts += 1;
				try {
					this.openWebSocket(buildGatewayUrl(this.resumeGatewayUrl));
					return;
				} catch (err) {
					this.errFn("Failed to open resumeGatewayUrl; falling back:", err);
					this.clearSession();
				}
			} else if (this.resumeGatewayUrl) {
				this.errFn(
					"Resume endpoint failed repeatedly; rediscovering gateway URL",
				);
				this.clearSession();
			}
			this.connect().catch((err) => {
				this.errFn("Reconnect failed:", err);
				this.scheduleReconnect(false);
			});
		}, delay);
	}

	setPresence(presence: GatewayPresence): void {
		this.pendingPresence = presence;
		if (this.ws?.readyState === WebSocket.OPEN) {
			const sent = this.sendPayload({
				op: GatewayOpcode.PresenceUpdate,
				d: {
					since: presence.since ?? null,
					activities: presence.activities ?? [],
					status: presence.status ?? "online",
					afk: presence.afk ?? false,
				},
			});
			if (!sent) {
				this.errFn(
					"Failed to send presence update (budget exhausted or socket error)",
				);
			}
		}
	}

	send(payload: GatewayPayload): boolean {
		return this.sendPayload(payload);
	}

	private sendPayload(payload: GatewayPayload): boolean {
		if (!this.ws || this.ws.readyState !== WebSocket.OPEN) return false;

		try {
			const encoded = JSON.stringify(payload);
			if (typeof encoded !== "string") {
				this.errFn(
					`Gateway payload could not be serialized; dropping op ${payload.op}`,
				);
				return false;
			}
			if (Buffer.byteLength(encoded, "utf8") > MAX_PAYLOAD_BYTES) {
				this.errFn(
					`Gateway payload exceeds ${MAX_PAYLOAD_BYTES} bytes; dropping op ${payload.op}`,
				);
				return false;
			}

			// Only heartbeats bypass the outbound event budget.
			if (!CONTROL_OPCODES.has(payload.op)) {
				const now = Date.now();
				const cutoff = now - OUTBOUND_WINDOW_MS;
				while (
					this.outboundTimestamps.length > 0 &&
					this.outboundTimestamps[0] <= cutoff
				) {
					this.outboundTimestamps.shift();
				}
				if (this.outboundTimestamps.length >= OUTBOUND_LIMIT) {
					this.metrics.outboundDrops += 1;
					this.errFn(
						`Outbound gateway rate limit reached (${OUTBOUND_LIMIT}/min); rejecting op ${payload.op}`,
					);
					return false;
				}
				this.outboundTimestamps.push(now);
			}

			this.ws.send(encoded);
			return true;
		} catch (err) {
			this.errFn("Failed to send payload:", err);
			return false;
		}
	}

	private cleanupSocket(): void {
		this.stopHeartbeat();
		this.helloReceived = false;
		this.outboundTimestamps = [];
		if (this.helloTimer) {
			clearTimeout(this.helloTimer);
			this.helloTimer = null;
		}
		if (this.ws) {
			const old = this.ws;
			this.ws = null;
			if (
				old.readyState === WebSocket.OPEN ||
				old.readyState === WebSocket.CONNECTING
			) {
				try {
					// Use non-1000/1001 code so Discord preserves the session for Resume
					old.close(4000, "Reconnect");
				} catch {
					/* the socket closed on its own */
				}
			}
		}
	}

	close(code = 1000): void {
		this.logFn("Closing connection");
		this.shouldReconnect = false;
		this.isReconnecting = false;
		this.wsPing = -1;
		this.reconnectAttempts = 0;
		this.invalidSessionAttempts = 0;
		this.outboundTimestamps = [];
		this.clearSession();
		if (this.reconnectTimer) {
			clearTimeout(this.reconnectTimer);
			this.reconnectTimer = null;
		}
		this.stopHeartbeat();
		if (this.helloTimer) {
			clearTimeout(this.helloTimer);
			this.helloTimer = null;
		}
		if (this.ws) {
			const socket = this.ws;
			this.ws = null;
			if (
				socket.readyState === WebSocket.OPEN ||
				socket.readyState === WebSocket.CONNECTING
			) {
				try {
					socket.close(code, "Client shutdown");
				} catch {
					/* the socket closed on its own */
				}
			}
		}
	}
}

export { WebSocketShard as DiscordGateway };
