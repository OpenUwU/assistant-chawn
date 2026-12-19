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
import { nonEmptyText, truncate } from "./utils.js";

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

	if (style === ButtonStyle.Link) {
		return linkButton(config?.url ?? customId, label, {
			emoji: config?.emoji,
			disabled: config?.disabled,
		});
	}
	if (style === ButtonStyle.Premium) {
		return {
			type: ComponentType.Button,
			style: ButtonStyle.Premium,
			sku_id: config?.skuId ?? customId,
			disabled: config?.disabled ?? false,
		};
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
		custom_id: truncate(customId, 100),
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

	return {
		type: ComponentType.Button,
		style: ButtonStyle.Link,
		url: truncate(url, 512),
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
	if (config?.minValues !== undefined) {
		base.min_values = Math.max(
			0,
			Math.min(maxCap, Math.trunc(config.minValues)),
		);
	}
	if (config?.maxValues !== undefined) {
		const minV = base.min_values ?? 1;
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
		let val = truncate(opt.value || `option_${idx}`, 100);
		if (seenValues.has(val)) {
			const suffix = `_${idx}`;
			val = `${truncate(val, 100 - suffix.length)}${suffix}`;
		}
		seenValues.add(val);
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

	const maxCap = Math.max(1, mapped.length);
	return applySelectConfig(
		{
			type: ComponentType.StringSelect,
			custom_id: truncate(customId, 100),
			options: mapped,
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
	return {
		type: ComponentType.ActionRow,
		components: singleItem ? [singleItem] : components.slice(0, 5),
	};
}
