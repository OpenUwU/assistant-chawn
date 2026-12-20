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
import { nonEmptyText, truncate, uniqueOptionValue } from "./utils.js";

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
	const valid = components
		.filter((c) => MODAL_TOP_LEVEL_TYPES.has(c.type))
		.slice(0, 5);
	if (valid.length === 0) {
		throw new TypeError(
			"modal: must contain 1-5 top-level ActionRow, TextDisplay, or Label components.",
		);
	}
	return {
		custom_id: truncate(customId, 100),
		title: nonEmptyText(title, "Modal", 45),
		components: valid,
	};
}

export function labelComponent(
	label: string,
	component: APIMessageComponent,
	description?: string,
): APIMessageComponent {
	if (!LABEL_CHILD_TYPES.has(component.type)) {
		throw new TypeError(
			`labelComponent: child type ${component.type} is not allowed inside a Label.`,
		);
	}
	const comp: APIMessageComponent = {
		type: ComponentType.Label,
		label: nonEmptyText(label, "Field", 45),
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
	const comp: APIMessageComponent = {
		type: ComponentType.TextInput,
		custom_id: truncate(customId, 100),
		style:
			style === TextInputStyle.Paragraph
				? TextInputStyle.Paragraph
				: TextInputStyle.Short,
	};
	if (config?.value !== undefined) comp.value = truncate(config.value, 4000);
	if (config?.placeholder !== undefined) {
		comp.placeholder = truncate(config.placeholder, 100);
	}
	if (config?.minLength !== undefined) {
		comp.min_length = Math.max(0, Math.min(4000, Math.trunc(config.minLength)));
	}
	if (config?.maxLength !== undefined) {
		const maxLen = Math.max(1, Math.min(4000, Math.trunc(config.maxLength)));
		comp.max_length =
			comp.min_length !== undefined
				? Math.max(comp.min_length, maxLen)
				: maxLen;
	}
	if (config?.required !== undefined) comp.required = config.required;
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
		custom_id: truncate(customId, 100),
	};
	if (config?.defaultColor !== undefined) {
		comp.default = Math.max(
			0x000000,
			Math.min(0xffffff, Math.trunc(config.defaultColor)),
		);
	}
	if (config?.required !== undefined) {
		comp.required = config.required;
	}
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
		custom_id: truncate(customId, 100),
	};
	const minFloor = config?.required === false ? 0 : 1;
	if (config?.minValues !== undefined) {
		comp.min_values = Math.max(
			minFloor,
			Math.min(10, Math.trunc(config.minValues)),
		);
	}
	if (config?.maxValues !== undefined) {
		const minV = comp.min_values ?? minFloor;
		comp.max_values = Math.max(
			minV,
			Math.min(10, Math.trunc(config.maxValues)),
		);
	} else if (comp.min_values !== undefined && comp.min_values > 1) {
		comp.max_values = comp.min_values;
	}
	if (config?.required !== undefined) comp.required = config.required;
	if (config?.fileTypes && config.fileTypes.length > 0) {
		comp.file_types = config.fileTypes.slice(0, 10);
	}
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
	if (options.length < 2) {
		throw new TypeError(
			`radioGroup: "${truncate(customId, 100)}" requires 2-10 options.`,
		);
	}
	const seenValues = new Set<string>();
	const comp: APIMessageComponent = {
		type: ComponentType.RadioGroup,
		custom_id: truncate(customId, 100),
		options: options.slice(0, 10).map((opt, idx) => ({
			label: nonEmptyText(opt.label, `Option ${idx + 1}`, 100),
			value: uniqueOptionValue(opt.value, seenValues, idx),
			...(opt.description && opt.description.trim().length > 0
				? { description: truncate(opt.description, 100) }
				: {}),
			...(opt.default !== undefined ? { default: opt.default } : {}),
		})),
	};
	if (required !== undefined) comp.required = required;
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
	const seenValues = new Set<string>();
	const mapped = options.slice(0, 10).map((opt, idx) => ({
		label: nonEmptyText(opt.label, `Option ${idx + 1}`, 100),
		value: uniqueOptionValue(opt.value, seenValues, idx),
		...(opt.description && opt.description.trim().length > 0
			? { description: truncate(opt.description, 100) }
			: {}),
		...(opt.default !== undefined ? { default: opt.default } : {}),
	}));
	const comp: APIMessageComponent = {
		type: ComponentType.CheckboxGroup,
		custom_id: truncate(customId, 100),
		options: mapped,
	};
	const maxCap = Math.max(1, mapped.length);
	if (mapped.length === 0) {
		throw new TypeError(
			`checkboxGroup: "${truncate(customId, 100)}" requires 1-10 options.`,
		);
	}
	const minFloor = config?.required === false ? 0 : 1;
	if (config?.minValues !== undefined) {
		comp.min_values = Math.max(
			minFloor,
			Math.min(maxCap, Math.trunc(config.minValues)),
		);
	}
	if (config?.maxValues !== undefined) {
		const minV = Math.max(minFloor, comp.min_values ?? minFloor);
		comp.max_values = Math.max(
			minV,
			Math.min(maxCap, Math.trunc(config.maxValues)),
		);
	} else if (comp.min_values !== undefined && comp.min_values > 1) {
		comp.max_values = comp.min_values;
	}
	if (config?.required !== undefined) comp.required = config.required;
	return comp;
}

export function checkbox(
	customId: string,
	defaultChecked = false,
): APIMessageComponent {
	return {
		type: ComponentType.Checkbox,
		custom_id: truncate(customId, 100),
		default: defaultChecked,
	};
}
