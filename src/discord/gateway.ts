/**
 * Credits: The OpenUwU Project
 * Author:  @bre4d777 and collaborators
 * Project: Assistant Chawn
 * github.com/openUwU/assistant-chawn
 */

import { DiscordREST } from "./rest.js";

enum GatewayOpcode {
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
	HeartbeatACK = 11,
}

/**
 * Gateway close codes that should NOT trigger auto-reconnect
 */
const FATAL_CLOSE_CODES = [
	4004, // Authentication failed
	4010, // Invalid shard
	4011, // Sharding required
	4012, // Invalid API version
	4013, // Invalid intents
	4014, // Disallowed intents
];

export enum GatewayIntent {
	Guilds = 1 << 0,
	GuildMembers = 1 << 1,
	GuildModeration = 1 << 2,
	GuildEmojisAndStickers = 1 << 3,
	GuildIntegrations = 1 << 4,
	GuildWebhooks = 1 << 5,
	GuildInvites = 1 << 6,
	GuildVoiceStates = 1 << 7,
	GuildPresences = 1 << 8,
	GuildMessages = 1 << 9,
	GuildMessageReactions = 1 << 10,
	GuildMessageTyping = 1 << 11,
	DirectMessages = 1 << 12,
	DirectMessageReactions = 1 << 13,
	DirectMessageTyping = 1 << 14,
	MessageContent = 1 << 15,
	GuildScheduledEvents = 1 << 16,
	AutoModerationConfiguration = 1 << 20,
	AutoModerationExecution = 1 << 21,
}

interface GatewayPayload {
	op: GatewayOpcode;
	d: unknown;
	s: number | null;
	t: string | null;
}

interface HelloData {
	heartbeat_interval: number;
}

interface ReadyData {
	v: number;
	user: {
		id: string;
		username: string;
		discriminator: string;
		avatar: string | null;
	};
	guilds: unknown[];
	session_id: string;
	resume_gateway_url?: string;
	shard?: [number, number];
	application: {
		id: string;
		flags: number;
	};
}

type EventHandler = (data: unknown) => void;

export class DiscordGateway {
	private token: string;
	private intents: number;
	private ws: WebSocket | null = null;
	private rest: DiscordREST;

	private heartbeatInterval: number | null = null;
	private firstHeartbeatTimer: NodeJS.Timeout | null = null;
	private heartbeatTimer: NodeJS.Timeout | null = null;
	private lastHeartbeatAck = true;
	private lastHeartbeatSentAt = 0;
	private wsPing = -1;
	private sessionId: string | null = null;
	private sequence: number | null = null;
	private resumeGatewayUrl: string | null = null;

	private eventHandlers = new Map<string, EventHandler[]>();
	private reconnectTimer: NodeJS.Timeout | null = null;
	private invalidSessionTimer: NodeJS.Timeout | null = null;
	private reconnectAttempts = 0;
	private reconnectDelay = 1000;
	private shouldReconnect = true;

	constructor(token: string, intents: number, rest?: DiscordREST) {
		this.token = token;
		this.intents = intents;
		this.rest = rest ?? new DiscordREST(token);
	}

	async connect(): Promise<void> {
		try {
			const gatewayData = await this.rest.getGateway();
			if (!this.shouldReconnect) return;
			const baseUrl = gatewayData.url.replace(/\/+$/, "");
			const gatewayUrl = baseUrl.includes("?")
				? baseUrl
				: `${baseUrl}/?v=10&encoding=json`;

			this.openWebSocket(gatewayUrl);
		} catch (error) {
			console.error("[Gateway] Failed to connect:", error);
			throw error;
		}
	}

