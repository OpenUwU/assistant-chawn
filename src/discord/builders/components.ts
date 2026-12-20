/**
 * Credits: The OpenUwU Project
 * Author:  @bre4d777 and collaborators
 * Project: Assistant Chawn
 * github.com/openUwU/assistant-chawn
 */

import {
	ButtonStyle,
	ComponentType,
	type APIMessageComponent,
	type APISelectDefaultValue,
} from "../types/components.js";
import { nonEmptyText, safeUrl, truncate, uniqueOptionValue } from "./utils.js";

const DEFAULT_LINK = "https://discord.com";

export interface ButtonConfig {
	style?: number;
	emoji?: { id?: string; name?: string; animated?: boolean };
	disabled?: boolean;
	url?: string;
	skuId?: string;
}

export function button(
	customId: string,
	label: string,
	styleOrConfig: number | ButtonConfig = ButtonStyle.Primary,
	configArg?: ButtonConfig,
): APIMessageComponent {
	const config = typeof styleOrConfig === "object" ? styleOrConfig : configArg;
	const style =
		typeof styleOrConfig === "number"
			? styleOrConfig
			: (styleOrConfig.style ?? ButtonStyle.Primary);

	if (style < ButtonStyle.Primary || style > ButtonStyle.Premium) {
		throw new TypeError(`button: invalid style ${style}; expected 1-6.`);
	}

	if (style === ButtonStyle.Link) {
		const rawUrl = config?.url ?? customId;
		const url = safeUrl(rawUrl, DEFAULT_LINK);
		if (url !== rawUrl.trim()) {
			console.warn(
				`button: link button URL "${truncate(rawUrl, 80)}" is not a valid http(s) URL; using ${DEFAULT_LINK}.`,
			);
		}
		return linkButton(url, label, {
			emoji: config?.emoji,
			disabled: config?.disabled,
		});
	}
	if (style === ButtonStyle.Premium) {
		const skuId = (config?.skuId ?? customId).trim();
		if (!skuId) {
			throw new TypeError("button: Premium style requires a skuId.");
		}
		return {
			type: ComponentType.Button,
			style: ButtonStyle.Premium,
			sku_id: skuId,
			disabled: config?.disabled ?? false,
		};
	}

	const trimmedId = customId.trim();
	if (!trimmedId) {
		throw new TypeError("button: customId must be a non-empty string.");
	}

	const hasEmoji = Boolean(config?.emoji?.id || config?.emoji?.name);
	const resolvedLabel = hasEmoji
		? label
			? truncate(label, 80)
			: undefined
		: nonEmptyText(label, "Button", 80);

	return {
		type: ComponentType.Button,
		style,
		custom_id: truncate(trimmedId, 100),
		disabled: config?.disabled ?? false,
		...(resolvedLabel !== undefined ? { label: resolvedLabel } : {}),
		...(hasEmoji ? { emoji: config!.emoji } : {}),
	};
}

export function linkButton(
	url: string,
	label: string,
	config?: {
		emoji?: { id?: string; name?: string; animated?: boolean };
		disabled?: boolean;
	},
): APIMessageComponent {
	const hasEmoji = Boolean(config?.emoji?.id || config?.emoji?.name);
	const resolvedLabel = hasEmoji
		? label
			? truncate(label, 80)
			: undefined
		: nonEmptyText(label, "Open", 80);
	const resolvedUrl = safeUrl(url, DEFAULT_LINK);
	if (resolvedUrl !== url.trim()) {
		console.warn(
			`linkButton: URL "${truncate(url, 80)}" is not a valid http(s) URL; using ${DEFAULT_LINK}.`,
		);
	}

	return {
		type: ComponentType.Button,
		style: ButtonStyle.Link,
		url: resolvedUrl,
		disabled: config?.disabled ?? false,
		...(resolvedLabel !== undefined ? { label: resolvedLabel } : {}),
		...(hasEmoji ? { emoji: config!.emoji } : {}),
	};
}

interface SelectConfig {
	placeholder?: string;
	minValues?: number;
	maxValues?: number;
	disabled?: boolean;
	required?: boolean;
	defaultValues?: APISelectDefaultValue[];
}

