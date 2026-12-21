/**
 * Credits: The OpenUwU Project
 * Author:  @bre4d777 and collaborators
 * Project: Assistant Chawn
 * github.com/openUwU/assistant-chawn
 */

import {
	ApplicationCommandOptionType,
	type ApplicationCommandOptionChoice,
} from "../types/commands.js";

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

export function requireFiniteNumber(value: unknown, label: string): number {
	if (typeof value !== "number" || !Number.isFinite(value)) {
		throw new TypeError(`${label} must be a finite number.`);
	}
	return value;
}

export function requireFiniteInt(value: unknown, label: string): number {
	const n = requireFiniteNumber(value, label);
	if (!Number.isInteger(n)) {
		throw new TypeError(`${label} must be an integer.`);
	}
	return n;
}

export function clampFiniteInt(
	value: unknown,
	min: number,
	max: number,
	label: string,
): number {
	return requireIntInRange(value, min, max, label);
}

export function requireIntInRange(
	value: unknown,
	min: number,
	max: number,
	label: string,
): number {
	const n = requireFiniteInt(value, label);
	if (n < min || n > max) {
		throw new RangeError(
			`${label} must be between ${min} and ${max} (got ${n}).`,
		);
	}
	return n;
}

export function requireNonEmptyId(
	value: unknown,
	label: string,
	max = 100,
): string {
	if (typeof value !== "string") {
		throw new TypeError(`${label}: custom_id must be a string.`);
	}
	const trimmed = value.trim();
	if (!trimmed) {
		throw new TypeError(`${label}: custom_id must be a non-empty string.`);
	}
	if (trimmed.length > max) {
		throw new RangeError(
			`${label}: custom_id must be at most ${max} characters.`,
		);
	}
	return trimmed;
}

export function requireHttpUrl(value: unknown, label: string): string {
	if (typeof value !== "string" || !value.trim()) {
		throw new TypeError(`${label}: url must be a non-empty http(s) URL.`);
	}
	const trimmed = value.trim();
	if (trimmed.length > 512) {
		throw new RangeError(`${label}: url must be at most 512 characters.`);
	}
	if (!/^https?:\/\/\S+$/i.test(trimmed)) {
		throw new TypeError(`${label}: url must be a valid http(s) URL.`);
	}
	return trimmed;
}

export function requireMediaUrl(value: unknown, label: string): string {
	if (typeof value !== "string" || !value.trim()) {
		throw new TypeError(`${label}: url must be a non-empty string.`);
	}
	const trimmed = value.trim();
	if (trimmed.length > 2048) {
		throw new RangeError(`${label}: url must be at most 2048 characters.`);
	}
	if (!/^(https?:\/\/|attachment:\/\/)\S+$/i.test(trimmed)) {
		throw new TypeError(
			`${label}: url must be a valid http(s) or attachment:// URL.`,
		);
	}
	return trimmed;
}

const VALID_CHANNEL_TYPES = new Set<number>([
	0, 2, 4, 5, 10, 11, 12, 13, 15, 16,
]);

export function validateChannelTypes(
	types: unknown,
	label = "channel_types",
): number[] {
	if (!Array.isArray(types)) {
		throw new TypeError(`${label} must be an array of channel types.`);
	}
	if (types.length > 25) {
		throw new RangeError(`${label} supports at most 25 channel types.`);
	}
	const seen = new Set<number>();
	const out: number[] = [];
	for (const raw of types) {
		const type = requireFiniteInt(raw, label);
		if (!VALID_CHANNEL_TYPES.has(type)) {
			throw new RangeError(`${label} contains invalid channel type ${type}.`);
		}
		if (seen.has(type)) {
			throw new RangeError(`${label} contains duplicate channel type ${type}.`);
		}
		seen.add(type);
		out.push(type);
	}
	return out;
}

