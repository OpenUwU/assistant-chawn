/**
 * Credits: The OpenUwU Project
 * Author:  @bre4d777 and collaborators
 * Project: Assistant Chawn
 * github.com/openUwU/assistant-chawn
 */

import { TypedEventEmitter } from "../core/EventEmitter.js";
import type {
	APIGatewayBot,
	GatewayDispatchEvents,
	GatewayPresence,
} from "../types/gateway.js";
import { WebSocketShard } from "./WebSocketShard.js";

export interface ShardManagerOptions {
	token: string;
	intents: number;
	shardCount?: number | "auto";
	presence?: GatewayPresence;
	getGatewayBot: () => Promise<APIGatewayBot>;
	onDispatch?: (event: string, data: unknown) => void;
}

const IDENTIFY_BUCKET_COOLDOWN_MS = 5_200;

/**
 * Coordinates one or more WebSocketShards with Discord's `max_concurrency`
 * Identify bucket pacing.
 */
export class ShardManager extends TypedEventEmitter<GatewayDispatchEvents> {
	readonly shards = new Map<number, WebSocketShard>();
	private readonly options: ShardManagerOptions;

	constructor(options: ShardManagerOptions) {
		super();
		this.options = options;
	}

	async connect(): Promise<void> {
		const info = await this.options.getGatewayBot();
		const totalShards =
			this.options.shardCount === "auto" ||
			this.options.shardCount === undefined
				? Math.max(1, info.shards)
				: Math.max(1, this.options.shardCount);
		const maxConcurrency = Math.max(
			1,
			info.session_start_limit?.max_concurrency ?? 1,
		);

		for (
			let bucketStart = 0;
			bucketStart < totalShards;
			bucketStart += maxConcurrency
		) {
			const batch: Promise<void>[] = [];
			for (
				let id = bucketStart;
				id < Math.min(totalShards, bucketStart + maxConcurrency);
				id++
			) {
				const shard = new WebSocketShard({
					token: this.options.token,
					intents: this.options.intents,
					shard: totalShards > 1 ? [id, totalShards] : undefined,
					presence: this.options.presence,
					getGatewayUrl: async () => info.url,
					onDispatch: (evt, payload) => {
						this.options.onDispatch?.(evt, payload);
						this.emit(evt, payload);
					},
				});
				shard.on("error", (err) => this.emit("error", err));
				this.shards.set(id, shard);
				batch.push(shard.connect());
			}
			await Promise.all(batch);
			if (bucketStart + maxConcurrency < totalShards) {
				await new Promise((r) => setTimeout(r, IDENTIFY_BUCKET_COOLDOWN_MS));
			}
		}
	}

	setPresence(presence: GatewayPresence): void {
		for (const shard of this.shards.values()) {
			shard.setPresence(presence);
		}
	}

	get wsPing(): number {
		let sum = 0;
		let count = 0;
		for (const shard of this.shards.values()) {
			if (shard.wsPing >= 0) {
				sum += shard.wsPing;
				count++;
			}
		}
		return count > 0 ? Math.round(sum / count) : -1;
	}

	close(code = 1000): void {
		for (const shard of this.shards.values()) {
			shard.close(code);
		}
	}
}
