/**
 * Credits: The OpenUwU Project
 * Author:  @bre4d777 and collaborators
 * Project: Assistant Chawn
 * github.com/openUwU/assistant-chawn
 */

import {
	ApplicationIntegrationType,
	ComponentType,
	InteractionContextType,
	type ApplicationCommandOption,
	type ApplicationCommandOptionType,
	type ApplicationCommandType,
	type APIMediaGalleryItem,
	type APIMessageComponent,
	type RESTPostAPIApplicationCommandsJSONBody,
} from "./types.js";

const commandPaths = new WeakMap<
	RESTPostAPIApplicationCommandsJSONBody,
	string[]
>();

/**
 * Get the hierarchical command path stored for a command payload,
 * falling back to `[body.name]` for flat commands.
 */
export function getCommandPath(
	body: RESTPostAPIApplicationCommandsJSONBody,
): string[] {
	return commandPaths.get(body) ?? [body.name];
}

/**
 * Helper to build a slash command JSON payload
 * Defaults to UserInstall only with Guild + BotDM + PrivateChannel contexts
 */
export function slashCommand(
	name: string | string[],
	description: string,
	options?: ApplicationCommandOption[],
	config?: {
		type?: ApplicationCommandType;
		nsfw?: boolean;
		integrationTypes?: ApplicationIntegrationType[];
		contexts?: InteractionContextType[];
	},
): RESTPostAPIApplicationCommandsJSONBody {
	let leafName: string;
	let path: string[] | null = null;

	if (Array.isArray(name)) {
		if (name.length < 1 || name.length > 3) {
			throw new Error(
				`slashCommand name array must have 1 to 3 segments, got ${name.length}`,
			);
		}
		path = [...name];
		leafName = name[name.length - 1];
	} else {
		leafName = name;
	}

	const result: RESTPostAPIApplicationCommandsJSONBody = {
		name: leafName,
		description,
		type: config?.type ?? 1,
		integration_types: config?.integrationTypes ?? [
			ApplicationIntegrationType.UserInstall,
		],
		contexts: config?.contexts ?? [
			InteractionContextType.Guild,
			InteractionContextType.BotDM,
			InteractionContextType.PrivateChannel,
		],
	};
	if (options !== undefined) result.options = options;
	if (config?.nsfw !== undefined) result.nsfw = config.nsfw;
	if (path !== null) {
		commandPaths.set(result, path);
	}
	return result;
}

export function stringOption(
	name: string,
	description: string,
	required = false,
	config?: {
		autocomplete?: boolean;
		choices?: { name: string; value: string }[];
		minLength?: number;
		maxLength?: number;
	},
): ApplicationCommandOption {
	const result: ApplicationCommandOption = {
		type: 3 as ApplicationCommandOptionType,
		name,
		description,
		required,
	};
	if (config?.autocomplete !== undefined)
		result.autocomplete = config.autocomplete;
	if (config?.choices !== undefined) result.choices = config.choices;
	if (config?.minLength !== undefined) result.min_length = config.minLength;
	if (config?.maxLength !== undefined) result.max_length = config.maxLength;
	return result;
}

export function integerOption(
	name: string,
	description: string,
	required = false,
	config?: {
		choices?: { name: string; value: number }[];
		minValue?: number;
		maxValue?: number;
	},
): ApplicationCommandOption {
	const result: ApplicationCommandOption = {
		type: 4 as ApplicationCommandOptionType,
		name,
		description,
		required,
	};
	if (config?.choices !== undefined) result.choices = config.choices;
	if (config?.minValue !== undefined) result.min_value = config.minValue;
	if (config?.maxValue !== undefined) result.max_value = config.maxValue;
	return result;
}

export function booleanOption(
	name: string,
	description: string,
	required = false,
): ApplicationCommandOption {
	return {
		type: 5 as ApplicationCommandOptionType,
		name,
		description,
		required,
	};
}

