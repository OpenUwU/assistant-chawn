/**
 * Credits: The OpenUwU Project
 * Author:  @bre4d777 and collaborators
 * Project: Assistant Chawn
 * github.com/openUwU/assistant-chawn
 */

import {
	ButtonStyle,
	ComponentType,
	MenuActionItemStyle,
	SeparatorSpacingSize,
	TextInputStyle,
	type APIMessageComponent,
} from "../types/components.js";
import type { APIModalInteractionResponseCallbackData } from "../types/interactions.js";
import {
	requireFiniteInt,
	requireHttpUrl,
	requireMediaUrl,
	requireNonEmptyId,
	validateChannelTypes,
	validateFileTypes,
} from "./utils.js";

const SELECT_TYPES = new Set<number>([
	ComponentType.StringSelect,
	ComponentType.UserSelect,
	ComponentType.RoleSelect,
	ComponentType.MentionableSelect,
	ComponentType.ChannelSelect,
]);

const INTERACTION_TYPES = new Set<number>([
	ComponentType.Button,
	ComponentType.StringSelect,
	ComponentType.UserSelect,
	ComponentType.RoleSelect,
	ComponentType.MentionableSelect,
	ComponentType.ChannelSelect,
	ComponentType.TextInput,
	ComponentType.FileUpload,
	ComponentType.RadioGroup,
	ComponentType.CheckboxGroup,
	ComponentType.Checkbox,
	ComponentType.ColorPicker,
	ComponentType.OverflowMenu,
]);

const LABEL_CHILD_TYPES = new Set<number>([
	ComponentType.TextInput,
	ComponentType.StringSelect,
	ComponentType.UserSelect,
	ComponentType.RoleSelect,
	ComponentType.MentionableSelect,
	ComponentType.ChannelSelect,
	ComponentType.FileUpload,
	ComponentType.RadioGroup,
	ComponentType.CheckboxGroup,
	ComponentType.Checkbox,
	ComponentType.ColorPicker,
]);

const COLLAPSIBLE_CHILD_TYPES = new Set<number>([
	ComponentType.ActionRow,
	ComponentType.Section,
	ComponentType.TextDisplay,
	ComponentType.MediaGallery,
	ComponentType.File,
	ComponentType.Separator,
]);

const CONTAINER_CHILD_TYPES = new Set<number>([
	ComponentType.ActionRow,
	ComponentType.TextDisplay,
	ComponentType.Section,
	ComponentType.MediaGallery,
	ComponentType.Separator,
	ComponentType.File,
	ComponentType.Collapsible,
]);

const SECTION_ACCESSORY_TYPES = new Set<number>([
	ComponentType.Button,
	ComponentType.Thumbnail,
	ComponentType.OverflowMenu,
]);

function assertString(
	value: unknown,
	label: string,
	options: { max?: number; allowEmpty?: boolean; required?: boolean } = {},
): void {
	if (value === undefined || value === null) {
		if (options.required) {
			throw new TypeError(`${label} must be a string.`);
		}
		return;
	}
	if (typeof value !== "string") {
		throw new TypeError(`${label} must be a string.`);
	}
	if (!options.allowEmpty && value.trim().length === 0) {
		throw new TypeError(`${label} must be a non-empty string.`);
	}
	if (options.max !== undefined && value.length > options.max) {
		throw new RangeError(`${label} must be at most ${options.max} characters.`);
	}
}

function assertBoolean(value: unknown, label: string): void {
	if (value !== undefined && typeof value !== "boolean") {
		throw new TypeError(`${label} must be a boolean.`);
	}
}

function assertIntRange(
	value: unknown,
	label: string,
	min: number,
	max: number,
	required = false,
): void {
	if (value === undefined || value === null) {
		if (required) {
			throw new TypeError(`${label} must be an integer.`);
		}
		return;
	}
	const n = requireFiniteInt(value, label);
	if (n < min || n > max) {
		throw new RangeError(`${label} must be between ${min} and ${max}.`);
	}
}

