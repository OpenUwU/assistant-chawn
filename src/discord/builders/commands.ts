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
	nonEmptyText,
	safeFiniteInt,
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
	const seen = new Set<string>();
	const required: ApplicationCommandOption[] = [];
	const optional: ApplicationCommandOption[] = [];
	for (const opt of options) {
		if (seen.has(opt.name)) continue;
		seen.add(opt.name);
		if (opt.required) required.push(opt);
		else optional.push(opt);
	}
	return [...required, ...optional];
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
	const isChatInput = type === ApplicationCommandType.ChatInput;
	const rawPath = Array.isArray(name) ? name : [name];
	const normalizedPath = rawPath.map((seg, i) =>
		clampCommandName(seg, isChatInput || i < rawPath.length - 1),
	);
	if (normalizedPath.length === 0) {
		normalizedPath.push("command");
	}

	const leafName = normalizedPath[normalizedPath.length - 1] ?? "command";

	const result: RESTPostAPIApplicationCommandsJSONBody = {
		name: leafName,
		description: isChatInput ? nonEmptyText(description, "Command", 100) : "",
		type,
		integration_types: config?.integrationTypes ?? [
			ApplicationIntegrationType.UserInstall,
		],
		contexts: config?.contexts ?? [
			InteractionContextType.Guild,
			InteractionContextType.BotDM,
			InteractionContextType.PrivateChannel,
		],
	};

	if (config?.nsfw !== undefined) {
		result.nsfw = config.nsfw;
	}
	if (config?.defaultMemberPermissions !== undefined) {
		result.default_member_permissions = config.defaultMemberPermissions;
	}
	if (isChatInput && options !== undefined) {
		const hasSub = options.some(
			(o) =>
				o.type === ApplicationCommandOptionType.SubCommand ||
				o.type === ApplicationCommandOptionType.SubCommandGroup,
		);
		const filtered = hasSub
			? options.filter(
					(o) =>
						o.type === ApplicationCommandOptionType.SubCommand ||
						o.type === ApplicationCommandOptionType.SubCommandGroup,
				)
			: options;
		result.options = sortOptionsRequiredFirst(filtered).slice(0, 25);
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
	if (config?.autocomplete) {
		opt.autocomplete = true;
	} else if (config?.choices) {
		const choices = clampChoices(config.choices);
		if (choices) opt.choices = choices;
	}
	if (config?.minLength !== undefined) {
		const minLen = safeFiniteInt(config.minLength, 0, 6000);
		if (minLen !== undefined) opt.min_length = minLen;
	}
	if (config?.maxLength !== undefined) {
		const maxLen = safeFiniteInt(config.maxLength, 1, 6000);
		if (maxLen !== undefined) {
			opt.max_length =
				opt.min_length !== undefined
					? Math.max(opt.min_length, maxLen)
					: maxLen;
		}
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
	if (config?.autocomplete) {
		opt.autocomplete = true;
	} else if (config?.choices) {
		const choices = clampChoices(config.choices);
		if (choices) opt.choices = choices;
	}
	if (config?.minValue !== undefined) {
		const minVal = safeFiniteInt(
			config.minValue,
			Number.MIN_SAFE_INTEGER,
			Number.MAX_SAFE_INTEGER,
		);
		if (minVal !== undefined) opt.min_value = minVal;
	}
	if (config?.maxValue !== undefined) {
		const maxVal = safeFiniteInt(
			config.maxValue,
			Number.MIN_SAFE_INTEGER,
			Number.MAX_SAFE_INTEGER,
		);
		if (maxVal !== undefined) {
			opt.max_value =
				opt.min_value !== undefined ? Math.max(opt.min_value, maxVal) : maxVal;
		}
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
	if (channelTypes) opt.channel_types = channelTypes;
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
	if (config?.autocomplete) {
		opt.autocomplete = true;
	} else if (config?.choices) {
		const choices = clampChoices(config.choices);
		if (choices) opt.choices = choices;
	}
	if (config?.minValue !== undefined && Number.isFinite(config.minValue)) {
		opt.min_value = config.minValue;
	}
	if (config?.maxValue !== undefined && Number.isFinite(config.maxValue)) {
		opt.max_value =
			opt.min_value !== undefined
				? Math.max(opt.min_value, config.maxValue)
				: config.maxValue;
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
	if (fileTypes && fileTypes.length > 0) {
		opt.file_types = fileTypes.slice(0, 10);
	}
	return opt;
}

export function subcommand(
	name: string,
	description: string,
	options?: ApplicationCommandOption[],
): ApplicationCommandOption {
	const filtered = options?.filter(
		(opt) =>
			opt.type !== ApplicationCommandOptionType.SubCommand &&
			opt.type !== ApplicationCommandOptionType.SubCommandGroup,
	);
	return {
		type: ApplicationCommandOptionType.SubCommand,
		name: clampCommandName(name),
		description: nonEmptyText(description, "Subcommand", 100),
		options: filtered
			? sortOptionsRequiredFirst(filtered).slice(0, 25)
			: undefined,
	};
}

export function subcommandGroup(
	name: string,
	description: string,
	subcommands: ApplicationCommandOption[],
): ApplicationCommandOption {
	const validSubs = subcommands.filter(
		(opt) => opt.type === ApplicationCommandOptionType.SubCommand,
	);
	return {
		type: ApplicationCommandOptionType.SubCommandGroup,
		name: clampCommandName(name),
		description: nonEmptyText(description, "Subcommand group", 100),
		options: validSubs.slice(0, 25),
	};
}
