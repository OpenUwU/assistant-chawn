/**
 * Credits: The OpenUwU Project
 * Author:  @bre4d777 and collaborators
 * Project: Assistant Chawn
 * github.com/openUwU/assistant-chawn
 */

import { randomBytes } from "node:crypto";
import { JsonDb } from "../lib/db.js";

export const MIN_REMINDER_MS = 3 * 60_000;
export const MAX_REMINDER_MS = 365 * 24 * 60 * 60_000;
export const MAX_REMINDERS_PER_USER = 25;
export const MAX_REMINDER_TEXT_LENGTH = 1000;

export interface ReminderRecord {
	id: string;
	userId: string;
	text: string;
	createdAt: number;
	dueAt: number;
}

export const remindersDb = new JsonDb<ReminderRecord[]>("reminders");

const UNIT_MS: Record<string, number> = {
	s: 1000,
	sec: 1000,
	secs: 1000,
	second: 1000,
	seconds: 1000,
	m: 60_000,
	min: 60_000,
	mins: 60_000,
	minute: 60_000,
	minutes: 60_000,
	h: 3_600_000,
	hr: 3_600_000,
	hrs: 3_600_000,
	hour: 3_600_000,
	hours: 3_600_000,
	d: 86_400_000,
	day: 86_400_000,
	days: 86_400_000,
	w: 604_800_000,
	wk: 604_800_000,
	wks: 604_800_000,
	week: 604_800_000,
	weeks: 604_800_000,
};

const DURATION_PART_RE = /(\d+(?:\.\d+)?)\s*([a-zA-Z]+)/g;

export function parseDurationMs(raw: string): number | null {
	const trimmed = raw.trim();
	if (!trimmed || trimmed.length > 64) return null;

	let totalMs = 0;
	let matched = false;
	let consumed = 0;
	DURATION_PART_RE.lastIndex = 0;

	for (const match of trimmed.matchAll(DURATION_PART_RE)) {
		const index = match.index ?? 0;
		const gap = trimmed.slice(consumed, index);
		if (gap.trim().length > 0) return null;

		const num = Number(match[1]);
		const unitMs = UNIT_MS[match[2].toLowerCase()];
		if (!Number.isFinite(num) || num <= 0 || !unitMs) return null;

		totalMs += num * unitMs;
		if (!Number.isFinite(totalMs)) return null;

		consumed = index + match[0].length;
		matched = true;
	}

	if (!matched || trimmed.slice(consumed).trim().length > 0) return null;
	return Math.round(totalMs);
}

export function listReminders(userId: string): ReminderRecord[] {
	const list = remindersDb.get(userId);
	if (!list) return [];
	return [...list].sort((a, b) => a.dueAt - b.dueAt);
}

export function countReminders(userId: string): number {
	return remindersDb.get(userId)?.length ?? 0;
}

export type AddReminderResult =
	| { ok: true; reminder: ReminderRecord }
	| {
			ok: false;
			reason:
				| "invalid_duration"
				| "too_short"
				| "too_long"
				| "invalid_text"
				| "limit";
	  };

export function addReminder(
	userId: string,
	rawText: string,
	rawDuration: string,
): AddReminderResult {
	const delayMs = parseDurationMs(rawDuration);
	if (delayMs === null) return { ok: false, reason: "invalid_duration" };
	if (delayMs < MIN_REMINDER_MS) return { ok: false, reason: "too_short" };
	if (delayMs > MAX_REMINDER_MS) return { ok: false, reason: "too_long" };

	const text = rawText.trim();
	if (!text || text.length > MAX_REMINDER_TEXT_LENGTH) {
		return { ok: false, reason: "invalid_text" };
	}

	const existing = remindersDb.get(userId);
	if (existing && existing.length >= MAX_REMINDERS_PER_USER) {
		return { ok: false, reason: "limit" };
	}

	const now = Date.now();
	const reminder: ReminderRecord = {
		id: randomBytes(3).toString("hex"),
		userId,
		text,
		createdAt: now,
		dueAt: now + delayMs,
	};

	if (existing) {
		existing.push(reminder);
		remindersDb.markDirty();
	} else {
		remindersDb.set(userId, [reminder]);
	}

	return { ok: true, reminder };
}

export function deleteReminder(userId: string, id: string): boolean {
	const list = remindersDb.get(userId);
	if (!list) return false;
	const target = id.trim().toLowerCase();
	const idx = list.findIndex((r) => r.id.toLowerCase() === target);
	if (idx === -1) return false;

	list.splice(idx, 1);
	if (list.length === 0) {
		remindersDb.delete(userId);
	} else {
		remindersDb.markDirty();
	}
	return true;
}

export function clearReminders(userId: string): number {
	const count = countReminders(userId);
	if (count === 0) return 0;
	remindersDb.delete(userId);
	return count;
}

export function getDueReminders(now = Date.now()): ReminderRecord[] {
	const due: ReminderRecord[] = [];
	for (const list of remindersDb.values()) {
		for (const item of list) {
			if (item.dueAt <= now) {
				due.push(item);
			}
		}
	}
	return due;
}
