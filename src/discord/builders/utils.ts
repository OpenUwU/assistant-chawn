/**
 * Credits: The OpenUwU Project
 * Author:  @bre4d777 and collaborators
 * Project: Assistant Chawn
 * github.com/openUwU/assistant-chawn
 */

import type { ApplicationCommandOptionChoice } from "../types/commands.js";

export function truncate(text: string, max: number): string {
	return text.length > max ? text.slice(0, max) : text;
}

export function nonEmptyText(
	text: string,
	fallback: string,
	max: number,
): string {
	const trimmed = text.trim();
	return truncate(trimmed.length > 0 ? text : fallback, max);
}

export function clampCommandName(name: string, lowercase = true): string {
	const base = (lowercase ? name.toLowerCase() : name).trim();
	const cleaned = lowercase
		? base
				.replace(/\s+/g, "-")
				.replace(/[^-_\u02BC\p{L}\p{N}\p{M}\p{sc=Deva}\p{sc=Thai}]/gu, "")
		: base;
	const clamped = truncate(cleaned, 32);
	return clamped.length > 0 ? clamped : "command";
}

export function clampChoices(
	choices: ApplicationCommandOptionChoice[],
): ApplicationCommandOptionChoice[] {
	return choices.slice(0, 25).map((choice) => ({
		...choice,
		name: nonEmptyText(choice.name, "choice", 100),
		value:
			typeof choice.value === "string"
				? truncate(choice.value, 100)
				: choice.value,
	}));
}
