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
import { nonEmptyText, truncate } from "./utils.js";

export function modal(
	customId: string,
	title: string,
	components: APIMessageComponent[],
): APIModalInteractionResponseCallbackData {
	return {
		custom_id: truncate(customId, 100),
		title: nonEmptyText(title, "Modal", 45),
		components: components.slice(0, 5),
	};
}

export function labelComponent(
	label: string,
	component: APIMessageComponent,
	description?: string,
): APIMessageComponent {
	const comp: APIMessageComponent = {
		type: ComponentType.Label,
		label: nonEmptyText(label, "Field", 45),
		component,
	};
	if (description !== undefined) {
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
	},
): APIMessageComponent {
	const comp: APIMessageComponent = {
		type: ComponentType.FileUpload,
		custom_id: truncate(customId, 100),
	};
	if (config?.minValues !== undefined) {
		comp.min_values = Math.max(0, Math.min(10, Math.trunc(config.minValues)));
	}
	if (config?.maxValues !== undefined) {
		const minV = comp.min_values ?? 1;
		comp.max_values = Math.max(
			minV,
			Math.min(10, Math.trunc(config.maxValues)),
		);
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
