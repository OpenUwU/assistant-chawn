/**
 * Credits: The OpenUwU Project
 * Author:  @bre4d777 and collaborators
 * Project: Assistant Chawn
 * github.com/openUwU/assistant-chawn
 */

import {
	ApplicationCommandOptionType,
	ApplicationCommandType,
	ApplicationIntegrationType,
	InteractionContextType,
	type ApplicationCommandOption,
	type ApplicationCommandOptionChoice,
	type RESTPostAPIApplicationCommandsJSONBody,
} from "../types/commands.js";
import {
	clampChoices,
	clampCommandName,
	collectOptionListErrors,
	nonEmptyText,
	requireFiniteInt,
	requireFiniteNumber,
	validateChannelTypes,
	validateFileTypes,
} from "./utils.js";

export const commandPaths = new WeakMap<
	RESTPostAPIApplicationCommandsJSONBody,
	string[]
>();

export function getCommandPath(
	data: RESTPostAPIApplicationCommandsJSONBody,
): string[] {
	const isChatInput =
		(data.type ?? ApplicationCommandType.ChatInput) ===
		ApplicationCommandType.ChatInput;
	return commandPaths.get(data) ?? [clampCommandName(data.name, isChatInput)];
}

function sortOptionsRequiredFirst(
	options: ApplicationCommandOption[],
): ApplicationCommandOption[] {
	const required: ApplicationCommandOption[] = [];
	const optional: ApplicationCommandOption[] = [];
	for (const opt of options) {
		if (opt.required) required.push(opt);
		else optional.push(opt);
	}
	return [...required, ...optional];
}

function validateOptionsOrThrow(
	options: unknown,
	context: string,
	mode: "plain" | "subcommands" | "mixed-root",
): ApplicationCommandOption[] {
	const errors = collectOptionListErrors(options, context, mode);
	if (errors.length > 0) {
		throw new Error(
			`Invalid options for ${context}:\n- ${errors.join("\n- ")}`,
		);
	}
	return options as ApplicationCommandOption[];
}

function validateIntegrationTypes(
	types: unknown,
): ApplicationIntegrationType[] {
	if (!Array.isArray(types) || types.length < 1) {
		throw new TypeError(
			"slashCommand: integrationTypes must be a non-empty array.",
		);
	}
	const seen = new Set<number>();
	for (const type of types) {
		const value = requireFiniteInt(type, "integrationTypes entry");
		if (
			value !== ApplicationIntegrationType.GuildInstall &&
			value !== ApplicationIntegrationType.UserInstall
		) {
			throw new RangeError(`slashCommand: invalid integration type ${value}.`);
		}
		if (seen.has(value)) {
			throw new RangeError(
				`slashCommand: duplicate integration type ${value}.`,
			);
		}
		seen.add(value);
	}
	return types as ApplicationIntegrationType[];
}

function validateContexts(types: unknown): InteractionContextType[] {
	if (!Array.isArray(types) || types.length < 1) {
		throw new TypeError("slashCommand: contexts must be a non-empty array.");
	}
	const seen = new Set<number>();
	for (const type of types) {
		const value = requireFiniteInt(type, "contexts entry");
		if (
			value !== InteractionContextType.Guild &&
			value !== InteractionContextType.BotDM &&
			value !== InteractionContextType.PrivateChannel
		) {
			throw new RangeError(`slashCommand: invalid context type ${value}.`);
		}
		if (seen.has(value)) {
			throw new RangeError(`slashCommand: duplicate context type ${value}.`);
		}
		seen.add(value);
	}
	return types as InteractionContextType[];
}

