/**
 * Credits: The OpenUwU Project
 * Author:  @bre4d777 and collaborators
 * Project: Assistant Chawn
 * github.com/openUwU/assistant-chawn
 */

import { JsonDb } from "../lib/db.js";

export type SupportedLocale = "en" | "es" | "fr" | "pt" | "de" | "ja" | "hi";

const SUPPORTED_LOCALE_SET = new Set<string>([
	"en",
	"es",
	"fr",
	"pt",
	"de",
	"ja",
	"hi",
]);

export interface UserRecord {
	language?: SupportedLocale;
	dmEnabled?: boolean;
	timezone?: string;
	brandColor?: number;
	errorColor?: number;
	steamRegion?: string;
}

export const usersDb = new JsonDb<UserRecord>("users");

export function isUserDmEnabled(userId: string): boolean {
	return usersDb.get(userId)?.dmEnabled === true;
}

export function setUserDmEnabled(userId: string, enabled: boolean): void {
	if (!enabled) {
		const existing = usersDb.get(userId);
		if (!existing) return;
		delete existing.dmEnabled;
		if (Object.keys(existing).length === 0) {
			usersDb.delete(userId);
		} else {
			usersDb.markDirty();
		}
		return;
	}

	const existing = usersDb.get(userId);
	if (existing) {
		existing.dmEnabled = true;
		usersDb.markDirty();
	} else {
		usersDb.set(userId, { dmEnabled: true });
	}
}

export function getUserLanguage(userId: string): SupportedLocale | null {
	const lang = usersDb.get(userId)?.language;
	return typeof lang === "string" && SUPPORTED_LOCALE_SET.has(lang)
		? (lang as SupportedLocale)
		: null;
}

export function setUserLanguage(
	userId: string,
	language: SupportedLocale | "auto",
): void {
	if (language === "auto") {
		const existing = usersDb.get(userId);
		if (!existing) return;
		delete existing.language;
		if (Object.keys(existing).length === 0) {
			usersDb.delete(userId);
		} else {
			usersDb.markDirty();
		}
		return;
	}

	const existing = usersDb.get(userId);
	if (existing) {
		existing.language = language;
		usersDb.markDirty();
	} else {
		usersDb.set(userId, { language });
	}
}

export function getUserTimezone(userId: string): string | null {
	const tz = usersDb.get(userId)?.timezone;
	return typeof tz === "string" && tz.length > 0 ? tz : null;
}

export function setUserTimezone(userId: string, timezone: string | null): void {
	if (!timezone) {
		const existing = usersDb.get(userId);
		if (!existing) return;
		delete existing.timezone;
		if (Object.keys(existing).length === 0) {
			usersDb.delete(userId);
		} else {
			usersDb.markDirty();
		}
		return;
	}

	const existing = usersDb.get(userId);
	if (existing) {
		existing.timezone = timezone;
		usersDb.markDirty();
	} else {
		usersDb.set(userId, { timezone });
	}
}

function isValidRgbColor(color: unknown): color is number {
	return (
		typeof color === "number" &&
		Number.isInteger(color) &&
		color >= 0 &&
		color <= 0xffffff
	);
}

export function getUserBrandColor(userId: string): number | null {
	const color = usersDb.get(userId)?.brandColor;
	return isValidRgbColor(color) ? color : null;
}

export function getUserErrorColor(userId: string): number | null {
	const color = usersDb.get(userId)?.errorColor;
	return isValidRgbColor(color) ? color : null;
}

export function setUserColors(
	userId: string,
	colors: { brandColor?: number | null; errorColor?: number | null },
): void {
	const existing = usersDb.get(userId);
	const record: UserRecord = existing ? existing : {};

	if (colors.brandColor === null) {
		delete record.brandColor;
	} else if (isValidRgbColor(colors.brandColor)) {
		record.brandColor = colors.brandColor;
	}

	if (colors.errorColor === null) {
		delete record.errorColor;
	} else if (isValidRgbColor(colors.errorColor)) {
		record.errorColor = colors.errorColor;
	}

	if (Object.keys(record).length === 0) {
		if (existing) usersDb.delete(userId);
		return;
	}

	if (existing) {
		usersDb.markDirty();
	} else {
		usersDb.set(userId, record);
	}
}

export function getUserSteamRegion(userId: string): string | null {
	const region = usersDb.get(userId)?.steamRegion;
	return typeof region === "string" && /^[a-z]{2}$/.test(region)
		? region
		: null;
}

export function setUserSteamRegion(
	userId: string,
	region: string | null,
): void {
	if (!region) {
		const existing = usersDb.get(userId);
		if (!existing) return;
		delete existing.steamRegion;
		if (Object.keys(existing).length === 0) {
			usersDb.delete(userId);
		} else {
			usersDb.markDirty();
		}
		return;
	}

	const normalized = region.trim().toLowerCase();
	if (!/^[a-z]{2}$/.test(normalized)) return;

	const existing = usersDb.get(userId);
	if (existing) {
		existing.steamRegion = normalized;
		usersDb.markDirty();
	} else {
		usersDb.set(userId, { steamRegion: normalized });
	}
}