export function userOption(
	name: string,
	description: string,
	required = false,
): ApplicationCommandOption {
	return {
		type: 6 as ApplicationCommandOptionType,
		name,
		description,
		required,
	};
}

export function channelOption(
	name: string,
	description: string,
	required = false,
	channelTypes?: number[],
): ApplicationCommandOption {
	const result: ApplicationCommandOption = {
		type: 7 as ApplicationCommandOptionType,
		name,
		description,
		required,
	};
	if (channelTypes !== undefined) result.channel_types = channelTypes;
	return result;
}

export function roleOption(
	name: string,
	description: string,
	required = false,
): ApplicationCommandOption {
	return {
		type: 8 as ApplicationCommandOptionType,
		name,
		description,
		required,
	};
}

export function mentionableOption(
	name: string,
	description: string,
	required = false,
): ApplicationCommandOption {
	return {
		type: 9 as ApplicationCommandOptionType,
		name,
		description,
		required,
	};
}

export function numberOption(
	name: string,
	description: string,
	required = false,
	config?: {
		choices?: { name: string; value: number }[];
		minValue?: number;
		maxValue?: number;
	},
): ApplicationCommandOption {
	const result: ApplicationCommandOption = {
		type: 10 as ApplicationCommandOptionType,
		name,
		description,
		required,
	};
	if (config?.choices !== undefined) result.choices = config.choices;
	if (config?.minValue !== undefined) result.min_value = config.minValue;
	if (config?.maxValue !== undefined) result.max_value = config.maxValue;
	return result;
}

export function attachmentOption(
	name: string,
	description: string,
	required = false,
): ApplicationCommandOption {
	return {
		type: 11 as ApplicationCommandOptionType,
		name,
		description,
		required,
	};
}

export function subcommand(
	name: string,
	description: string,
	options?: ApplicationCommandOption[],
): ApplicationCommandOption {
	const result: ApplicationCommandOption = {
		type: 1 as ApplicationCommandOptionType,
		name,
		description,
	};
	if (options !== undefined) result.options = options;
	return result;
}

export function subcommandGroup(
	name: string,
	description: string,
	subcommands: ApplicationCommandOption[],
): ApplicationCommandOption {
	return {
		type: 2 as ApplicationCommandOptionType,
		name,
		description,
		options: subcommands,
	};
}

// Component builders (Components V2 format - Discord API v10)

export function container(
	components: APIMessageComponent[],
	config?: {
		accentColor?: number | null;
		spoiler?: boolean;
	},
): APIMessageComponent {
	const result: APIMessageComponent = {
		type: ComponentType.Container,
		components,
	};
	if (config?.accentColor !== undefined) {
		result.accent_color = config.accentColor;
	}
	if (config?.spoiler !== undefined) {
		result.spoiler = config.spoiler;
	}
	return result;
}

export function section(
	components: APIMessageComponent[],
	accessory: APIMessageComponent,
): APIMessageComponent {
	return {
		type: ComponentType.Section,
		components,
		accessory,
	};
}

export function textDisplay(content: string): APIMessageComponent {
	return {
		type: ComponentType.TextDisplay,
		content,
	};
}

export function thumbnail(
	url: string,
	config?: {
		description?: string | null;
		spoiler?: boolean;
		size?: number;
	},
): APIMessageComponent {
	const result: APIMessageComponent = {
		type: ComponentType.Thumbnail,
		media: { url },
	};
	if (config?.description !== undefined) {
		result.description = config.description;
	}
	if (config?.spoiler !== undefined) {
		result.spoiler = config.spoiler;
	}
	if (config?.size !== undefined) {
		result.size = config.size;
	}
	return result;
}

export function mediaGallery(
	items: APIMediaGalleryItem[],
): APIMessageComponent {
	return {
		type: ComponentType.MediaGallery,
		items,
	};
}