export function slashCommand(
	name: string | string[],
	description: string,
	options?: ApplicationCommandOption[],
	config?: {
		type?: ApplicationCommandType;
		nsfw?: boolean;
		defaultMemberPermissions?: string | null;
		integrationTypes?: ApplicationIntegrationType[];
		contexts?: InteractionContextType[];
	},
): RESTPostAPIApplicationCommandsJSONBody {
	const type = config?.type ?? ApplicationCommandType.ChatInput;
	if (
		type !== ApplicationCommandType.ChatInput &&
		type !== ApplicationCommandType.User &&
		type !== ApplicationCommandType.Message
	) {
		throw new RangeError(`slashCommand: invalid command type ${String(type)}.`);
	}
	const isChatInput = type === ApplicationCommandType.ChatInput;
	const rawPath = Array.isArray(name) ? name : [name];
	if (rawPath.length === 0) {
		throw new TypeError("slashCommand: name path must not be empty.");
	}
	if (rawPath.length > 3) {
		throw new RangeError(
			"slashCommand: name path supports at most 3 segments.",
		);
	}
	for (const [index, seg] of rawPath.entries()) {
		if (typeof seg !== "string" || !seg.trim()) {
			throw new TypeError(
				`slashCommand: name segment at index ${index} must be a non-empty string.`,
			);
		}
	}
	if (typeof description !== "string") {
		throw new TypeError("slashCommand: description must be a string.");
	}
	const normalizedPath = rawPath.map((seg, i) =>
		clampCommandName(seg, isChatInput || i < rawPath.length - 1),
	);
	const leafName = normalizedPath[normalizedPath.length - 1] ?? "command";

	const integrationTypes =
		config?.integrationTypes !== undefined
			? validateIntegrationTypes(config.integrationTypes)
			: [ApplicationIntegrationType.UserInstall];
	const contexts =
		config?.contexts !== undefined
			? validateContexts(config.contexts)
			: [
					InteractionContextType.Guild,
					InteractionContextType.BotDM,
					InteractionContextType.PrivateChannel,
				];

	const result: RESTPostAPIApplicationCommandsJSONBody = {
		name: leafName,
		description: isChatInput ? nonEmptyText(description, "Command", 100) : "",
		type,
		integration_types: integrationTypes,
		contexts,
	};

	if (config?.nsfw !== undefined) {
		if (typeof config.nsfw !== "boolean") {
			throw new TypeError("slashCommand: nsfw must be a boolean.");
		}
		result.nsfw = config.nsfw;
	}
	if (config?.defaultMemberPermissions !== undefined) {
		if (
			config.defaultMemberPermissions !== null &&
			typeof config.defaultMemberPermissions !== "string"
		) {
			throw new TypeError(
				"slashCommand: defaultMemberPermissions must be a string or null.",
			);
		}
		result.default_member_permissions = config.defaultMemberPermissions;
	}
	if (options !== undefined) {
		if (!isChatInput) {
			throw new TypeError(
				"slashCommand: options are only supported on CHAT_INPUT commands.",
			);
		}
		const opts = validateOptionsOrThrow(options, "slashCommand", "mixed-root");
		if (opts.length > 0) {
			result.options = sortOptionsRequiredFirst(opts);
		}
	}

	commandPaths.set(result, normalizedPath);
	return result;
}

