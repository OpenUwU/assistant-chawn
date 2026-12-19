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
	MenuActionItemStyle,
	ThumbnailSize,
	type ApplicationCommandOption,
	type ApplicationCommandOptionType,
	type ApplicationCommandType,
	type APICollapsibleItem,
	type APIMediaGalleryItem,
	type APIMessageComponent,
	type APIOverflowMenuGroup,
	type RESTPostAPIApplicationCommandsJSONBody,
} from "./types.js";

const commandPaths = new WeakMap<
	RESTPostAPIApplicationCommandsJSONBody,
	string[]
>();

function truncate(str: string, max: number): string {
	if (str.length <= max) return str;
	if (max <= 3) return str.slice(0, max);
	return `${str.slice(0, max - 3)}...`;
}

function nonEmptyText(str: string, max: number, fallback = "\u200b"): string {
	if (!str) return fallback;
	return truncate(str, max);
}

function clampCommandName(name: string, lowercase = true): string {
	const normalized = lowercase ? name.toLowerCase() : name;
	return normalized.slice(0, 32);
}

function clampChoices<T extends { name: string; value: string | number }>(
	choices: T[],
): T[] {
	return choices.slice(0, 25).map((choice) => ({
		...choice,
		name: nonEmptyText(
			choice.name,
			100,
			String(choice.value).slice(0, 100) || "-",
		),
		value:
			typeof choice.value === "string"
				? choice.value.slice(0, 100)
				: choice.value,
	}));
}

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
 * Defaults to UserInstall only across Guild, BotDM, and PrivateChannel contexts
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

	const cmdType = config?.type ?? 1;
	const isChatInput = cmdType === 1;

	const result: RESTPostAPIApplicationCommandsJSONBody = {
		name: clampCommandName(leafName, isChatInput),
		description: isChatInput
			? nonEmptyText(description, 100, "-")
			: description.slice(0, 100),
		type: cmdType,
		integration_types: config?.integrationTypes ?? [
			ApplicationIntegrationType.UserInstall,
		],
		contexts: config?.contexts ?? [
			InteractionContextType.Guild,
			InteractionContextType.BotDM,
			InteractionContextType.PrivateChannel,
		],
	};
	if (options !== undefined) result.options = options.slice(0, 25);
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
		name: clampCommandName(name),
		description: nonEmptyText(description, 100, "-"),
		required,
	};
	if (config?.autocomplete !== undefined)
		result.autocomplete = config.autocomplete;
	if (config?.choices !== undefined)
		result.choices = clampChoices(config.choices);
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
		name: clampCommandName(name),
		description: nonEmptyText(description, 100, "-"),
		required,
	};
	if (config?.choices !== undefined)
		result.choices = clampChoices(config.choices);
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
		name: clampCommandName(name),
		description: nonEmptyText(description, 100, "-"),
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
		name: clampCommandName(name),
		description: nonEmptyText(description, 100, "-"),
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
		name: clampCommandName(name),
		description: nonEmptyText(description, 100, "-"),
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
		name: clampCommandName(name),
		description: nonEmptyText(description, 100, "-"),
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
		name: clampCommandName(name),
		description: nonEmptyText(description, 100, "-"),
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
		name: clampCommandName(name),
		description: nonEmptyText(description, 100, "-"),
		required,
	};
	if (config?.choices !== undefined)
		result.choices = clampChoices(config.choices);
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
		name: clampCommandName(name),
		description: nonEmptyText(description, 100, "-"),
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
		name: clampCommandName(name),
		description: nonEmptyText(description, 100, "-"),
	};
	if (options !== undefined) result.options = options.slice(0, 25);
	return result;
}

export function subcommandGroup(
	name: string,
	description: string,
	subcommands: ApplicationCommandOption[],
): ApplicationCommandOption {
	return {
		type: 2 as ApplicationCommandOptionType,
		name: clampCommandName(name),
		description: nonEmptyText(description, 100, "-"),
		options: subcommands.slice(0, 25),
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
		components: components.slice(0, 3),
		accessory,
	};
}

export function textDisplay(content: string): APIMessageComponent {
	return {
		type: ComponentType.TextDisplay,
		content: nonEmptyText(content, 4000),
	};
}