export function validateFileTypes(
	types: unknown,
	label = "file_types",
): string[] {
	if (!Array.isArray(types)) {
		throw new TypeError(`${label} must be an array of file type filters.`);
	}
	if (types.length > 10) {
		throw new RangeError(`${label} supports at most 10 file types.`);
	}
	const seen = new Set<string>();
	const out: string[] = [];
	for (const raw of types) {
		if (typeof raw !== "string") {
			throw new TypeError(`${label} entries must be strings.`);
		}
		const value = raw.trim();
		if (!value || !/^(image|video|audio|\.[a-z0-9]+)$/i.test(value)) {
			throw new TypeError(
				`${label} entry "${value}" must be image, video, audio, or a dot-prefixed extension.`,
			);
		}
		const key = value.toLowerCase();
		if (seen.has(key)) {
			throw new RangeError(`${label} contains duplicate file type "${value}".`);
		}
		seen.add(key);
		out.push(value);
	}
	return out;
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
	if (typeof name !== "string") {
		throw new TypeError("Command/option name must be a string.");
	}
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
	optionType: ApplicationCommandOptionType,
): ApplicationCommandOptionChoice[] {
	if (!Array.isArray(choices)) {
		throw new TypeError("choices must be an array.");
	}
	if (choices.length < 1 || choices.length > 25) {
		throw new RangeError(
			`choices must contain 1-25 entries (got ${choices.length}).`,
		);
	}
	const seenValues = new Set<string | number>();
	const seenNames = new Set<string>();
	const out: ApplicationCommandOptionChoice[] = [];
	for (const choice of choices) {
		if (!choice || typeof choice !== "object") {
			throw new TypeError("choices entries must be objects.");
		}
		if (typeof choice.name !== "string" || !choice.name.trim()) {
			throw new TypeError("choice name must be a non-empty string.");
		}
		if (choice.name.length > 100) {
			throw new RangeError("choice name must be at most 100 characters.");
		}
		const name = choice.name.trim();
		if (seenNames.has(name)) {
			throw new RangeError(`Duplicate choice name "${name}".`);
		}
		seenNames.add(name);
		let val: string | number;
		if (optionType === ApplicationCommandOptionType.String) {
			if (typeof choice.value !== "string" || choice.value.length === 0) {
				throw new TypeError(
					"STRING option choices must have non-empty string values.",
				);
			}
			if (choice.value.length > 100) {
				throw new RangeError(
					"STRING option choice values must be at most 100 characters.",
				);
			}
			val = choice.value;
		} else if (optionType === ApplicationCommandOptionType.Integer) {
			if (
				typeof choice.value !== "number" ||
				!Number.isFinite(choice.value) ||
				!Number.isInteger(choice.value)
			) {
				throw new TypeError(
					"INTEGER option choices must have finite integer values.",
				);
			}
			val = choice.value;
		} else if (optionType === ApplicationCommandOptionType.Number) {
			if (typeof choice.value !== "number" || !Number.isFinite(choice.value)) {
				throw new TypeError(
					"NUMBER option choices must have finite numeric values.",
				);
			}
			val = choice.value;
		} else {
			throw new TypeError(
				`Choices are not supported for option type ${optionType}.`,
			);
		}
		if (seenValues.has(val)) {
			throw new RangeError(`Duplicate choice value "${String(val)}".`);
		}
		seenValues.add(val);
		out.push({
			...choice,
			name,
			value: val,
		});
	}
	return out;
}

export type OptionListMode = "plain" | "subcommands" | "mixed-root";

/**
 * Collect all structural errors for a command option list. Used both by
 * builders (fail fast) and `buildDeployPayload` (aggregated validation).
 */