export function separator(divider = true, spacing = 1): APIMessageComponent {
	return {
		type: ComponentType.Separator,
		divider,
		spacing,
	};
}

export function button(
	customId: string,
	label: string,
	config?: {
		style?: number; // 1=Primary, 2=Secondary, 3=Success, 4=Danger
		emoji?: { id?: string; name?: string; animated?: boolean };
		disabled?: boolean;
	},
): APIMessageComponent {
	const result: APIMessageComponent = {
		type: ComponentType.Button,
		style: config?.style ?? 1,
		label,
		custom_id: customId,
	};
	if (config?.emoji !== undefined) result.emoji = config.emoji;
	if (config?.disabled !== undefined) result.disabled = config.disabled;
	return result;
}

export function linkButton(
	url: string,
	label: string,
	config?: {
		emoji?: { id?: string; name?: string; animated?: boolean };
		disabled?: boolean;
	},
): APIMessageComponent {
	const result: APIMessageComponent = {
		type: ComponentType.Button,
		style: 5,
		label,
		url,
	};
	if (config?.emoji !== undefined) result.emoji = config.emoji;
	if (config?.disabled !== undefined) result.disabled = config.disabled;
	return result;
}

type SelectConfig = {
	placeholder?: string;
	minValues?: number;
	maxValues?: number;
	disabled?: boolean;
	channelTypes?: number[];
};

function applySelectConfig(
	target: APIMessageComponent,
	config?: SelectConfig,
): APIMessageComponent {
	if (config?.placeholder !== undefined)
		target.placeholder = config.placeholder;
	if (config?.minValues !== undefined) target.min_values = config.minValues;
	if (config?.maxValues !== undefined) target.max_values = config.maxValues;
	if (config?.disabled !== undefined) target.disabled = config.disabled;
	if (config?.channelTypes !== undefined) {
		target.channel_types = config.channelTypes;
	}
	return target;
}

export function stringSelectMenu(
	customId: string,
	options: {
		label: string;
		value: string;
		description?: string;
		emoji?: { id?: string; name?: string; animated?: boolean };
		default?: boolean;
	}[],
	config?: {
		placeholder?: string;
		minValues?: number;
		maxValues?: number;
		disabled?: boolean;
	},
): APIMessageComponent {
	return applySelectConfig(
		{
			type: ComponentType.StringSelect,
			custom_id: customId,
			options,
		},
		config,
	);
}

export function userSelectMenu(
	customId: string,
	config?: {
		placeholder?: string;
		minValues?: number;
		maxValues?: number;
		disabled?: boolean;
	},
): APIMessageComponent {
	return applySelectConfig(
		{
			type: ComponentType.UserSelect,
			custom_id: customId,
		},
		config,
	);
}

export function roleSelectMenu(
	customId: string,
	config?: {
		placeholder?: string;
		minValues?: number;
		maxValues?: number;
		disabled?: boolean;
	},
): APIMessageComponent {
	return applySelectConfig(
		{
			type: ComponentType.RoleSelect,
			custom_id: customId,
		},
		config,
	);
}

export function mentionableSelectMenu(
	customId: string,
	config?: {
		placeholder?: string;
		minValues?: number;
		maxValues?: number;
		disabled?: boolean;
	},
): APIMessageComponent {
	return applySelectConfig(
		{
			type: ComponentType.MentionableSelect,
			custom_id: customId,
		},
		config,
	);
}

export function channelSelectMenu(
	customId: string,
	config?: {
		placeholder?: string;
		minValues?: number;
		maxValues?: number;
		disabled?: boolean;
		channelTypes?: number[];
	},
): APIMessageComponent {
	return applySelectConfig(
		{
			type: ComponentType.ChannelSelect,
			custom_id: customId,
		},
		config,
	);
}

export function actionRow(
	components: APIMessageComponent[],
): APIMessageComponent {
	return {
		type: 1,
		components,
	};
}