	private openWebSocket(url: string): void {
		this.cleanupWebSocket(4000, "Reopening");
		console.log(`[Gateway] Connecting to ${url}`);

		const ws = new WebSocket(url);
		this.ws = ws;

		const onOpen = () => {
			if (this.ws !== ws) return;
			console.log("[Gateway] WebSocket connection established");
		};
		const onMessage = (rawData: unknown) => {
			if (this.ws !== ws) return;
			let data: string;
			if (typeof rawData === "string") {
				data = rawData;
			} else if (rawData instanceof ArrayBuffer) {
				data = Buffer.from(rawData).toString("utf8");
			} else if (Buffer.isBuffer(rawData)) {
				data = rawData.toString("utf8");
			} else {
				data = String(rawData ?? "");
			}
			this.handleMessage(data);
		};
		const onError = (error: unknown) => {
			if (this.ws !== ws) return;
			console.error("[Gateway] WebSocket error:", error);
		};
		const onClose = (code: number, reason: string) => {
			if (this.ws !== ws) return;
			this.handleClose(code, reason);
		};

		const rawWs = this.ws as unknown as {
			on?: (event: string, listener: (...args: any[]) => void) => void;
		};
		if (typeof rawWs.on === "function") {
			rawWs.on("open", onOpen);
			rawWs.on("message", onMessage);
			rawWs.on("error", onError);
			rawWs.on("close", (code?: unknown, reason?: unknown) => {
				onClose(
					typeof code === "number" ? code : 1000,
					typeof reason === "string" ? reason : String(reason ?? ""),
				);
			});
		} else {
			this.ws.onopen = onOpen;
			this.ws.onmessage = (event) => onMessage(event.data);
			this.ws.onerror = onError;
			this.ws.onclose = (event) => onClose(event.code, event.reason);
		}
	}

	private handleMessage(data: string): void {
		try {
			const payload: GatewayPayload = JSON.parse(data);

			if (payload.s !== null && payload.s !== undefined) {
				this.sequence = payload.s;
			}

			switch (payload.op) {
				case GatewayOpcode.Hello:
					this.handleHello(payload.d as HelloData);
					break;

				case GatewayOpcode.HeartbeatACK:
					this.lastHeartbeatAck = true;
					if (this.lastHeartbeatSentAt > 0) {
						this.wsPing = Date.now() - this.lastHeartbeatSentAt;
					}
					break;

				case GatewayOpcode.Heartbeat:
					this.sendHeartbeat(false);
					break;

				case GatewayOpcode.Reconnect:
					console.log("[Gateway] Server requested reconnect");
					this.reconnect();
					break;

				case GatewayOpcode.InvalidSession:
					this.handleInvalidSession(payload.d as boolean);
					break;

				case GatewayOpcode.Dispatch:
					this.handleDispatch(payload.t as string, payload.d);
					break;

				default:
					console.warn(`[Gateway] Unknown opcode: ${payload.op}`);
			}
		} catch (error) {
			console.error("[Gateway] Failed to parse message:", error);
		}
	}

	private handleHello(data: HelloData): void {
		console.log(
			`[Gateway] Received Hello, heartbeat interval: ${data.heartbeat_interval}ms`,
		);

		this.heartbeatInterval = data.heartbeat_interval;
		this.startHeartbeat();

		if (this.sessionId && this.sequence !== null) {
			this.resume();
		} else {
			this.identify();
		}
	}

	private clearHeartbeatTimers(): void {
		if (this.firstHeartbeatTimer) {
			clearTimeout(this.firstHeartbeatTimer);
			this.firstHeartbeatTimer = null;
		}
		if (this.heartbeatTimer) {
			clearInterval(this.heartbeatTimer);
			this.heartbeatTimer = null;
		}
	}

	private startHeartbeat(): void {
		this.clearHeartbeatTimers();
		this.lastHeartbeatAck = true;
		this.lastHeartbeatSentAt = 0;

		if (!this.heartbeatInterval || this.heartbeatInterval <= 0) {
			return;
		}

		const jitteredDelay = this.heartbeatInterval * Math.random();
		console.log(
			`[Gateway] First heartbeat in ${Math.round(jitteredDelay)}ms (jittered)`,
		);

		this.firstHeartbeatTimer = setTimeout(() => {
			this.firstHeartbeatTimer = null;
			this.sendHeartbeat();
			if (!this.ws || this.ws.readyState !== WebSocket.OPEN) {
				return;
			}

			this.heartbeatTimer = setInterval(() => {
				this.sendHeartbeat();
			}, this.heartbeatInterval as number);
		}, jitteredDelay);
	}