export function stringOption(
	name: string,
	description: string,
	required = false,
	config?: {
		choices?: ApplicationCommandOptionChoice[];
		minLength?: number;
		maxLength?: number;
		autocomplete?: boolean;
	},
): ApplicationCommandOption {
	const opt: ApplicationCommandOption = {
		type: ApplicationCommandOptionType.String,
		name: clampCommandName(name),
		description: nonEmptyText(description, "Option", 100),
		required,
	};
	if (config?.autocomplete && config?.choices !== undefined) {
		throw new TypeError(
			"stringOption: autocomplete and choices cannot be combined.",
		);
	}
	if (config?.autocomplete) {
		opt.autocomplete = true;
	} else if (config?.choices !== undefined) {
		opt.choices = clampChoices(
			config.choices,
			ApplicationCommandOptionType.String,
		);
	}
	if (config?.minLength !== undefined) {
		const minLen = requireFiniteInt(
			config.minLength,
			"stringOption: minLength",
		);
		if (minLen < 0 || minLen > 6000) {
			throw new RangeError(
				"stringOption: minLength must be between 0 and 6000.",
			);
		}
		opt.min_length = minLen;
	}
	if (config?.maxLength !== undefined) {
		const maxLen = requireFiniteInt(
			config.maxLength,
			"stringOption: maxLength",
		);
		if (maxLen < 1 || maxLen > 6000) {
			throw new RangeError(
				"stringOption: maxLength must be between 1 and 6000.",
			);
		}
		if (opt.min_length !== undefined && maxLen < opt.min_length) {
			throw new RangeError(
				`stringOption: maxLength (${maxLen}) must be >= minLength (${opt.min_length}).`,
			);
		}
		opt.max_length = maxLen;
	}
	return opt;
}

export function integerOption(
	name: string,
	description: string,
	required = false,
	config?: {
		choices?: ApplicationCommandOptionChoice[];
		minValue?: number;
		maxValue?: number;
		autocomplete?: boolean;
	},
): ApplicationCommandOption {
	const opt: ApplicationCommandOption = {
		type: ApplicationCommandOptionType.Integer,
		name: clampCommandName(name),
		description: nonEmptyText(description, "Option", 100),
		required,
	};
	if (config?.autocomplete && config?.choices !== undefined) {
		throw new TypeError(
			"integerOption: autocomplete and choices cannot be combined.",
		);
	}
	if (config?.autocomplete) {
		opt.autocomplete = true;
	} else if (config?.choices !== undefined) {
		opt.choices = clampChoices(
			config.choices,
			ApplicationCommandOptionType.Integer,
		);
	}
	if (config?.minValue !== undefined) {
		const minVal = requireFiniteInt(config.minValue, "integerOption: minValue");
		if (minVal < Number.MIN_SAFE_INTEGER || minVal > Number.MAX_SAFE_INTEGER) {
			throw new RangeError("integerOption: minValue must be a safe integer.");
		}
		opt.min_value = minVal;
	}
	if (config?.maxValue !== undefined) {
		const maxVal = requireFiniteInt(config.maxValue, "integerOption: maxValue");
		if (maxVal < Number.MIN_SAFE_INTEGER || maxVal > Number.MAX_SAFE_INTEGER) {
			throw new RangeError("integerOption: maxValue must be a safe integer.");
		}
		if (opt.min_value !== undefined && maxVal < opt.min_value) {
			throw new RangeError(
				`integerOption: maxValue (${maxVal}) must be >= minValue (${opt.min_value}).`,
			);
		}
		opt.max_value = maxVal;
	}
	return opt;
}

export function booleanOption(
	name: string,
	description: string,
	required = false,
): ApplicationCommandOption {
	return {
		type: ApplicationCommandOptionType.Boolean,
		name: clampCommandName(name),
		description: nonEmptyText(description, "Option", 100),
		required,
	};
}

export function userOption(
	name: string,
	description: string,
	required = false,
): ApplicationCommandOption {
	return {
		type: ApplicationCommandOptionType.User,
		name: clampCommandName(name),
		description: nonEmptyText(description, "Option", 100),
		required,
	};
}

export function channelOption(
	name: string,
	description: string,
	required = false,
	channelTypes?: number[],
): ApplicationCommandOption {
	const opt: ApplicationCommandOption = {
		type: ApplicationCommandOptionType.Channel,
		name: clampCommandName(name),
		description: nonEmptyText(description, "Option", 100),
		required,
	};
	if (channelTypes !== undefined) {
		const types = validateChannelTypes(
			channelTypes,
			"channelOption: channelTypes",
		);
		if (types.length > 0) opt.channel_types = types;
	}
	return opt;
}