export function collectOptionListErrors(
	options: unknown,
	context: string,
	mode: OptionListMode = "plain",
): string[] {
	const errors: string[] = [];
	if (!Array.isArray(options)) {
		errors.push(`${context}: options must be an array.`);
		return errors;
	}
	if (options.length > 25) {
		errors.push(
			`${context}: has ${options.length} options (Discord limit is 25).`,
		);
	}
	if (mode === "subcommands" && options.length === 0) {
		errors.push(
			`${context}: subcommand group must contain at least one subcommand.`,
		);
	}
	const seenNames = new Set<string>();
	let hasSubcommands = false;
	let hasGroups = false;
	let hasPlain = false;
	for (const [index, raw] of options.entries()) {
		if (!raw || typeof raw !== "object") {
			errors.push(`${context}: option at index ${index} must be an object.`);
			continue;
		}
		const opt = raw as {
			type?: unknown;
			name?: unknown;
			description?: unknown;
			required?: unknown;
			autocomplete?: unknown;
			choices?: unknown;
			min_value?: unknown;
			max_value?: unknown;
			min_length?: unknown;
			max_length?: unknown;
			channel_types?: unknown;
			file_types?: unknown;
			options?: unknown;
		};
		const optLabel =
			typeof opt.name === "string" && opt.name.trim()
				? opt.name.trim()
				: `index ${index}`;
		const optContext = `${context} > ${optLabel}`;
		const typeValid =
			typeof opt.type === "number" &&
			Number.isInteger(opt.type) &&
			opt.type >= ApplicationCommandOptionType.SubCommand &&
			opt.type <= ApplicationCommandOptionType.Attachment;
		if (!typeValid) {
			errors.push(
				`${context}: option at index ${index} has invalid type ${String(opt.type)}.`,
			);
		}
		if (typeof opt.name !== "string" || !opt.name.trim()) {
			errors.push(
				`${context}: option at index ${index} has an empty/invalid name.`,
			);
		} else {
			const name = opt.name.trim();
			if (name.length > 32) {
				errors.push(
					`${optContext}: option name must be at most 32 characters.`,
				);
			}
			if (seenNames.has(name)) {
				errors.push(`${context}: duplicate option name "${name}".`);
			}
			seenNames.add(name);
		}
		if (typeof opt.description !== "string" || !opt.description.trim()) {
			errors.push(`${optContext}: description must be a non-empty string.`);
		} else if (opt.description.length > 100) {
			errors.push(`${optContext}: description must be at most 100 characters.`);
		}
		if (opt.required !== undefined && typeof opt.required !== "boolean") {
			errors.push(`${optContext}: required must be a boolean.`);
		}

		if (typeValid) {
			const isSubCommand = opt.type === ApplicationCommandOptionType.SubCommand;
			const isSubGroup =
				opt.type === ApplicationCommandOptionType.SubCommandGroup;
			if (isSubCommand || isSubGroup) {
				if (isSubGroup) hasGroups = true;
				else hasSubcommands = true;
				if (opt.required === true) {
					errors.push(
						`${optContext}: subcommands/group options cannot be required.`,
					);
				}
				if (opt.autocomplete !== undefined) {
					errors.push(`${optContext}: subcommands cannot use autocomplete.`);
				}
				if (opt.choices !== undefined) {
					errors.push(`${optContext}: subcommands cannot have choices.`);
				}
				if (
					opt.min_value !== undefined ||
					opt.max_value !== undefined ||
					opt.min_length !== undefined ||
					opt.max_length !== undefined ||
					opt.channel_types !== undefined ||
					opt.file_types !== undefined
				) {
					errors.push(
						`${optContext}: subcommands cannot have value constraints.`,
					);
				}
				if (opt.options !== undefined) {
					const subMode: OptionListMode = isSubGroup ? "subcommands" : "plain";
					errors.push(
						...collectOptionListErrors(opt.options, optContext, subMode),
					);
				} else if (isSubGroup) {
					errors.push(
						`${optContext}: subcommand group must contain at least one subcommand.`,
					);
				} else if (mode === "subcommands") {
					// Subcommands are allowed without nested options.
				}
				if (mode === "subcommands" && isSubGroup) {
					errors.push(
						`${optContext}: nested subcommand groups are not allowed.`,
					);
				}
			} else {
				hasPlain = true;
				if (mode === "subcommands") {
					errors.push(
						`${optContext}: subcommand group options must all be subcommands.`,
					);
				}
				if (opt.options !== undefined) {
					errors.push(
						`${optContext}: only subcommands/groups may have options.`,
					);
				}
				const isString = opt.type === ApplicationCommandOptionType.String;
				const isInteger = opt.type === ApplicationCommandOptionType.Integer;
				const isNumber = opt.type === ApplicationCommandOptionType.Number;
				const isChannel = opt.type === ApplicationCommandOptionType.Channel;
				const isAttachment =
					opt.type === ApplicationCommandOptionType.Attachment;

				if (opt.autocomplete !== undefined) {
					if (typeof opt.autocomplete !== "boolean") {
						errors.push(`${optContext}: autocomplete must be a boolean.`);
					} else if (opt.autocomplete) {
						if (!isString && !isInteger && !isNumber) {
							errors.push(
								`${optContext}: autocomplete is only supported for STRING, INTEGER, and NUMBER options.`,
							);
						}
						if (opt.choices !== undefined) {
							errors.push(
								`${optContext}: autocomplete and choices cannot be combined.`,
							);
						}
					}
				}
				if (opt.choices !== undefined) {
					if (!isString && !isInteger && !isNumber) {
						errors.push(
							`${optContext}: choices are not supported for option type ${String(opt.type)}.`,
						);
					} else {
						try {
							clampChoices(
								opt.choices as ApplicationCommandOptionChoice[],
								opt.type as ApplicationCommandOptionType,
							);
						} catch (err) {
							errors.push(`${optContext}: ${(err as Error).message}`);
						}
					}
				}
				if (opt.min_length !== undefined || opt.max_length !== undefined) {
					if (!isString) {
						errors.push(
							`${optContext}: min_length/max_length only apply to STRING options.`,
						);
					} else {
						let minLen: number | undefined;
						let maxLen: number | undefined;
						if (opt.min_length !== undefined) {
							if (
								typeof opt.min_length !== "number" ||
								!Number.isInteger(opt.min_length) ||
								opt.min_length < 0 ||
								opt.min_length > 6000
							) {
								errors.push(
									`${optContext}: min_length must be an integer 0-6000.`,
								);
							} else {
								minLen = opt.min_length;
							}
						}
						if (opt.max_length !== undefined) {
							if (
								typeof opt.max_length !== "number" ||
								!Number.isInteger(opt.max_length) ||
								opt.max_length < 1 ||
								opt.max_length > 6000
							) {
								errors.push(
									`${optContext}: max_length must be an integer 1-6000.`,
								);
							} else {
								maxLen = opt.max_length;
							}
						}
						if (
							minLen !== undefined &&
							maxLen !== undefined &&
							maxLen < minLen
						) {
							errors.push(
								`${optContext}: max_length (${maxLen}) must be >= min_length (${minLen}).`,
							);
						}
					}
				}
				if (opt.min_value !== undefined || opt.max_value !== undefined) {
					if (!isInteger && !isNumber) {
						errors.push(
							`${optContext}: min_value/max_value only apply to INTEGER/NUMBER options.`,
						);
					} else {
						const checkValue = (
							value: unknown,
							label: string,
						): number | undefined => {
							if (
								typeof value !== "number" ||
								!Number.isFinite(value) ||
								(isInteger && !Number.isInteger(value))
							) {
								errors.push(
									`${optContext}: ${label} must be a finite ${isInteger ? "integer" : "number"}.`,
								);
								return undefined;
							}
							return value;
						};
						const minVal =
							opt.min_value !== undefined
								? checkValue(opt.min_value, "min_value")
								: undefined;
						const maxVal =
							opt.max_value !== undefined
								? checkValue(opt.max_value, "max_value")
								: undefined;
						if (
							minVal !== undefined &&
							maxVal !== undefined &&
							maxVal < minVal
						) {
							errors.push(
								`${optContext}: max_value (${maxVal}) must be >= min_value (${minVal}).`,
							);
						}
					}
				}
				if (opt.channel_types !== undefined) {
					if (!isChannel) {
						errors.push(
							`${optContext}: channel_types only applies to CHANNEL options.`,
						);
					} else {
						try {
							validateChannelTypes(
								opt.channel_types,
								`${optContext}.channel_types`,
							);
						} catch (err) {
							errors.push((err as Error).message);
						}
					}
				}
				if (opt.file_types !== undefined) {
					if (!isAttachment) {
						errors.push(
							`${optContext}: file_types only applies to ATTACHMENT options.`,
						);
					} else {
						try {
							validateFileTypes(opt.file_types, `${optContext}.file_types`);
						} catch (err) {
							errors.push((err as Error).message);
						}
					}
				}
			}
		}
	}
	if (mode === "plain" && (hasSubcommands || hasGroups)) {
		errors.push(
			`${context}: mixed subcommands are not allowed in a plain option list.`,
		);
	}
	if (mode === "subcommands" && hasPlain) {
		errors.push(
			`${context}: subcommand group options must all be subcommands.`,
		);
	}
	if (mode === "mixed-root" && (hasSubcommands || hasGroups) && hasPlain) {
		errors.push(
			`${context}: cannot mix subcommands/subcommand groups with plain options.`,
		);
	}
	return errors;
}