function assertRangeOrder(comp: APIMessageComponent, label: string): void {
	if (
		typeof comp.min_values === "number" &&
		typeof comp.max_values === "number" &&
		comp.min_values > comp.max_values
	) {
		throw new RangeError(
			`${label}: min_values (${comp.min_values}) must be <= max_values (${comp.max_values}).`,
		);
	}
	if (
		typeof comp.min_length === "number" &&
		typeof comp.max_length === "number" &&
		comp.min_length > comp.max_length
	) {
		throw new RangeError(
			`${label}: min_length (${comp.min_length}) must be <= max_length (${comp.max_length}).`,
		);
	}
}

function validateEmoji(emoji: unknown, label: string): void {
	if (emoji === undefined) return;
	if (!emoji || typeof emoji !== "object") {
		throw new TypeError(`${label}.emoji must be an object.`);
	}
	const e = emoji as { id?: unknown; name?: unknown; animated?: unknown };
	assertString(e.id, `${label}.emoji.id`, { max: 25 });
	assertString(e.name, `${label}.emoji.name`, { max: 32 });
	if (!e.id && !e.name) {
		throw new TypeError(`${label}.emoji requires an id or name.`);
	}
	assertBoolean(e.animated, `${label}.emoji.animated`);
}

function validateDefaultValues(
	comp: APIMessageComponent,
	label: string,
	allowedTypes: readonly string[],
): void {
	if (comp.default_values === undefined) return;
	if (allowedTypes.length === 0) {
		throw new TypeError(`${label} does not support default_values.`);
	}
	if (!Array.isArray(comp.default_values)) {
		throw new TypeError(`${label}.default_values must be an array.`);
	}
	const maxValues = comp.max_values ?? 25;
	if (comp.default_values.length > maxValues) {
		throw new RangeError(
			`${label}.default_values length exceeds max_values (${maxValues}).`,
		);
	}
	const seen = new Set<string>();
	for (const entry of comp.default_values) {
		if (!entry || typeof entry !== "object") {
			throw new TypeError(`${label}.default_values entries must be objects.`);
		}
		if (typeof entry.id !== "string" || !/^\d{1,25}$/.test(entry.id)) {
			throw new TypeError(
				`${label}.default_values entries require a numeric snowflake id.`,
			);
		}
		if (typeof entry.type !== "string" || !allowedTypes.includes(entry.type)) {
			throw new TypeError(
				`${label}.default_values has invalid type "${String(entry.type)}".`,
			);
		}
		const key = `${entry.type}:${entry.id}`;
		if (seen.has(key)) {
			throw new RangeError(
				`${label}.default_values has duplicate entry ${key}.`,
			);
		}
		seen.add(key);
	}
}

function validateSelectOptions(comp: APIMessageComponent, label: string): void {
	if (!Array.isArray(comp.options)) {
		throw new TypeError(`${label}.options must be an array.`);
	}
	if (comp.options.length < 1 || comp.options.length > 25) {
		throw new RangeError(
			`${label}.options must contain 1-25 entries (got ${comp.options.length}).`,
		);
	}
	const seen = new Set<string>();
	for (const [index, opt] of comp.options.entries()) {
		if (!opt || typeof opt !== "object") {
			throw new TypeError(`${label}.options[${index}] must be an object.`);
		}
		assertString(opt.label, `${label}.options[${index}].label`, {
			max: 100,
			required: true,
		});
		assertString(opt.value, `${label}.options[${index}].value`, {
			max: 100,
			required: true,
		});
		assertString(opt.description, `${label}.options[${index}].description`, {
			max: 100,
		});
		validateEmoji(opt.emoji, `${label}.options[${index}]`);
		assertBoolean(opt.default, `${label}.options[${index}].default`);
		if (seen.has(opt.value)) {
			throw new RangeError(
				`${label}.options has duplicate value "${opt.value}".`,
			);
		}
		seen.add(opt.value);
	}
}

