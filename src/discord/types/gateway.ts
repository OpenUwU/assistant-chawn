/**
 * Credits: The OpenUwU Project
 * Author:  @bre4d777 and collaborators
 * Project: Assistant Chawn
 * github.com/openUwU/assistant-chawn
 */

import type { APIUser } from "./entities.js";
import type { APIInteraction } from "./interactions.js";
import type { APIMessage } from "./messages.js";

export interface APIGateway {
	url: string;
}

export interface APIGatewayBot extends APIGateway {
	shards: number;
	session_start_limit: {
		total: number;
		remaining: number;
		reset_after: number;
		max_concurrency: number;
	};
}

export interface APIReadyDispatch {
	v: number;
	user: APIUser;
	session_id: string;
	resume_gateway_url?: string;
	shard?: [number, number];
	application: {
		id: string;
		flags: number;
	};
}

export interface GatewayPresenceActivity {
	name: string;
	type: number;
	url?: string;
}

export interface GatewayPresence {
	activities?: GatewayPresenceActivity[];
	status?: "online" | "dnd" | "idle" | "invisible" | "offline";
	afk?: boolean;
	since?: number | null;
}

export type GatewayDispatchEvents = {
	READY: APIReadyDispatch;
	RESUMED: Record<string, never>;
	INTERACTION_CREATE: APIInteraction;
	MESSAGE_CREATE: APIMessage;
	[event: string]: any;
};