function applySelectConfig(
	base: APIMessageComponent,
	config?: SelectConfig,
	maxCap = 25,
): APIMessageComponent {
	if (config?.placeholder !== undefined) {
		base.placeholder = truncate(config.placeholder, 150);
	}
	const minFloor = config?.required === false ? 0 : 1;
	if (config?.minValues !== undefined) {
		base.min_values = Math.max(
			minFloor,
			Math.min(maxCap, Math.trunc(config.minValues)),
		);
	}
	if (config?.maxValues !== undefined) {
		const minV = Math.max(1, base.min_values ?? 1);
		base.max_values = Math.max(
			minV,
			Math.min(maxCap, Math.trunc(config.maxValues)),
		);
	} else if (base.min_values !== undefined && base.min_values > 1) {
		base.max_values = base.min_values;
	}
	if (config?.disabled !== undefined) base.disabled = config.disabled;
	if (config?.required !== undefined) base.required = config.required;
	if (config?.defaultValues !== undefined) {
		base.default_values = config.defaultValues.slice(0, maxCap);
	}
	return base;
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
	config?: Omit<SelectConfig, "defaultValues">,
): APIMessageComponent {
	const seenValues = new Set<string>();
	const mapped = options.slice(0, 25).map((opt, idx) => {
		const val = uniqueOptionValue(opt.value, seenValues, idx);
		return {
			label: nonEmptyText(opt.label, `Option ${idx + 1}`, 100),
			value: val,
			...(opt.description !== undefined
				? { description: truncate(opt.description, 100) }
				: {}),
			...(opt.emoji !== undefined ? { emoji: opt.emoji } : {}),
			...(opt.default !== undefined ? { default: opt.default } : {}),
		};
	});

	// A string select needs at least one option; Discord rejects an empty list.
	const finalOptions =
		mapped.length > 0
			? mapped
			: [{ label: "No options", value: "no_options", default: false }];
	if (mapped.length === 0) {
		console.warn(
			`stringSelectMenu: "${truncate(customId, 100)}" has no options; added a placeholder option.`,
		);
	}
	const maxCap = finalOptions.length;
	return applySelectConfig(
		{
			type: ComponentType.StringSelect,
			custom_id: truncate(customId, 100),
			options: finalOptions,
		},
		config,
		maxCap,
	);
}

export function userSelectMenu(
	customId: string,
	config?: SelectConfig,
): APIMessageComponent {
	return applySelectConfig(
		{
			type: ComponentType.UserSelect,
			custom_id: truncate(customId, 100),
		},
		config,
	);
}

export function roleSelectMenu(
	customId: string,
	config?: SelectConfig,
): APIMessageComponent {
	return applySelectConfig(
		{
			type: ComponentType.RoleSelect,
			custom_id: truncate(customId, 100),
		},
		config,
	);
}

export function mentionableSelectMenu(
	customId: string,
	config?: SelectConfig,
): APIMessageComponent {
	return applySelectConfig(
		{
			type: ComponentType.MentionableSelect,
			custom_id: truncate(customId, 100),
		},
		config,
	);
}

export function channelSelectMenu(
	customId: string,
	config?: SelectConfig & { channelTypes?: number[] },
): APIMessageComponent {
	const comp = applySelectConfig(
		{
			type: ComponentType.ChannelSelect,
			custom_id: truncate(customId, 100),
		},
		config,
	);
	if (config?.channelTypes) comp.channel_types = config.channelTypes;
	return comp;
}

const SINGLE_ITEM_ROW_TYPES = new Set<number>([
	ComponentType.StringSelect,
	ComponentType.TextInput,
	ComponentType.UserSelect,
	ComponentType.RoleSelect,
	ComponentType.MentionableSelect,
	ComponentType.ChannelSelect,
]);

export function actionRow(
	components: APIMessageComponent[],
): APIMessageComponent {
	const singleItem = components.find((c) => SINGLE_ITEM_ROW_TYPES.has(c.type));
	if (singleItem) {
		if (components.length > 1) {
			console.warn(
				`actionRow: a component of type ${singleItem.type} must be alone in its row; dropped ${components.length - 1} other component(s).`,
			);
		}
		return { type: ComponentType.ActionRow, components: [singleItem] };
	}
	if (components.length === 0) {
		throw new TypeError("actionRow: must contain at least 1 component.");
	}
	return {
		type: ComponentType.ActionRow,
		components: components.slice(0, 5),
	};
}