export function roleOption(
	name: string,
	description: string,
	required = false,
): ApplicationCommandOption {
	return {
		type: ApplicationCommandOptionType.Role,
		name: clampCommandName(name),
		description: nonEmptyText(description, "Option", 100),
		required,
	};
}

export function mentionableOption(
	name: string,
	description: string,
	required = false,
): ApplicationCommandOption {
	return {
		type: ApplicationCommandOptionType.Mentionable,
		name: clampCommandName(name),
		description: nonEmptyText(description, "Option", 100),
		required,
	};
}

export function numberOption(
	name: string,
	description: string,
	required = false,
	config?: {
		choices?: ApplicationCommandOptionChoice[];
		minValue?: number;
		maxValue?: number;
		autocomplete?: boolean;
	},
): ApplicationCommandOption {
	const opt: ApplicationCommandOption = {
		type: ApplicationCommandOptionType.Number,
		name: clampCommandName(name),
		description: nonEmptyText(description, "Option", 100),
		required,
	};
	if (config?.autocomplete && config?.choices !== undefined) {
		throw new TypeError(
			"numberOption: autocomplete and choices cannot be combined.",
		);
	}
	if (config?.autocomplete) {
		opt.autocomplete = true;
	} else if (config?.choices !== undefined) {
		opt.choices = clampChoices(
			config.choices,
			ApplicationCommandOptionType.Number,
		);
	}
	if (config?.minValue !== undefined) {
		opt.min_value = requireFiniteNumber(
			config.minValue,
			"numberOption: minValue",
		);
	}
	if (config?.maxValue !== undefined) {
		const maxVal = requireFiniteNumber(
			config.maxValue,
			"numberOption: maxValue",
		);
		if (opt.min_value !== undefined && maxVal < opt.min_value) {
			throw new RangeError(
				`numberOption: maxValue (${maxVal}) must be >= minValue (${opt.min_value}).`,
			);
		}
		opt.max_value = maxVal;
	}
	return opt;
}

export function attachmentOption(
	name: string,
	description: string,
	required = false,
	fileTypes?: string[],
): ApplicationCommandOption {
	const opt: ApplicationCommandOption = {
		type: ApplicationCommandOptionType.Attachment,
		name: clampCommandName(name),
		description: nonEmptyText(description, "Option", 100),
		required,
	};
	if (fileTypes !== undefined) {
		const types = validateFileTypes(fileTypes, "attachmentOption: fileTypes");
		if (types.length > 0) opt.file_types = types;
	}
	return opt;
}

export function subcommand(
	name: string,
	description: string,
	options?: ApplicationCommandOption[],
): ApplicationCommandOption {
	const opt: ApplicationCommandOption = {
		type: ApplicationCommandOptionType.SubCommand,
		name: clampCommandName(name),
		description: nonEmptyText(description, "Subcommand", 100),
	};
	if (options !== undefined) {
		const validated = validateOptionsOrThrow(
			options,
			`subcommand "${opt.name}"`,
			"plain",
		);
		if (validated.length > 0) {
			opt.options = sortOptionsRequiredFirst(validated);
		}
	}
	return opt;
}

export function subcommandGroup(
	name: string,
	description: string,
	subcommands: ApplicationCommandOption[],
): ApplicationCommandOption {
	if (!Array.isArray(subcommands)) {
		throw new TypeError("subcommandGroup: subcommands must be an array.");
	}
	if (subcommands.length === 0) {
		throw new TypeError(
			"subcommandGroup: must contain at least one subcommand.",
		);
	}
	const opt: ApplicationCommandOption = {
		type: ApplicationCommandOptionType.SubCommandGroup,
		name: clampCommandName(name),
		description: nonEmptyText(description, "Subcommand group", 100),
	};
	const validated = validateOptionsOrThrow(
		subcommands,
		`subcommandGroup "${opt.name}"`,
		"subcommands",
	);
	opt.options = sortOptionsRequiredFirst(validated);
	return opt;
}