export function thumbnail(
	url: string,
	config?: {
		description?: string | null;
		spoiler?: boolean;
		size?: ThumbnailSize | number;
	},
): APIMessageComponent {
	const result: APIMessageComponent = {
		type: ComponentType.Thumbnail,
		media: { url: url.slice(0, 2048) },
	};
	if (config?.description !== undefined) {
		if (config.description === null) {
			result.description = null;
		} else if (config.description.length > 0) {
			result.description = truncate(config.description, 1024);
		}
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
		items: items.slice(0, 10).map((item) => {
			if (typeof item.description === "string") {
				return item.description.length > 0
					? { ...item, description: truncate(item.description, 1024) }
					: { ...item, description: undefined };
			}
			return item;
		}),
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
	const resolvedLabel = config?.emoji
		? label
			? truncate(label, 80)
			: undefined
		: nonEmptyText(label, 80);

	const result: APIMessageComponent = {
		type: ComponentType.Button,
		style: config?.style ?? 1,
		custom_id: customId.slice(0, 100),
	};
	if (resolvedLabel !== undefined) result.label = resolvedLabel;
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
	const resolvedLabel = config?.emoji
		? label
			? truncate(label, 80)
			: undefined
		: nonEmptyText(label, 80);

	const result: APIMessageComponent = {
		type: ComponentType.Button,
		style: 5,
		url: url.slice(0, 512),
	};
	if (resolvedLabel !== undefined) result.label = resolvedLabel;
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
	if (config?.placeholder !== undefined && config.placeholder.length > 0)
		target.placeholder = truncate(config.placeholder, 150);
	if (config?.minValues !== undefined)
		target.min_values = Math.max(0, Math.min(25, config.minValues));
	if (config?.maxValues !== undefined)
		target.max_values = Math.max(1, Math.min(25, config.maxValues));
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
	const sanitizedOptions = options.slice(0, 25).map((opt, idx) => {
		const mapped: {
			label: string;
			value: string;
			description?: string;
			emoji?: { id?: string; name?: string; animated?: boolean };
			default?: boolean;
		} = {
			label: nonEmptyText(opt.label, 100),
			value: (opt.value || String(idx)).slice(0, 100),
		};
		if (opt.description && opt.description.length > 0) {
			mapped.description = truncate(opt.description, 100);
		}
		if (opt.emoji !== undefined) mapped.emoji = opt.emoji;
		if (opt.default !== undefined) mapped.default = opt.default;
		return mapped;
	});

	return applySelectConfig(
		{
			type: ComponentType.StringSelect,
			custom_id: customId.slice(0, 100),
			options: sanitizedOptions,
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
			custom_id: customId.slice(0, 100),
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
			custom_id: customId.slice(0, 100),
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
			custom_id: customId.slice(0, 100),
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
			custom_id: customId.slice(0, 100),
		},
		config,
	);
}

export function actionRow(
	components: APIMessageComponent[],
): APIMessageComponent {
	return {
		type: 1,
		components: components.slice(0, 5),
	};
}

export function collapsible(items: APICollapsibleItem[]): APIMessageComponent {
	return {
		type: ComponentType.Collapsible,
		items: items.slice(0, 10).map((item) => {
			const mapped: APICollapsibleItem = {
				label: nonEmptyText(item.label, 100),
				components: item.components,
			};
			if (item.description && item.description.length > 0) {
				mapped.description = truncate(item.description, 100);
			}
			if (item.expanded !== undefined) {
				mapped.expanded = item.expanded;
			}
			return mapped;
		}),
	};
}

export function menuActionItem(
	label: string,
	config?: {
		customId?: string;
		style?: MenuActionItemStyle | number;
		description?: string;
		url?: string;
		emoji?: { id?: string; name?: string; animated?: boolean };
		disabled?: boolean;
	},
): APIMessageComponent {
	const style = config?.style ?? MenuActionItemStyle.Default;
	const result: APIMessageComponent = {
		type: ComponentType.MenuActionItem,
		label: nonEmptyText(label, 80),
		style,
	};
	if (style === MenuActionItemStyle.Link) {
		if (config?.url) result.url = config.url.slice(0, 512);
	} else if (config?.customId) {
		result.custom_id = config.customId.slice(0, 100);
	}
	if (config?.description && config.description.length > 0) {
		result.description = truncate(config.description, 100);
	}
	if (config?.emoji !== undefined) result.emoji = config.emoji;
	if (config?.disabled !== undefined) result.disabled = config.disabled;
	return result;
}

export function overflowMenu(
	groups: APIOverflowMenuGroup[],
): APIMessageComponent {
	let remainingItems = 8;
	const builtGroups: APIOverflowMenuGroup[] = [];

	for (const group of groups.slice(0, 8)) {
		if (remainingItems <= 0) break;
		const items = group.components.slice(0, remainingItems);
		if (items.length === 0) continue;
		remainingItems -= items.length;

		const mapped: APIOverflowMenuGroup = { components: items };
		if (group.label && group.label.length > 0) {
			mapped.label = truncate(group.label, 80);
		}
		builtGroups.push(mapped);
	}

	return {
		type: ComponentType.OverflowMenu,
		groups: builtGroups,
	};
}

export function labelComponent(
	label: string,
	component: APIMessageComponent,
	description?: string,
): APIMessageComponent {
	const result: APIMessageComponent = {
		type: ComponentType.Label,
		label: nonEmptyText(label, 45),
		component,
	};
	if (description && description.length > 0) {
		result.description = truncate(description, 100);
	}
	return result;
}

export function colorPicker(
	customId: string,
	config?: {
		required?: boolean;
		defaultColor?: number;
	},
): APIMessageComponent {
	const result: APIMessageComponent = {
		type: ComponentType.ColorPicker,
		custom_id: customId.slice(0, 100),
	};
	if (config?.required !== undefined) result.required = config.required;
	if (
		config?.defaultColor !== undefined &&
		Number.isInteger(config.defaultColor) &&
		config.defaultColor >= 0 &&
		config.defaultColor <= 0xffffff
	) {
		result.default = config.defaultColor;
	}
	return result;
}