function validateGroupOptions(
	comp: APIMessageComponent,
	label: string,
	minEntries: number,
	maxEntries: number,
): void {
	if (!Array.isArray(comp.options)) {
		throw new TypeError(`${label}.options must be an array.`);
	}
	if (comp.options.length < minEntries || comp.options.length > maxEntries) {
		throw new RangeError(
			`${label}.options must contain ${minEntries}-${maxEntries} entries.`,
		);
	}
	const seen = new Set<string>();
	for (const [index, opt] of comp.options.entries()) {
		if (!opt || typeof opt !== "object") {
			throw new TypeError(`${label}.options[${index}] must be an object.`);
		}
		assertString(opt.label, `${label}.options[${index}].label`, {
			max: 100,
			required: true,
		});
		assertString(opt.value, `${label}.options[${index}].value`, {
			max: 100,
			required: true,
		});
		assertString(opt.description, `${label}.options[${index}].description`, {
			max: 100,
		});
		assertBoolean(opt.default, `${label}.options[${index}].default`);
		if (seen.has(opt.value)) {
			throw new RangeError(
				`${label}.options has duplicate value "${opt.value}".`,
			);
		}
		seen.add(opt.value);
	}
}

export function validateComponentPayload(
	comp: APIMessageComponent,
	label = "component",
): void {
	if (!comp || typeof comp !== "object") {
		throw new TypeError(`${label} must be an object.`);
	}
	if (typeof comp.type !== "number" || !Number.isInteger(comp.type)) {
		throw new TypeError(`${label}.type must be an integer component type.`);
	}

	switch (comp.type) {
		case ComponentType.ActionRow: {
			if (!Array.isArray(comp.components)) {
				throw new TypeError(`${label}.components must be an array.`);
			}
			if (comp.components.length < 1 || comp.components.length > 5) {
				throw new RangeError(
					`${label}: action row must contain 1-5 components.`,
				);
			}
			if (
				comp.components.some(
					(c) => SELECT_TYPES.has(c.type) || c.type === ComponentType.TextInput,
				) &&
				comp.components.length > 1
			) {
				throw new TypeError(
					`${label}: select/text input components must be alone in an action row.`,
				);
			}
			for (const [index, child] of comp.components.entries()) {
				if (!INTERACTION_TYPES.has(child.type)) {
					throw new TypeError(
						`${label}.components[${index}]: type ${String(child.type)} is not allowed in an action row.`,
					);
				}
				validateComponentPayload(child, `${label}.components[${index}]`);
			}
			return;
		}
		case ComponentType.Button: {
			assertIntRange(
				comp.style,
				`${label}.style`,
				ButtonStyle.Primary,
				ButtonStyle.Premium,
				true,
			);
			if (comp.style === ButtonStyle.Link) {
				requireHttpUrl(comp.url, `${label}.url`);
				if (comp.custom_id !== undefined) {
					throw new TypeError(`${label}: link buttons cannot have custom_id.`);
				}
			} else if (comp.style === ButtonStyle.Premium) {
				if (typeof comp.sku_id !== "string" || !comp.sku_id.trim()) {
					throw new TypeError(`${label}: premium button requires sku_id.`);
				}
				if (comp.custom_id !== undefined) {
					throw new TypeError(
						`${label}: premium buttons cannot have custom_id.`,
					);
				}
			} else {
				requireNonEmptyId(comp.custom_id, label);
				if (comp.url !== undefined) {
					throw new TypeError(`${label}: non-link buttons cannot have url.`);
				}
				assertString(comp.label, `${label}.label`, { max: 80 });
				validateEmoji(comp.emoji, label);
			}
			assertBoolean(comp.disabled, `${label}.disabled`);
			return;
		}
		case ComponentType.StringSelect:
		case ComponentType.UserSelect:
		case ComponentType.RoleSelect:
		case ComponentType.MentionableSelect:
		case ComponentType.ChannelSelect: {
			requireNonEmptyId(comp.custom_id, label);
			assertRangeOrder(comp, label);
			if (comp.min_values !== undefined) {
				assertIntRange(comp.min_values, `${label}.min_values`, 0, 25);
			}
			if (comp.max_values !== undefined) {
				assertIntRange(comp.max_values, `${label}.max_values`, 1, 25);
			}
			assertString(comp.placeholder, `${label}.placeholder`, { max: 150 });
			assertBoolean(comp.disabled, `${label}.disabled`);
			assertBoolean(comp.required, `${label}.required`);
			if (comp.type === ComponentType.StringSelect) {
				validateSelectOptions(comp, label);
				validateDefaultValues(comp, label, []);
			} else {
				const expected: readonly string[] =
					comp.type === ComponentType.UserSelect
						? ["user"]
						: comp.type === ComponentType.RoleSelect
							? ["role"]
							: comp.type === ComponentType.MentionableSelect
								? ["user", "role"]
								: ["channel"];
				validateDefaultValues(comp, label, expected);
			}
			if (comp.channel_types !== undefined) {
				if (comp.type !== ComponentType.ChannelSelect) {
					throw new TypeError(
						`${label}: channel_types only valid on channel selects.`,
					);
				}
				validateChannelTypes(comp.channel_types, `${label}.channel_types`);
			}
			return;
		}
		case ComponentType.TextInput: {
			requireNonEmptyId(comp.custom_id, label);
			assertIntRange(
				comp.style,
				`${label}.style`,
				TextInputStyle.Short,
				TextInputStyle.Paragraph,
				true,
			);
			assertString(comp.value, `${label}.value`, {
				max: 4000,
				allowEmpty: true,
			});
			assertString(comp.placeholder, `${label}.placeholder`, {
				max: 100,
				allowEmpty: true,
			});
			assertRangeOrder(comp, label);
			if (comp.min_length !== undefined) {
				assertIntRange(comp.min_length, `${label}.min_length`, 0, 4000);
			}
			if (comp.max_length !== undefined) {
				assertIntRange(comp.max_length, `${label}.max_length`, 1, 4000);
			}
			assertBoolean(comp.required, `${label}.required`);
			return;
		}
		case ComponentType.FileUpload: {
			requireNonEmptyId(comp.custom_id, label);
			assertRangeOrder(comp, label);
			if (comp.min_values !== undefined) {
				assertIntRange(comp.min_values, `${label}.min_values`, 0, 10);
			}
			if (comp.max_values !== undefined) {
				assertIntRange(comp.max_values, `${label}.max_values`, 1, 10);
			}
			if (comp.file_types !== undefined) {
				validateFileTypes(comp.file_types, `${label}.file_types`);
			}
			assertBoolean(comp.required, `${label}.required`);
			return;
		}
		case ComponentType.RadioGroup: {
			requireNonEmptyId(comp.custom_id, label);
			validateGroupOptions(comp, label, 2, 10);
			assertBoolean(comp.required, `${label}.required`);
			return;
		}
		case ComponentType.CheckboxGroup: {
			requireNonEmptyId(comp.custom_id, label);
			validateGroupOptions(comp, label, 1, 10);
			assertRangeOrder(comp, label);
			if (comp.min_values !== undefined) {
				assertIntRange(
					comp.min_values,
					`${label}.min_values`,
					0,
					comp.options!.length,
				);
			}
			if (comp.max_values !== undefined) {
				assertIntRange(
					comp.max_values,
					`${label}.max_values`,
					1,
					comp.options!.length,
				);
			}
			assertBoolean(comp.required, `${label}.required`);
			return;
		}
		case ComponentType.Checkbox: {
			requireNonEmptyId(comp.custom_id, label);
			assertBoolean(comp.default, `${label}.default`);
			return;
		}
		case ComponentType.ColorPicker: {
			requireNonEmptyId(comp.custom_id, label);
			if (comp.default !== undefined) {
				assertIntRange(comp.default, `${label}.default`, 0, 0xffffff);
			}
			assertBoolean(comp.required, `${label}.required`);
			return;
		}
		case ComponentType.TextDisplay: {
			assertString(comp.content, `${label}.content`, {
				max: 4000,
				required: true,
			});
			return;
		}
		case ComponentType.Thumbnail: {
			if (!comp.media || typeof comp.media !== "object") {
				throw new TypeError(`${label}.media must be an object.`);
			}
			requireMediaUrl(comp.media.url, `${label}.media.url`);
			if (comp.description !== undefined && comp.description !== null) {
				assertString(comp.description, `${label}.description`, { max: 1024 });
			}
			assertBoolean(comp.spoiler, `${label}.spoiler`);
			if (comp.size !== undefined) {
				assertIntRange(comp.size, `${label}.size`, 0, 4);
			}
			return;
		}
		case ComponentType.Section: {
			if (
				!Array.isArray(comp.components) ||
				comp.components.length < 1 ||
				comp.components.length > 3
			) {
				throw new RangeError(
					`${label}: section must contain 1-3 TextDisplay components.`,
				);
			}
			for (const [index, child] of comp.components.entries()) {
				if (child.type !== ComponentType.TextDisplay) {
					throw new TypeError(
						`${label}.components[${index}]: section children must be TextDisplay.`,
					);
				}
				validateComponentPayload(child, `${label}.components[${index}]`);
			}
			if (
				!comp.accessory ||
				!SECTION_ACCESSORY_TYPES.has(comp.accessory.type)
			) {
				throw new TypeError(
					`${label}.accessory must be Button, Thumbnail, or OverflowMenu.`,
				);
			}
			validateComponentPayload(comp.accessory, `${label}.accessory`);
			return;
		}
		case ComponentType.Container: {
			if (!Array.isArray(comp.components) || comp.components.length < 1) {
				throw new TypeError(
					`${label}: container must contain at least 1 child component.`,
				);
			}
			if (comp.accent_color !== undefined && comp.accent_color !== null) {
				assertIntRange(comp.accent_color, `${label}.accent_color`, 0, 0xffffff);
			}
			assertBoolean(comp.spoiler, `${label}.spoiler`);
			for (const [index, child] of comp.components.entries()) {
				if (!CONTAINER_CHILD_TYPES.has(child?.type)) {
					throw new TypeError(
						`${label}.components[${index}]: invalid container child type ${String(child?.type)}.`,
					);
				}
				validateComponentPayload(child, `${label}.components[${index}]`);
			}
			return;
		}
		case ComponentType.MediaGallery: {
			if (
				!Array.isArray(comp.items) ||
				comp.items.length < 1 ||
				comp.items.length > 10
			) {
				throw new RangeError(
					`${label}: media gallery must contain 1-10 items.`,
				);
			}
			for (const [index, raw] of comp.items.entries()) {
				const item = raw as {
					media?: { url?: unknown };
					description?: unknown;
					spoiler?: unknown;
				};
				if (!item || typeof item !== "object" || !item.media) {
					throw new TypeError(
						`${label}.items[${index}] must be an object with media.`,
					);
				}
				requireMediaUrl(item.media.url, `${label}.items[${index}].media.url`);
				if (item.description !== undefined && item.description !== null) {
					assertString(
						item.description,
						`${label}.items[${index}].description`,
						{ max: 1024 },
					);
				}
				assertBoolean(item.spoiler, `${label}.items[${index}].spoiler`);
			}
			return;
		}
		case ComponentType.File: {
			if (!comp.file || typeof comp.file !== "object") {
				throw new TypeError(`${label}.file must be an object.`);
			}
			if (
				typeof comp.file.url !== "string" ||
				!comp.file.url.startsWith("attachment://") ||
				comp.file.url.length <= "attachment://".length
			) {
				throw new TypeError(
					`${label}.file.url must use attachment://<filename>.`,
				);
			}
			assertBoolean(comp.spoiler, `${label}.spoiler`);
			return;
		}
		case ComponentType.Separator: {
			assertBoolean(comp.divider, `${label}.divider`);
			if (comp.spacing !== undefined) {
				if (
					comp.spacing !== SeparatorSpacingSize.Small &&
					comp.spacing !== SeparatorSpacingSize.Large
				) {
					throw new TypeError(`${label}.spacing must be 1 or 2.`);
				}
			}
			return;
		}
		case ComponentType.Collapsible: {
			if (
				!Array.isArray(comp.items) ||
				comp.items.length < 1 ||
				comp.items.length > 10
			) {
				throw new RangeError(`${label}: collapsible must contain 1-10 items.`);
			}
			for (const [index, raw] of comp.items.entries()) {
				const item = raw as {
					label?: unknown;
					description?: unknown;
					expanded?: unknown;
					components?: unknown;
				};
				if (!item || typeof item !== "object") {
					throw new TypeError(`${label}.items[${index}] must be an object.`);
				}
				assertString(item.label, `${label}.items[${index}].label`, {
					max: 100,
					required: true,
				});
				assertString(item.description, `${label}.items[${index}].description`, {
					max: 100,
				});
				assertBoolean(item.expanded, `${label}.items[${index}].expanded`);
				if (
					!Array.isArray(item.components) ||
					item.components.length < 1 ||
					item.components.length > 10
				) {
					throw new RangeError(
						`${label}.items[${index}].components must contain 1-10 entries.`,
					);
				}
				for (const [childIndex, child] of (
					item.components as APIMessageComponent[]
				).entries()) {
					if (!COLLAPSIBLE_CHILD_TYPES.has(child?.type)) {
						throw new TypeError(
							`${label}.items[${index}].components[${childIndex}]: invalid collapsible child type ${String(child?.type)}.`,
						);
					}
					validateComponentPayload(
						child,
						`${label}.items[${index}].components[${childIndex}]`,
					);
				}
			}
			return;
		}
		case ComponentType.Label: {
			assertString(comp.label, `${label}.label`, { max: 45, required: true });
			assertString(comp.description, `${label}.description`, { max: 100 });
			if (!comp.component || !LABEL_CHILD_TYPES.has(comp.component.type)) {
				throw new TypeError(
					`${label}.component has invalid label child type ${String(comp.component?.type)}.`,
				);
			}
			validateComponentPayload(comp.component, `${label}.component`);
			return;
		}
		case ComponentType.MenuActionItem: {
			assertIntRange(
				comp.style,
				`${label}.style`,
				MenuActionItemStyle.Default,
				MenuActionItemStyle.Link,
				true,
			);
			assertString(comp.label, `${label}.label`, { max: 80, required: true });
			assertString(comp.description, `${label}.description`, { max: 100 });
			validateEmoji(comp.emoji, label);
			assertBoolean(comp.disabled, `${label}.disabled`);
			if (comp.style === MenuActionItemStyle.Link) {
				requireHttpUrl(comp.url, `${label}.url`);
				if (comp.custom_id !== undefined) {
					throw new TypeError(
						`${label}: link menu items cannot have custom_id.`,
					);
				}
			} else {
				requireNonEmptyId(comp.custom_id, label);
			}
			return;
		}
		case ComponentType.OverflowMenu: {
			if (
				!Array.isArray(comp.groups) ||
				comp.groups.length < 1 ||
				comp.groups.length > 8
			) {
				throw new RangeError(
					`${label}: overflow menu must contain 1-8 groups.`,
				);
			}
			let itemCount = 0;
			for (const [index, group] of comp.groups.entries()) {
				if (!group || typeof group !== "object") {
					throw new TypeError(`${label}.groups[${index}] must be an object.`);
				}
				assertString(group.label, `${label}.groups[${index}].label`, {
					max: 80,
				});
				if (!Array.isArray(group.components) || group.components.length < 1) {
					throw new TypeError(
						`${label}.groups[${index}].components must be a non-empty array.`,
					);
				}
				for (const [childIndex, child] of group.components.entries()) {
					if (child?.type !== ComponentType.MenuActionItem) {
						throw new TypeError(
							`${label}.groups[${index}].components[${childIndex}] must be a MenuActionItem.`,
						);
					}
					validateComponentPayload(
						child,
						`${label}.groups[${index}].components[${childIndex}]`,
					);
					itemCount += 1;
				}
			}
			if (itemCount > 8) {
				throw new RangeError(
					`${label}: overflow menu supports at most 8 items.`,
				);
			}
			return;
		}
		default:
			throw new TypeError(
				`${label}: unknown component type ${String(comp.type)}.`,
			);
	}
}

const MODAL_TOP_LEVEL_TYPES = new Set<number>([
	ComponentType.ActionRow,
	ComponentType.TextDisplay,
	ComponentType.Label,
]);

export function validateModalData(
	modal: APIModalInteractionResponseCallbackData,
): void {
	if (!modal || typeof modal !== "object") {
		throw new TypeError("modal data must be an object.");
	}
	requireNonEmptyId(modal.custom_id, "modal");
	assertString(modal.title, "modal.title", { max: 45, required: true });
	if (
		!Array.isArray(modal.components) ||
		modal.components.length < 1 ||
		modal.components.length > 5
	) {
		throw new RangeError(
			"modal: must contain 1-5 top-level ActionRow, TextDisplay, or Label components.",
		);
	}
	for (const [index, comp] of modal.components.entries()) {
		if (!comp || !MODAL_TOP_LEVEL_TYPES.has(comp.type)) {
			throw new TypeError(
				`modal.components[${index}]: type ${String(comp?.type)} is not allowed at the top level.`,
			);
		}
		validateComponentPayload(comp, `modal.components[${index}]`);
	}
}
