/**
 * Credits: The OpenUwU Project
 * Author:  @bre4d777 and collaborators
 * Project: Assistant Chawn
 * github.com/openUwU/assistant-chawn
 */

export type EventListener<T = unknown> = (payload: T) => void;

/**
 * Lightweight, zero-dependency typed EventEmitter with snapshot iteration
 * so listeners removed during emit do not skip subsequent listeners.
 */
export class TypedEventEmitter<
	Events extends Record<string, unknown> = Record<string, unknown>,
> {
	private readonly listeners = new Map<
		keyof Events | string,
		Set<EventListener<any>>
	>();

	on<K extends keyof Events>(
		event: K,
		listener: EventListener<Events[K]>,
	): this;
	on(event: string, listener: EventListener<any>): this;
	on(event: keyof Events | string, listener: EventListener<any>): this {
		let set = this.listeners.get(event);
		if (!set) {
			set = new Set();
			this.listeners.set(event, set);
		}
		set.add(listener);
		return this;
	}

	once<K extends keyof Events>(
		event: K,
		listener: EventListener<Events[K]>,
	): this;
	once(event: string, listener: EventListener<any>): this;
	once(event: keyof Events | string, listener: EventListener<any>): this {
		const wrapper: EventListener<any> = (payload) => {
			this.off(event as string, wrapper);
			listener(payload);
		};
		return this.on(event as string, wrapper);
	}

	off<K extends keyof Events>(
		event: K,
		listener: EventListener<Events[K]>,
	): this;
	off(event: string, listener: EventListener<any>): this;
	off(event: keyof Events | string, listener: EventListener<any>): this {
		const set = this.listeners.get(event);
		if (set) {
			set.delete(listener);
			if (set.size === 0) {
				this.listeners.delete(event);
			}
		}
		return this;
	}

	removeAllListeners(event?: keyof Events | string): this {
		if (event !== undefined) {
			this.listeners.delete(event);
		} else {
			this.listeners.clear();
		}
		return this;
	}

	listenerCount(event: keyof Events | string): number {
		return this.listeners.get(event)?.size ?? 0;
	}

	protected emit<K extends keyof Events>(event: K, payload: Events[K]): boolean;
	protected emit(event: string, payload?: unknown): boolean;
	protected emit(event: keyof Events | string, payload?: unknown): boolean {
		const set = this.listeners.get(event);
		if (!set || set.size === 0) {
			return false;
		}
		for (const listener of [...set]) {
			try {
				listener(payload);
			} catch (err) {
				if (event === "error" || !this.listeners.get("error")?.size) {
					console.error(
						`[EventEmitter] Unhandled listener error for "${String(event)}":`,
						err,
					);
				} else {
					this.emit("error", err);
				}
			}
		}
		return true;
	}
}