	private sendHeartbeat(checkAck = true): void {
		if (!this.ws || this.ws.readyState !== WebSocket.OPEN) {
			return;
		}
		if (checkAck && !this.lastHeartbeatAck) {
			console.warn("[Gateway] Heartbeat ACK not received, reconnecting");
			this.reconnect();
			return;
		}

		this.lastHeartbeatAck = false;
		this.lastHeartbeatSentAt = Date.now();

		const payload = {
			op: GatewayOpcode.Heartbeat,
			d: this.sequence,
		};

		this.send(payload);
	}

	private identify(): void {
		console.log("[Gateway] Sending Identify");

		const payload = {
			op: GatewayOpcode.Identify,
			d: {
				token: this.token,
				intents: this.intents,
				properties: {
					os: process.platform,
					browser: "assistant-chawn",
					device: "assistant-chawn",
				},
			},
		};

		this.send(payload);
	}

	private resume(): void {
		console.log(
			`[Gateway] Attempting to resume session ${this.sessionId} from sequence ${this.sequence}`,
		);

		const payload = {
			op: GatewayOpcode.Resume,
			d: {
				token: this.token,
				session_id: this.sessionId,
				seq: this.sequence,
			},
		};

		this.send(payload);
	}

	private handleInvalidSession(resumable: boolean): void {
		console.log(`[Gateway] Invalid session (resumable: ${resumable})`);

		if (!resumable) {
			this.sessionId = null;
			this.sequence = null;
			this.resumeGatewayUrl = null;

			if (this.invalidSessionTimer) {
				clearTimeout(this.invalidSessionTimer);
			}
			this.invalidSessionTimer = setTimeout(
				() => {
					this.invalidSessionTimer = null;
					if (this.ws && this.ws.readyState === WebSocket.OPEN) {
						this.identify();
					}
				},
				1000 + Math.random() * 4000,
			);
		} else {
			this.reconnect();
		}
	}

	private handleDispatch(event: string, data: unknown): void {
		if (event === "READY") {
			const readyData = data as ReadyData;
			this.sessionId = readyData.session_id;
			this.resumeGatewayUrl = readyData.resume_gateway_url || null;
			console.log(
				`[Gateway] Ready! Session ID: ${this.sessionId}, User: ${readyData.user.username}#${readyData.user.discriminator}`,
			);
			this.reconnectAttempts = 0;
		} else if (event === "RESUMED") {
			console.log("[Gateway] Session resumed successfully");
			this.reconnectAttempts = 0;
		}

		this.emit(event, data);
	}

	private handleClose(code: number, reason: string): void {
		console.log(
			`[Gateway] Connection closed (code: ${code}, reason: ${reason})`,
		);

		this.clearHeartbeatTimers();
		if (this.invalidSessionTimer) {
			clearTimeout(this.invalidSessionTimer);
			this.invalidSessionTimer = null;
		}
		this.lastHeartbeatAck = true;
		this.lastHeartbeatSentAt = 0;

		this.ws = null;

		if (FATAL_CLOSE_CODES.includes(code)) {
			console.error(
				`[Gateway] Fatal close code ${code}, will not reconnect: ${reason}`,
			);
			this.shouldReconnect = false;
			return;
		}

		if (this.shouldReconnect) {
			this.reconnect();
		}
	}

	private cleanupWebSocket(code: number, reason: string): void {
		if (!this.ws) {
			return;
		}
		const rawWs = this.ws as unknown as {
			removeAllListeners?: () => void;
		};
		if (typeof rawWs.removeAllListeners === "function") {
			rawWs.removeAllListeners();
		}
		this.ws.onclose = null;
		this.ws.onerror = null;
		this.ws.onmessage = null;
		this.ws.onopen = null;
		if (
			this.ws.readyState === WebSocket.OPEN ||
			this.ws.readyState === WebSocket.CONNECTING
		) {
			try {
				this.ws.close(code, reason);
			} catch {
				// Ignore close errors on already-closing sockets
			}
		}
		this.ws = null;
	}

