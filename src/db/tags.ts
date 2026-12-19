/**
 * Credits: The OpenUwU Project
 * Author:  @bre4d777 and collaborators
 * Project: Assistant Chawn
 * github.com/openUwU/assistant-chawn
 */

import { JsonDb } from "../lib/db.js";

export const MAX_TAGS_PER_USER = 25;
export const MAX_TAG_NAME_LENGTH = 32;
export const MAX_TAG_CONTENT_LENGTH = 2000;

export interface TagRecord {
	name: string;
	content: string;
	uses: number;
	createdAt: number;
	updatedAt: number;
}

export const tagsDb = new JsonDb<Record<string, TagRecord>>("tags");

export function normalizeTagName(raw: string): string | null {
	const cleaned = raw.trim().replace(/\s+/g, " ");
	if (
		!cleaned ||
		cleaned.length > MAX_TAG_NAME_LENGTH ||
		/[\r\n\0]/.test(cleaned)
	) {
		return null;
	}
	return cleaned.toLowerCase();
}

export function normalizeTagContent(raw: string): string | null {
	const trimmed = raw.trim();
	if (!trimmed || trimmed.length > MAX_TAG_CONTENT_LENGTH) {
		return null;
	}
	return trimmed;
}

export function getTag(userId: string, rawName: string): TagRecord | null {
	const key = normalizeTagName(rawName);
	if (!key) return null;
	const userTags = tagsDb.get(userId);
	if (!userTags || !Object.hasOwn(userTags, key)) return null;
	return userTags[key];
}

export function listTags(userId: string): TagRecord[] {
	const userTags = tagsDb.get(userId);
	if (!userTags) return [];
	return Object.values(userTags).sort((a, b) => a.name.localeCompare(b.name));
}

export function countTags(userId: string): number {
	const userTags = tagsDb.get(userId);
	return userTags ? Object.keys(userTags).length : 0;
}

export type TagWriteResult =
	| { ok: true; tag: TagRecord; created: boolean }
	| {
			ok: false;
			reason:
				"invalid_name" | "invalid_content" | "exists" | "not_found" | "limit";
	  };

export function setTag(
	userId: string,
	rawName: string,
	rawContent: string,
): TagWriteResult {
	const key = normalizeTagName(rawName);
	if (!key) return { ok: false, reason: "invalid_name" };

	const content = normalizeTagContent(rawContent);
	if (!content) return { ok: false, reason: "invalid_content" };

	let userTags = tagsDb.get(userId);
	const now = Date.now();

	if (userTags && Object.hasOwn(userTags, key)) {
		const existing = userTags[key];
		existing.content = content;
		existing.updatedAt = now;
		tagsDb.markDirty();
		return { ok: true, tag: existing, created: false };
	}

	if (userTags && Object.keys(userTags).length >= MAX_TAGS_PER_USER) {
		return { ok: false, reason: "limit" };
	}

	if (!userTags) {
		userTags = Object.create(null) as Record<string, TagRecord>;
		tagsDb.set(userId, userTags);
	}

	const tag: TagRecord = {
		name: key,
		content,
		uses: 0,
		createdAt: now,
		updatedAt: now,
	};
	userTags[key] = tag;
	tagsDb.markDirty();
	return { ok: true, tag, created: true };
}

export function createTag(
	userId: string,
	rawName: string,
	rawContent: string,
): TagWriteResult {
	const key = normalizeTagName(rawName);
	if (!key) return { ok: false, reason: "invalid_name" };

	const userTags = tagsDb.get(userId);
	if (userTags && Object.hasOwn(userTags, key)) {
		return { ok: false, reason: "exists" };
	}

	return setTag(userId, key, rawContent);
}

export function editTag(
	userId: string,
	rawName: string,
	rawContent: string,
): TagWriteResult {
	const key = normalizeTagName(rawName);
	if (!key) return { ok: false, reason: "invalid_name" };

	const content = normalizeTagContent(rawContent);
	if (!content) return { ok: false, reason: "invalid_content" };

	const userTags = tagsDb.get(userId);
	if (!userTags || !Object.hasOwn(userTags, key)) {
		return { ok: false, reason: "not_found" };
	}

	const existing = userTags[key];
	existing.content = content;
	existing.updatedAt = Date.now();
	tagsDb.markDirty();
	return { ok: true, tag: existing, created: false };
}

export function renameTag(
	userId: string,
	rawOldName: string,
	rawNewName: string,
): TagWriteResult {
	const oldKey = normalizeTagName(rawOldName);
	const newKey = normalizeTagName(rawNewName);
	if (!oldKey || !newKey) return { ok: false, reason: "invalid_name" };

	const userTags = tagsDb.get(userId);
	if (!userTags || !Object.hasOwn(userTags, oldKey)) {
		return { ok: false, reason: "not_found" };
	}
	if (oldKey !== newKey && Object.hasOwn(userTags, newKey)) {
		return { ok: false, reason: "exists" };
	}

	const existing = userTags[oldKey];
	if (oldKey === newKey) {
		return { ok: true, tag: existing, created: false };
	}

	delete userTags[oldKey];
	existing.name = newKey;
	existing.updatedAt = Date.now();
	userTags[newKey] = existing;
	tagsDb.markDirty();
	return { ok: true, tag: existing, created: false };
}

export function deleteTag(userId: string, rawName: string): boolean {
	const key = normalizeTagName(rawName);
	if (!key) return false;

	const userTags = tagsDb.get(userId);
	if (!userTags || !Object.hasOwn(userTags, key)) {
		return false;
	}

	delete userTags[key];
	if (Object.keys(userTags).length === 0) {
		tagsDb.delete(userId);
	} else {
		tagsDb.markDirty();
	}
	return true;
}

export function clearTags(userId: string): number {
	const count = countTags(userId);
	if (count === 0) return 0;
	tagsDb.delete(userId);
	return count;
}

export function incrementTagUses(userId: string, rawName: string): void {
	const tag = getTag(userId, rawName);
	if (!tag) return;
	tag.uses += 1;
	tagsDb.markDirty();
}
