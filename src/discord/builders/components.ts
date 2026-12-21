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
import {
	clampFiniteInt,
	nonEmptyText,
	requireFiniteInt,
	requireHttpUrl,
	requireNonEmptyId,
	truncate,
	validateChannelTypes,
} from "./utils.js";
import { validateComponentPayload } from "./validate.js";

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

	if (
		!Number.isInteger(style) ||
		style < ButtonStyle.Primary ||
		style > ButtonStyle.Premium
	) {
		throw new TypeError(
			`button: invalid style ${style}; expected integer 1-6.`,
		);
	}

	if (style === ButtonStyle.Link) {
		const rawUrl = config?.url ?? customId;
		const url = requireHttpUrl(rawUrl, "button");
		return linkButton(url, label, {
			emoji: config?.emoji,
			disabled: config?.disabled,
		});
	}
	if (style === ButtonStyle.Premium) {
		const rawSku = config?.skuId ?? customId;
		if (typeof rawSku !== "string" || !/^\d{1,25}$/.test(rawSku.trim())) {
			throw new TypeError("button: Premium style requires a numeric skuId.");
		}
		const comp: APIMessageComponent = {
			type: ComponentType.Button,
			style: ButtonStyle.Premium,
			sku_id: rawSku.trim(),
			disabled: config?.disabled ?? false,
		};
		validateComponentPayload(comp, "button");
		return comp;
	}

	const trimmedId = requireNonEmptyId(customId, "button");

	const hasEmoji = Boolean(config?.emoji?.id || config?.emoji?.name);
	const resolvedLabel = hasEmoji
		? label
			? truncate(label, 80)
			: undefined
		: nonEmptyText(label, "Button", 80);

	const comp: APIMessageComponent = {
		type: ComponentType.Button,
		style,
		custom_id: trimmedId,
		disabled: config?.disabled ?? false,
		...(resolvedLabel !== undefined ? { label: resolvedLabel } : {}),
		...(hasEmoji ? { emoji: config!.emoji } : {}),
	};
	validateComponentPayload(comp, "button");
	return comp;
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
	const resolvedUrl = requireHttpUrl(url, "linkButton");

	const comp: APIMessageComponent = {
		type: ComponentType.Button,
		style: ButtonStyle.Link,
		url: resolvedUrl,
		disabled: config?.disabled ?? false,
		...(resolvedLabel !== undefined ? { label: resolvedLabel } : {}),
		...(hasEmoji ? { emoji: config!.emoji } : {}),
	};
	validateComponentPayload(comp, "linkButton");
	return comp;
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
	config: SelectConfig | undefined,
	maxCap = 25,
	defaultTypes: string[] = [],
): APIMessageComponent {
	if (config?.placeholder !== undefined) {
		if (typeof config.placeholder !== "string") {
			throw new TypeError("select menu: placeholder must be a string.");
		}
		base.placeholder = truncate(config.placeholder, 150);
	}
	const minFloor = config?.required === false ? 0 : 1;
	if (config?.minValues !== undefined) {
		base.min_values = clampFiniteInt(
			config.minValues,
			minFloor,
			maxCap,
			"select menu: minValues",
		);
	}
	if (config?.maxValues !== undefined) {
		const minV = Math.max(1, base.min_values ?? 1);
		const maxV = requireFiniteInt(config.maxValues, "select menu: maxValues");
		if (maxV < minV) {
			throw new RangeError(
				`select menu: maxValues (${maxV}) must be >= minValues (${minV}).`,
			);
		}
		base.max_values = clampFiniteInt(
			maxV,
			minV,
			maxCap,
			"select menu: maxValues",
		);
	} else if (base.min_values !== undefined && base.min_values > 1) {
		base.max_values = base.min_values;
	}
	if (config?.disabled !== undefined) base.disabled = config.disabled;
	if (config?.required !== undefined) base.required = config.required;
	if (config?.defaultValues !== undefined) {
		if (defaultTypes.length === 0) {
			throw new TypeError("string select menus do not support defaultValues.");
		}
		if (!Array.isArray(config.defaultValues)) {
			throw new TypeError("select menu: defaultValues must be an array.");
		}
		if (config.defaultValues.length > maxCap) {
			throw new RangeError(
				`select menu: defaultValues supports at most ${maxCap} entries.`,
			);
		}
		const effMin = base.min_values ?? minFloor;
		const effMax = base.max_values ?? maxCap;
		if (config.defaultValues.length > effMax) {
			throw new RangeError(
				`select menu: defaultValues count (${config.defaultValues.length}) exceeds maxValues (${effMax}).`,
			);
		}
		if (
			config.defaultValues.length > 0 &&
			config.defaultValues.length < effMin
		) {
			throw new RangeError(
				`select menu: defaultValues count (${config.defaultValues.length}) is below minValues (${effMin}).`,
			);
		}
		const seen = new Set<string>();
		base.default_values = config.defaultValues.map((entry) => {
			if (!entry || typeof entry !== "object") {
				throw new TypeError(
					"select menu: defaultValues entries must be objects.",
				);
			}
			if (typeof entry.id !== "string" || !/^\d{1,25}$/.test(entry.id.trim())) {
				throw new TypeError(
					"select menu: defaultValues entries require a numeric snowflake id.",
				);
			}
			if (
				typeof entry.type !== "string" ||
				!defaultTypes.includes(entry.type)
			) {
				throw new TypeError(
					`select menu: invalid defaultValues type "${String(entry.type)}".`,
				);
			}
			const id = entry.id.trim();
			const key = `${entry.type}:${id}`;
			if (seen.has(key)) {
				throw new RangeError(
					`select menu: duplicate defaultValues entry ${key}.`,
				);
			}
			seen.add(key);
			return { id, type: entry.type as APISelectDefaultValue["type"] };
		});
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
	if (!Array.isArray(options)) {
		throw new TypeError("stringSelectMenu: options must be an array.");
	}
	if (options.length < 1 || options.length > 25) {
		throw new RangeError(
			`stringSelectMenu: options must contain 1-25 entries (got ${options.length}).`,
		);
	}
	const seenValues = new Set<string>();
	const mapped = options.map((opt, idx) => {
		if (!opt || typeof opt !== "object") {
			throw new TypeError(
				`stringSelectMenu: option at index ${idx} must be an object.`,
			);
		}
		if (typeof opt.label !== "string" || !opt.label.trim()) {
			throw new TypeError(
				`stringSelectMenu: option at index ${idx} label must be a non-empty string.`,
			);
		}
		if (typeof opt.value !== "string" || opt.value.length === 0) {
			throw new TypeError(
				`stringSelectMenu: option at index ${idx} value must be a non-empty string.`,
			);
		}
		if (opt.label.length > 100) {
			throw new RangeError(
				`stringSelectMenu: option at index ${idx} label must be at most 100 characters.`,
			);
		}
		if (opt.value.length > 100) {
			throw new RangeError(
				`stringSelectMenu: option at index ${idx} value must be at most 100 characters.`,
			);
		}
		if (seenValues.has(opt.value)) {
			throw new RangeError(
				`stringSelectMenu: duplicate option value "${opt.value}".`,
			);
		}
		seenValues.add(opt.value);
		if (opt.description !== undefined && typeof opt.description !== "string") {
			throw new TypeError(
				`stringSelectMenu: option at index ${idx} description must be a string.`,
			);
		}
		if (opt.default !== undefined && typeof opt.default !== "boolean") {
			throw new TypeError(
				`stringSelectMenu: option at index ${idx} default must be a boolean.`,
			);
		}
		if (opt.description !== undefined && opt.description.length > 100) {
			throw new RangeError(
				`stringSelectMenu: option at index ${idx} description must be at most 100 characters.`,
			);
		}
		return {
			label: opt.label,
			value: opt.value,
			...(opt.description !== undefined
				? { description: opt.description }
				: {}),
			...(opt.emoji !== undefined ? { emoji: opt.emoji } : {}),
			...(opt.default !== undefined ? { default: opt.default } : {}),
		};
	});
	const comp = applySelectConfig(
		{
			type: ComponentType.StringSelect,
			custom_id: requireNonEmptyId(customId, "stringSelectMenu"),
			options: mapped,
		},
		config,
		mapped.length,
	);
	const defaults = mapped.filter((o) => o.default === true).length;
	const maxV = comp.max_values ?? mapped.length;
	const minV = comp.min_values ?? 1;
	if (defaults > maxV) {
		throw new RangeError(
			`stringSelectMenu: ${defaults} default options exceed maxValues (${maxV}).`,
		);
	}
	if (defaults > 0 && defaults < minV) {
		throw new RangeError(
			`stringSelectMenu: ${defaults} default options are below minValues (${minV}).`,
		);
	}
	validateComponentPayload(comp, "stringSelectMenu");
	return comp;
}

export function userSelectMenu(
	customId: string,
	config?: SelectConfig,
): APIMessageComponent {
	const comp = applySelectConfig(
		{
			type: ComponentType.UserSelect,
			custom_id: requireNonEmptyId(customId, "userSelectMenu"),
		},
		config,
		25,
		["user"],
	);
	validateComponentPayload(comp, "userSelectMenu");
	return comp;
}

export function roleSelectMenu(
	customId: string,
	config?: SelectConfig,
): APIMessageComponent {
	const comp = applySelectConfig(
		{
			type: ComponentType.RoleSelect,
			custom_id: requireNonEmptyId(customId, "roleSelectMenu"),
		},
		config,
		25,
		["role"],
	);
	validateComponentPayload(comp, "roleSelectMenu");
	return comp;
}

export function mentionableSelectMenu(
	customId: string,
	config?: SelectConfig,
): APIMessageComponent {
	const comp = applySelectConfig(
		{
			type: ComponentType.MentionableSelect,
			custom_id: requireNonEmptyId(customId, "mentionableSelectMenu"),
		},
		config,
		25,
		["user", "role"],
	);
	validateComponentPayload(comp, "mentionableSelectMenu");
	return comp;
}

export function channelSelectMenu(
	customId: string,
	config?: SelectConfig & { channelTypes?: number[] },
): APIMessageComponent {
	const comp = applySelectConfig(
		{
			type: ComponentType.ChannelSelect,
			custom_id: requireNonEmptyId(customId, "channelSelectMenu"),
		},
		config,
		25,
		["channel"],
	);
	if (config?.channelTypes !== undefined) {
		comp.channel_types = validateChannelTypes(
			config.channelTypes,
			"channelSelectMenu: channelTypes",
		);
	}
	validateComponentPayload(comp, "channelSelectMenu");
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
	if (!Array.isArray(components)) {
		throw new TypeError("actionRow: components must be an array.");
	}
	if (components.length < 1 || components.length > 5) {
		throw new RangeError(
			`actionRow: must contain 1-5 components (got ${components.length}).`,
		);
	}
	const singleItem = components.find((c) => SINGLE_ITEM_ROW_TYPES.has(c.type));
	if (singleItem && components.length > 1) {
		throw new TypeError(
			`actionRow: component type ${singleItem.type} must be alone in its row.`,
		);
	}
	const row: APIMessageComponent = {
		type: ComponentType.ActionRow,
		components,
	};
	validateComponentPayload(row, "actionRow");
	return row;
}