	private reconnect(): void {
		if (!this.shouldReconnect || this.reconnectTimer) {
			return;
		}

		this.clearHeartbeatTimers();
		if (this.invalidSessionTimer) {
			clearTimeout(this.invalidSessionTimer);
			this.invalidSessionTimer = null;
		}
		this.lastHeartbeatAck = true;
		this.lastHeartbeatSentAt = 0;
		// Non-1000/1001 close code preserves the session for RESUME
		this.cleanupWebSocket(4000, "Reconnecting");

		this.reconnectAttempts++;
		if (this.reconnectAttempts >= 3) {
			this.resumeGatewayUrl = null;
		}
		const delay = Math.min(
			this.reconnectDelay * 2 ** Math.min(this.reconnectAttempts - 1, 6),
			60_000,
		);

		console.log(
			`[Gateway] Reconnecting in ${delay}ms (attempt ${this.reconnectAttempts})`,
		);

		this.reconnectTimer = setTimeout(() => {
			this.reconnectTimer = null;
			if (!this.shouldReconnect) return;

			if (this.resumeGatewayUrl && this.sessionId) {
				const baseUrl = this.resumeGatewayUrl.replace(/\/+$/, "");
				const resumeUrl = baseUrl.includes("?")
					? baseUrl
					: `${baseUrl}/?v=10&encoding=json`;
				this.connectToUrl(resumeUrl).catch((error) => {
					console.error("[Gateway] Failed to reconnect:", error);
					this.reconnect();
				});
			} else {
				this.connect().catch((error) => {
					console.error("[Gateway] Failed to reconnect:", error);
					this.reconnect();
				});
			}
		}, delay);
	}

	private async connectToUrl(url: string): Promise<void> {
		this.openWebSocket(url);
	}

	private send(payload: unknown): void {
		if (!this.ws || this.ws.readyState !== WebSocket.OPEN) {
			console.error("[Gateway] Cannot send, WebSocket not open");
			return;
		}

		try {
			this.ws.send(JSON.stringify(payload));
		} catch (error) {
			console.error("[Gateway] Failed to send payload:", error);
		}
	}

	on(event: string, handler: EventHandler): void {
		const handlers = this.eventHandlers.get(event);
		if (handlers) {
			handlers.push(handler);
		} else {
			this.eventHandlers.set(event, [handler]);
		}
	}

	private emit(event: string, data: unknown): void {
		const handlers = this.eventHandlers.get(event);
		if (!handlers) {
			return;
		}

		for (const handler of handlers) {
			try {
				handler(data);
			} catch (error) {
				console.error(`[Gateway] Error in ${event} handler:`, error);
			}
		}
	}

	/**
	 * Get WebSocket heartbeat latency in milliseconds (-1 if not yet measured)
	 */
	getPing(): number {
		return this.wsPing;
	}

	setPresence(presence: {
		status?: "online" | "dnd" | "idle" | "invisible" | "offline";
		activities?: { name: string; type: number; url?: string }[];
		afk?: boolean;
	}): void {
		this.send({
			op: GatewayOpcode.PresenceUpdate,
			d: {
				since: null,
				activities: presence.activities ?? [],
				status: presence.status ?? "online",
				afk: presence.afk ?? false,
			},
		});
	}

	close(): void {
		console.log("[Gateway] Closing connection");
		this.shouldReconnect = false;

		if (this.reconnectTimer) {
			clearTimeout(this.reconnectTimer);
			this.reconnectTimer = null;
		}
		if (this.invalidSessionTimer) {
			clearTimeout(this.invalidSessionTimer);
			this.invalidSessionTimer = null;
		}

		this.clearHeartbeatTimers();

		this.cleanupWebSocket(1000, "Client closing");
	}
}
