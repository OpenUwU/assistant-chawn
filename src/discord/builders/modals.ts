/**
 * Credits: The OpenUwU Project
 * Author:  @bre4d777 and collaborators
 * Project: Assistant Chawn
 * github.com/openUwU/assistant-chawn
 */

import {
	ComponentType,
	TextInputStyle,
	type APIMessageComponent,
} from "../types/components.js";
import type { APIModalInteractionResponseCallbackData } from "../types/interactions.js";
import {
	clampFiniteInt,
	requireFiniteInt,
	requireNonEmptyId,
	truncate,
	validateFileTypes,
} from "./utils.js";
import { validateComponentPayload, validateModalData } from "./validate.js";

const MODAL_TOP_LEVEL_TYPES = new Set<number>([
	ComponentType.ActionRow,
	ComponentType.TextDisplay,
	ComponentType.Label,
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

export function modal(
	customId: string,
	title: string,
	components: APIMessageComponent[],
): APIModalInteractionResponseCallbackData {
	if (typeof customId !== "string") {
		throw new TypeError("modal: customId must be a string.");
	}
	if (typeof title !== "string") {
		throw new TypeError("modal: title must be a string.");
	}
	if (!Array.isArray(components)) {
		throw new TypeError("modal: components must be an array.");
	}
	if (components.length < 1 || components.length > 5) {
		throw new RangeError(
			"modal: must contain 1-5 top-level ActionRow, TextDisplay, or Label components.",
		);
	}
	for (const [index, comp] of components.entries()) {
		if (!comp || !MODAL_TOP_LEVEL_TYPES.has(comp.type)) {
			throw new TypeError(
				`modal: component at index ${index} (type ${String(comp?.type)}) is not allowed at the top level.`,
			);
		}
	}
	const trimmedTitle = title.trim();
	if (!trimmedTitle) {
		throw new TypeError("modal: title must be a non-empty string.");
	}
	if (trimmedTitle.length > 45) {
		throw new RangeError("modal: title must be at most 45 characters.");
	}
	const result: APIModalInteractionResponseCallbackData = {
		custom_id: requireNonEmptyId(customId, "modal"),
		title: trimmedTitle,
		components,
	};
	validateModalData(result);
	return result;
}

export function labelComponent(
	label: string,
	component: APIMessageComponent,
	description?: string,
): APIMessageComponent {
	if (!component || !LABEL_CHILD_TYPES.has(component.type)) {
		throw new TypeError(
			`labelComponent: child type ${String(component?.type)} is not allowed inside a Label.`,
		);
	}
	validateComponentPayload(component, "labelComponent");
	const trimmedLabel = label.trim();
	if (!trimmedLabel) {
		throw new TypeError("labelComponent: label must be a non-empty string.");
	}
	if (trimmedLabel.length > 45) {
		throw new RangeError(
			"labelComponent: label must be at most 45 characters.",
		);
	}
	const comp: APIMessageComponent = {
		type: ComponentType.Label,
		label: trimmedLabel,
		component,
	};
	if (description !== undefined && description.trim().length > 0) {
		comp.description = truncate(description, 100);
	}
	return comp;
}

export function textInput(
	customId: string,
	style: number = TextInputStyle.Short,
	config?: {
		value?: string;
		placeholder?: string;
		minLength?: number;
		maxLength?: number;
		required?: boolean;
	},
): APIMessageComponent {
	const styleInt = requireFiniteInt(style, "textInput: style");
	if (
		styleInt !== TextInputStyle.Short &&
		styleInt !== TextInputStyle.Paragraph
	) {
		throw new TypeError(
			`textInput: invalid style ${styleInt}; expected 1 (Short) or 2 (Paragraph).`,
		);
	}
	const comp: APIMessageComponent = {
		type: ComponentType.TextInput,
		custom_id: requireNonEmptyId(customId, "textInput"),
		style: styleInt,
	};
	if (config?.value !== undefined) {
		if (typeof config.value !== "string") {
			throw new TypeError("textInput: value must be a string.");
		}
		comp.value = truncate(config.value, 4000);
	}
	if (config?.placeholder !== undefined) {
		if (typeof config.placeholder !== "string") {
			throw new TypeError("textInput: placeholder must be a string.");
		}
		comp.placeholder = truncate(config.placeholder, 100);
	}
	if (config?.minLength !== undefined) {
		comp.min_length = clampFiniteInt(
			config.minLength,
			0,
			4000,
			"textInput: minLength",
		);
	}
	if (config?.maxLength !== undefined) {
		const rawMax = requireFiniteInt(config.maxLength, "textInput: maxLength");
		if (rawMax < 1 || rawMax > 4000) {
			throw new RangeError(
				`textInput: maxLength must be between 1 and 4000 (got ${rawMax}).`,
			);
		}
		if (comp.min_length !== undefined && rawMax < comp.min_length) {
			throw new RangeError(
				`textInput: maxLength (${rawMax}) must be >= minLength (${comp.min_length}).`,
			);
		}
		comp.max_length = rawMax;
	} else if (comp.min_length !== undefined && comp.min_length > 0) {
		comp.max_length = Math.min(4000, Math.max(1, comp.min_length));
	}
	if (config?.required !== undefined) comp.required = config.required;
	validateComponentPayload(comp, "textInput");
	return comp;
}

export function colorPicker(
	customId: string,
	config?: {
		defaultColor?: number;
		required?: boolean;
	},
): APIMessageComponent {
	const comp: APIMessageComponent = {
		type: ComponentType.ColorPicker,
		custom_id: requireNonEmptyId(customId, "colorPicker"),
	};
	if (config?.defaultColor !== undefined) {
		comp.default = clampFiniteInt(
			config.defaultColor,
			0x000000,
			0xffffff,
			"colorPicker: defaultColor",
		);
	}
	if (config?.required !== undefined) {
		comp.required = config.required;
	}
	validateComponentPayload(comp, "colorPicker");
	return comp;
}

export function fileUpload(
	customId: string,
	config?: {
		minValues?: number;
		maxValues?: number;
		required?: boolean;
		fileTypes?: string[];
	},
): APIMessageComponent {
	const comp: APIMessageComponent = {
		type: ComponentType.FileUpload,
		custom_id: requireNonEmptyId(customId, "fileUpload"),
	};
	const minFloor = config?.required === false ? 0 : 1;
	if (config?.minValues !== undefined) {
		comp.min_values = clampFiniteInt(
			config.minValues,
			minFloor,
			10,
			"fileUpload: minValues",
		);
	}
	if (config?.maxValues !== undefined) {
		const minV = comp.min_values ?? minFloor;
		const rawMax = requireFiniteInt(config.maxValues, "fileUpload: maxValues");
		if (rawMax < minV) {
			throw new RangeError(
				`fileUpload: maxValues (${rawMax}) must be >= minValues (${minV}).`,
			);
		}
		comp.max_values = clampFiniteInt(rawMax, 1, 10, "fileUpload: maxValues");
	} else if (comp.min_values !== undefined && comp.min_values > 1) {
		comp.max_values = comp.min_values;
	}
	if (config?.required !== undefined) comp.required = config.required;
	if (config?.fileTypes !== undefined) {
		const fileTypes = validateFileTypes(
			config.fileTypes,
			"fileUpload: fileTypes",
		);
		if (fileTypes.length > 0) comp.file_types = fileTypes;
	}
	validateComponentPayload(comp, "fileUpload");
	return comp;
}

export interface GroupOptionConfig {
	label: string;
	value: string;
	description?: string;
	default?: boolean;
}

export function radioGroup(
	customId: string,
	options: GroupOptionConfig[],
	required?: boolean,
): APIMessageComponent {
	if (!Array.isArray(options)) {
		throw new TypeError("radioGroup: options must be an array.");
	}
	if (options.length < 2 || options.length > 10) {
		throw new RangeError(
			`radioGroup: "${String(customId)}" requires 2-10 options.`,
		);
	}
	const seenValues = new Set<string>();
	const mapped = options.map((opt, idx) => {
		if (!opt || typeof opt !== "object") {
			throw new TypeError(
				`radioGroup: option at index ${idx} must be an object.`,
			);
		}
		if (typeof opt.label !== "string") {
			throw new TypeError(
				`radioGroup: option at index ${idx} label must be a string.`,
			);
		}
		if (typeof opt.value !== "string") {
			throw new TypeError(
				`radioGroup: option at index ${idx} value must be a string.`,
			);
		}
		if (opt.label.trim().length === 0 || opt.label.length > 100) {
			throw new RangeError(
				`radioGroup: option at index ${idx} label must be 1-100 characters.`,
			);
		}
		if (opt.value.length === 0 || opt.value.length > 100) {
			throw new RangeError(
				`radioGroup: option at index ${idx} value must be 1-100 characters.`,
			);
		}
		if (seenValues.has(opt.value)) {
			throw new RangeError(
				`radioGroup: duplicate option value "${opt.value}".`,
			);
		}
		seenValues.add(opt.value);
		if (opt.description !== undefined && typeof opt.description !== "string") {
			throw new TypeError(
				`radioGroup: option at index ${idx} description must be a string.`,
			);
		}
		if (opt.description !== undefined && opt.description.length > 100) {
			throw new RangeError(
				`radioGroup: option at index ${idx} description must be at most 100 characters.`,
			);
		}
		if (opt.default !== undefined && typeof opt.default !== "boolean") {
			throw new TypeError(
				`radioGroup: option at index ${idx} default must be a boolean.`,
			);
		}
		return {
			label: opt.label,
			value: opt.value,
			...(opt.description !== undefined
				? { description: opt.description }
				: {}),
			...(opt.default !== undefined ? { default: opt.default } : {}),
		};
	});
	if (required !== undefined && typeof required !== "boolean") {
		throw new TypeError("radioGroup: required must be a boolean.");
	}
	const comp: APIMessageComponent = {
		type: ComponentType.RadioGroup,
		custom_id: requireNonEmptyId(customId, "radioGroup"),
		options: mapped,
	};
	if (required !== undefined) comp.required = required;
	validateComponentPayload(comp, "radioGroup");
	return comp;
}

export function checkboxGroup(
	customId: string,
	options: GroupOptionConfig[],
	config?: {
		minValues?: number;
		maxValues?: number;
		required?: boolean;
	},
): APIMessageComponent {
	if (!Array.isArray(options)) {
		throw new TypeError("checkboxGroup: options must be an array.");
	}
	if (options.length < 1 || options.length > 10) {
		throw new RangeError(
			`checkboxGroup: "${String(customId)}" requires 1-10 options.`,
		);
	}
	const seenValues = new Set<string>();
	const mapped = options.map((opt, idx) => {
		if (!opt || typeof opt !== "object") {
			throw new TypeError(
				`checkboxGroup: option at index ${idx} must be an object.`,
			);
		}
		if (typeof opt.label !== "string") {
			throw new TypeError(
				`checkboxGroup: option at index ${idx} label must be a string.`,
			);
		}
		if (typeof opt.value !== "string") {
			throw new TypeError(
				`checkboxGroup: option at index ${idx} value must be a string.`,
			);
		}
		if (opt.label.trim().length === 0 || opt.label.length > 100) {
			throw new RangeError(
				`checkboxGroup: option at index ${idx} label must be 1-100 characters.`,
			);
		}
		if (opt.value.length === 0 || opt.value.length > 100) {
			throw new RangeError(
				`checkboxGroup: option at index ${idx} value must be 1-100 characters.`,
			);
		}
		if (seenValues.has(opt.value)) {
			throw new RangeError(
				`checkboxGroup: duplicate option value "${opt.value}".`,
			);
		}
		seenValues.add(opt.value);
		if (opt.description !== undefined && typeof opt.description !== "string") {
			throw new TypeError(
				`checkboxGroup: option at index ${idx} description must be a string.`,
			);
		}
		if (opt.description !== undefined && opt.description.length > 100) {
			throw new RangeError(
				`checkboxGroup: option at index ${idx} description must be at most 100 characters.`,
			);
		}
		if (opt.default !== undefined && typeof opt.default !== "boolean") {
			throw new TypeError(
				`checkboxGroup: option at index ${idx} default must be a boolean.`,
			);
		}
		return {
			label: opt.label,
			value: opt.value,
			...(opt.description !== undefined
				? { description: opt.description }
				: {}),
			...(opt.default !== undefined ? { default: opt.default } : {}),
		};
	});
	const comp: APIMessageComponent = {
		type: ComponentType.CheckboxGroup,
		custom_id: requireNonEmptyId(customId, "checkboxGroup"),
		options: mapped,
	};
	const maxCap = mapped.length;
	const minFloor = config?.required === false ? 0 : 1;
	if (config?.minValues !== undefined) {
		comp.min_values = clampFiniteInt(
			config.minValues,
			minFloor,
			maxCap,
			"checkboxGroup: minValues",
		);
	}
	if (config?.maxValues !== undefined) {
		const minV = Math.max(minFloor, comp.min_values ?? minFloor);
		const rawMax = requireFiniteInt(
			config.maxValues,
			"checkboxGroup: maxValues",
		);
		if (rawMax < minV) {
			throw new RangeError(
				`checkboxGroup: maxValues (${rawMax}) must be >= minValues (${minV}).`,
			);
		}
		comp.max_values = clampFiniteInt(
			rawMax,
			minV,
			maxCap,
			"checkboxGroup: maxValues",
		);
	} else if (comp.min_values !== undefined && comp.min_values > 1) {
		comp.max_values = comp.min_values;
	}
	if (config?.required !== undefined) comp.required = config.required;
	validateComponentPayload(comp, "checkboxGroup");
	return comp;
}

export function checkbox(
	customId: string,
	defaultChecked = false,
): APIMessageComponent {
	if (typeof defaultChecked !== "boolean") {
		throw new TypeError("checkbox: defaultChecked must be a boolean.");
	}
	const comp: APIMessageComponent = {
		type: ComponentType.Checkbox,
		custom_id: requireNonEmptyId(customId, "checkbox"),
		default: defaultChecked,
	};
	validateComponentPayload(comp, "checkbox");
	return comp;
}
