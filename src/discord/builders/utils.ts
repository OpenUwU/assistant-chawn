/**
 * Credits: The OpenUwU Project
 * Author:  @bre4d777 and collaborators
 * Project: Assistant Chawn
 * github.com/openUwU/assistant-chawn
 */

import type { ApplicationCommandOptionChoice } from "../types/commands.js";

export function truncate(text: string, max: number): string {
	if (text.length <= max) return text;
	let end = Math.max(0, max);
	// Never split a surrogate pair (emoji) at the cut point.
	const lastCode = text.charCodeAt(end - 1);
	if (lastCode >= 0xd800 && lastCode <= 0xdbff) end -= 1;
	return text.slice(0, end);
}

export function nonEmptyText(
	text: string,
	fallback: string,
	max: number,
): string {
	const trimmed = text.trim();
	return truncate(trimmed.length > 0 ? trimmed : fallback, max);
}

/**
 * Returns a value that is not yet used by another option in the same
 * component. Discord rejects duplicate option values.
 */
export function uniqueOptionValue(
	value: string,
	seen: Set<string>,
	idx: number,
): string {
	const base = truncate(value.length > 0 ? value : `option_${idx}`, 100);
	if (!seen.has(base)) {
		seen.add(base);
		return base;
	}
	let n = 2;
	let candidate: string;
	do {
		const suffix = `_${n}`;
		candidate = `${truncate(base, 100 - suffix.length)}${suffix}`;
		n += 1;
	} while (seen.has(candidate));
	seen.add(candidate);
	return candidate;
}

export function safeUrl(url: string, fallback: string): string {
	const trimmed = truncate(url.trim(), 512);
	return /^https?:\/\/\S+$/i.test(trimmed) ? trimmed : fallback;
}

export function safeFiniteInt(
	val: number,
	min: number,
	max: number,
): number | undefined {
	if (!Number.isFinite(val)) return undefined;
	return Math.max(min, Math.min(max, Math.trunc(val)));
}

export function clampCommandName(name: string, lowercase = true): string {
	const base = (lowercase ? name.toLowerCase() : name).trim();
	const cleaned = lowercase
		? base
				.replace(/\s+/g, "-")
				.replace(/[^-_\u02BC\p{L}\p{N}\p{sc=Deva}\p{sc=Thai}]/gu, "")
		: base;
	const clamped = truncate(cleaned, 32);
	return clamped.length > 0 ? clamped : "command";
}

export function clampChoices(
	choices: ApplicationCommandOptionChoice[],
): ApplicationCommandOptionChoice[] | undefined {
	const seen = new Set<string | number>();
	const out: ApplicationCommandOptionChoice[] = [];
	for (const choice of choices) {
		if (out.length >= 25) break;
		if (typeof choice.value === "number" && !Number.isFinite(choice.value)) {
			continue;
		}
		const val =
			typeof choice.value === "string"
				? truncate(choice.value, 100)
				: choice.value;
		if (val === "" || seen.has(val)) continue;
		seen.add(val);
		out.push({
			...choice,
			name: nonEmptyText(choice.name, "choice", 100),
			value: val,
		});
	}
	return out.length > 0 ? out : undefined;
}
