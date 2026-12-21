/**
 * Credits: The OpenUwU Project
 * Author:  @bre4d777 and collaborators
 * Project: Assistant Chawn
 * github.com/openUwU/assistant-chawn
 */

import {
	existsSync,
	mkdirSync,
	readFileSync,
	renameSync,
	writeFileSync,
} from "node:fs";
import { dirname, join } from "node:path";

const activeDbs: JsonDb<unknown>[] = [];

export function flushAllDbs(): void {
	for (const db of [...activeDbs]) {
		db.destroy();
	}
	activeDbs.length = 0;
}

export function flushDbs(): void {
	for (const db of [...activeDbs]) {
		db.flush();
	}
}

/**
 * File-based atomic JSON database.
 * Loads once into a plain JS object in RAM and flushes dirty tables atomically.
 */
export class JsonDb<T> {
	private data: Record<string, T> = Object.create(null) as Record<string, T>;
	private dirty = false;
	private flushInterval: NodeJS.Timeout | null = null;
	private readonly filePath: string;
	private readonly tmpPath: string;

	constructor(
		tableName: string,
		dataDir = "data/db",
		flushIntervalMs = 60_000,
	) {
		this.filePath = join(dataDir, `${tableName}.json`);
		this.tmpPath = `${this.filePath}.tmp`;
		this.load();

		if (flushIntervalMs > 0) {
			this.flushInterval = setInterval(() => this.flush(), flushIntervalMs);
			this.flushInterval.unref?.();
		}

		activeDbs.push(this as unknown as JsonDb<unknown>);
	}

	private load(): void {
		if (!existsSync(this.filePath)) {
			this.data = Object.create(null) as Record<string, T>;
			return;
		}
		try {
			const raw = readFileSync(this.filePath, "utf8");
			const parsed = JSON.parse(raw) as unknown;
			if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
				this.data = Object.assign(
					Object.create(null) as Record<string, T>,
					parsed,
				);
			}
		} catch (err) {
			console.error(`Failed to load ${this.filePath}:`, err);
			try {
				writeFileSync(
					`${this.filePath}.corrupt.${Date.now()}`,
					readFileSync(this.filePath),
				);
			} catch {
				// Best-effort backup
			}
		}
	}

	get(key: string): T | undefined {
		return Object.hasOwn(this.data, key) ? this.data[key] : undefined;
	}

	values(): T[] {
		return Object.values(this.data);
	}

	set(key: string, value: T): void {
		this.data[key] = value;
		this.dirty = true;
	}

	delete(key: string): boolean {
		if (!Object.hasOwn(this.data, key)) return false;
		delete this.data[key];
		this.dirty = true;
		return true;
	}

	markDirty(): void {
		this.dirty = true;
	}

	flush(): void {
		if (!this.dirty) return;
		try {
			const dir = dirname(this.filePath);
			if (!existsSync(dir)) {
				mkdirSync(dir, { recursive: true });
			}
			writeFileSync(this.tmpPath, JSON.stringify(this.data), "utf8");
			renameSync(this.tmpPath, this.filePath);
			this.dirty = false;
		} catch (err) {
			console.error(`Failed to flush ${this.filePath}:`, err);
		}
	}

	destroy(): void {
		this.flush();
		if (this.flushInterval) {
			clearInterval(this.flushInterval);
			this.flushInterval = null;
		}
		const idx = activeDbs.indexOf(this as unknown as JsonDb<unknown>);
		if (idx !== -1) {
			activeDbs.splice(idx, 1);
		}
	}
}
