/**
 * Credits: The OpenUwU Project
 * Author:  @bre4d777 and collaborators
 * Project: Assistant Chawn
 * github.com/openUwU/assistant-chawn
 */

import {
	ComponentType,
	MenuActionItemStyle,
	SeparatorSpacingSize,
	ThumbnailSize,
	type APICollapsibleItem,
	type APIMessageComponent,
	type APIOverflowMenuGroup,
} from "../types/components.js";
import {
	clampFiniteInt,
	requireFiniteInt,
	requireHttpUrl,
	requireMediaUrl,
	requireNonEmptyId,
	truncate,
} from "./utils.js";
import { validateComponentPayload } from "./validate.js";

export function container(
	components: APIMessageComponent[],
	accentColorOrConfig?:
		number | null | { accentColor?: number | null; spoiler?: boolean },
	spoilerArg = false,
): APIMessageComponent {
	if (!Array.isArray(components)) {
		throw new TypeError("container: components must be an array.");
	}
	if (components.length === 0) {
		throw new TypeError("container: must contain at least 1 child component.");
	}
	const accentColor =
		accentColorOrConfig !== null && typeof accentColorOrConfig === "object"
			? accentColorOrConfig.accentColor
			: accentColorOrConfig;
	const spoiler =
		accentColorOrConfig !== null && typeof accentColorOrConfig === "object"
			? (accentColorOrConfig.spoiler ?? spoilerArg)
			: spoilerArg;

	const comp: APIMessageComponent = {
		type: ComponentType.Container,
		components,
	};
	if (accentColor !== undefined) {
		if (accentColor === null) {
			comp.accent_color = null;
		} else {
			comp.accent_color = clampFiniteInt(
				accentColor,
				0x000000,
				0xffffff,
				"container: accentColor",
			);
		}
	}
	if (spoiler) comp.spoiler = true;
	validateComponentPayload(comp, "container");
	return comp;
}

const SECTION_ACCESSORY_TYPES = new Set<number>([
	ComponentType.Button,
	ComponentType.Thumbnail,
	ComponentType.OverflowMenu,
]);

export function section(
	components: APIMessageComponent[],
	accessory: APIMessageComponent,
): APIMessageComponent {
	if (!Array.isArray(components)) {
		throw new TypeError("section: components must be an array.");
	}
	if (components.length < 1 || components.length > 3) {
		throw new RangeError(
			"section: must contain 1-3 TextDisplay (10) child components.",
		);
	}
	for (const [index, child] of components.entries()) {
		if (!child || child.type !== ComponentType.TextDisplay) {
			throw new TypeError(
				`section: components[${index}] must be a TextDisplay component.`,
			);
		}
	}
	if (!accessory || !SECTION_ACCESSORY_TYPES.has(accessory.type)) {
		throw new TypeError(
			`section: accessory type ${String(accessory?.type)} is not allowed; Discord accepts only Button (2), Thumbnail (11), or OverflowMenu (25).`,
		);
	}
	const comp: APIMessageComponent = {
		type: ComponentType.Section,
		components,
		accessory,
	};
	validateComponentPayload(comp, "section");
	return comp;
}

export function textDisplay(content: string): APIMessageComponent {
	if (typeof content !== "string") {
		throw new TypeError("textDisplay: content must be a string.");
	}
	if (!content.trim()) {
		throw new TypeError("textDisplay: content must be a non-empty string.");
	}
	if (content.length > 4000) {
		throw new RangeError(
			"textDisplay: content must be at most 4000 characters.",
		);
	}
	return {
		type: ComponentType.TextDisplay,
		content,
	};
}

export function thumbnail(
	url: string,
	descriptionOrConfig?:
		string | { description?: string; spoiler?: boolean; size?: ThumbnailSize },
	spoilerArg = false,
	sizeArg?: ThumbnailSize,
): APIMessageComponent {
	const description =
		typeof descriptionOrConfig === "object"
			? descriptionOrConfig.description
			: descriptionOrConfig;
	const spoiler =
		typeof descriptionOrConfig === "object"
			? (descriptionOrConfig.spoiler ?? spoilerArg)
			: spoilerArg;
	const size =
		typeof descriptionOrConfig === "object"
			? (descriptionOrConfig.size ?? sizeArg)
			: sizeArg;

	if (description !== undefined && typeof description !== "string") {
		throw new TypeError("thumbnail: description must be a string.");
	}
	if (typeof spoiler !== "boolean") {
		throw new TypeError("thumbnail: spoiler must be a boolean.");
	}
	const comp: APIMessageComponent = {
		type: ComponentType.Thumbnail,
		media: { url: requireMediaUrl(url, "thumbnail") },
	};
	if (description !== undefined && description.trim().length > 0) {
		comp.description = truncate(description, 1024);
	}
	if (spoiler) comp.spoiler = true;
	if (size !== undefined) {
		const sizeInt = requireFiniteInt(size, "thumbnail: size");
		if (sizeInt < 0 || sizeInt > 4) {
			throw new RangeError(`thumbnail: invalid size ${sizeInt}; expected 0-4.`);
		}
		comp.size = sizeInt;
	}
	validateComponentPayload(comp, "thumbnail");
	return comp;
}

export function file(url: string, spoiler = false): APIMessageComponent {
	if (typeof url !== "string") {
		throw new TypeError("file: url must be a string.");
	}
	if (typeof spoiler !== "boolean") {
		throw new TypeError("file: spoiler must be a boolean.");
	}
	const trimmed = truncate(url.trim(), 2048);
	if (
		!trimmed.startsWith("attachment://") ||
		trimmed.length <= "attachment://".length
	) {
		throw new TypeError(
			'file: url must use the "attachment://<filename>" scheme.',
		);
	}
	const comp: APIMessageComponent = {
		type: ComponentType.File,
		file: { url: trimmed },
	};
	if (spoiler) comp.spoiler = true;
	validateComponentPayload(comp, "file");
	return comp;
}

export function mediaGallery(
	items: { media: { url: string }; description?: string; spoiler?: boolean }[],
): APIMessageComponent {
	if (!Array.isArray(items)) {
		throw new TypeError("mediaGallery: items must be an array.");
	}
	if (items.length === 0 || items.length > 10) {
		throw new RangeError(
			`mediaGallery: must contain 1-10 items (got ${items.length}).`,
		);
	}
	const comp: APIMessageComponent = {
		type: ComponentType.MediaGallery,
		items: items.map((item, index) => {
			if (!item || typeof item !== "object") {
				throw new TypeError(
					`mediaGallery: item at index ${index} must be an object.`,
				);
			}
			if (
				item.description !== undefined &&
				typeof item.description !== "string"
			) {
				throw new TypeError(
					`mediaGallery: item at index ${index} description must be a string.`,
				);
			}
			if (item.spoiler !== undefined && typeof item.spoiler !== "boolean") {
				throw new TypeError(
					`mediaGallery: item at index ${index} spoiler must be a boolean.`,
				);
			}
			return {
				media: { url: requireMediaUrl(item.media?.url, "mediaGallery") },
				...(item.description !== undefined && item.description.trim().length > 0
					? { description: truncate(item.description, 1024) }
					: {}),
				...(item.spoiler !== undefined ? { spoiler: item.spoiler } : {}),
			};
		}),
	};
	validateComponentPayload(comp, "mediaGallery");
	return comp;
}

export function separator(
	divider = true,
	spacing: number = SeparatorSpacingSize.Small,
): APIMessageComponent {
	if (typeof divider !== "boolean") {
		throw new TypeError("separator: divider must be a boolean.");
	}
	if (
		spacing !== SeparatorSpacingSize.Small &&
		spacing !== SeparatorSpacingSize.Large
	) {
		throw new TypeError(
			`separator: invalid spacing ${String(spacing)}; expected 1 or 2.`,
		);
	}
	const comp: APIMessageComponent = {
		type: ComponentType.Separator,
		divider,
		spacing,
	};
	validateComponentPayload(comp, "separator");
	return comp;
}

const COLLAPSIBLE_CHILD_TYPES = new Set<number>([
	ComponentType.ActionRow,
	ComponentType.Section,
	ComponentType.TextDisplay,
	ComponentType.MediaGallery,
	ComponentType.File,
	ComponentType.Separator,
]);

function cleanCollapsibleChild(c: APIMessageComponent): APIMessageComponent[] {
	if (c && COLLAPSIBLE_CHILD_TYPES.has(c.type)) return [c];
	throw new TypeError(
		`collapsible: component type ${String(c?.type)} is not allowed inside a collapsible item.`,
	);
}

export function collapsible(items: APICollapsibleItem[]): APIMessageComponent {
	if (!Array.isArray(items)) {
		throw new TypeError("collapsible: items must be an array.");
	}
	if (items.length < 1 || items.length > 10) {
		throw new RangeError(
			`collapsible: must contain 1-10 items (got ${items.length}).`,
		);
	}
	const mapped = items.map((item, index) => {
		if (!item || typeof item !== "object") {
			throw new TypeError(
				`collapsible: item at index ${index} must be an object.`,
			);
		}
		if (typeof item.label !== "string") {
			throw new TypeError(
				`collapsible: item at index ${index} label must be a string.`,
			);
		}
		if (
			item.description !== undefined &&
			typeof item.description !== "string"
		) {
			throw new TypeError(
				`collapsible: item at index ${index} description must be a string.`,
			);
		}
		if (item.expanded !== undefined && typeof item.expanded !== "boolean") {
			throw new TypeError(
				`collapsible: item at index ${index} expanded must be a boolean.`,
			);
		}
		if (!Array.isArray(item.components) || item.components.length < 1) {
			throw new TypeError(
				`collapsible: item at index ${index} must contain at least one component.`,
			);
		}
		if (!item.label.trim()) {
			throw new TypeError(
				`collapsible: item at index ${index} label must be a non-empty string.`,
			);
		}
		if (item.label.length > 100) {
			throw new RangeError(
				`collapsible: item at index ${index} label must be at most 100 characters.`,
			);
		}
		if (item.description !== undefined && item.description.length > 100) {
			throw new RangeError(
				`collapsible: item at index ${index} description must be at most 100 characters.`,
			);
		}
		const children = item.components.flatMap((c) => cleanCollapsibleChild(c));
		if (children.length < 1 || children.length > 10) {
			throw new RangeError(
				`collapsible: item at index ${index} must contain 1-10 child components.`,
			);
		}
		return {
			label: item.label,
			...(item.description !== undefined
				? { description: item.description }
				: {}),
			...(item.expanded !== undefined ? { expanded: item.expanded } : {}),
			components: children,
		};
	});
	const comp: APIMessageComponent = {
		type: ComponentType.Collapsible,
		items: mapped,
	};
	validateComponentPayload(comp, "collapsible");
	return comp;
}

export function menuActionItem(
	label: string,
	options: {
		style?: MenuActionItemStyle;
		customId?: string;
		url?: string;
		description?: string;
		emoji?: { id?: string; name?: string; animated?: boolean };
		disabled?: boolean;
	},
): APIMessageComponent {
	const style = options.style ?? MenuActionItemStyle.Default;
	if (
		!Number.isInteger(style) ||
		style < MenuActionItemStyle.Default ||
		style > MenuActionItemStyle.Link
	) {
		throw new TypeError(
			`menuActionItem: invalid style ${style}; expected integer 1-3.`,
		);
	}
	if (typeof label !== "string" || !label.trim()) {
		throw new TypeError("menuActionItem: label must be a non-empty string.");
	}
	if (label.length > 80) {
		throw new RangeError(
			"menuActionItem: label must be at most 80 characters.",
		);
	}
	if (
		options.description !== undefined &&
		(typeof options.description !== "string" ||
			options.description.length > 100)
	) {
		throw new RangeError(
			"menuActionItem: description must be at most 100 characters.",
		);
	}
	const item: APIMessageComponent = {
		type: ComponentType.MenuActionItem,
		style,
		label,
	};
	if (style === MenuActionItemStyle.Link) {
		item.url = requireHttpUrl(options.url, "menuActionItem");
	} else {
		item.custom_id = requireNonEmptyId(options.customId, "menuActionItem");
	}
	if (options.description !== undefined) {
		item.description = options.description;
	}
	if (options.emoji && (options.emoji.id || options.emoji.name)) {
		item.emoji = options.emoji;
	}
	if (options.disabled !== undefined) item.disabled = options.disabled;
	validateComponentPayload(item, "menuActionItem");
	return item;
}

export function overflowMenu(
	groups: APIOverflowMenuGroup[],
): APIMessageComponent {
	if (!Array.isArray(groups)) {
		throw new TypeError("overflowMenu: groups must be an array.");
	}
	if (groups.length < 1 || groups.length > 8) {
		throw new RangeError(
			`overflowMenu: groups must contain 1-8 entries (got ${groups.length}).`,
		);
	}
	let itemCount = 0;
	const mappedGroups: APIOverflowMenuGroup[] = [];
	for (const [index, group] of groups.entries()) {
		if (!group || typeof group !== "object") {
			throw new TypeError(
				`overflowMenu: group at index ${index} must be an object.`,
			);
		}
		if (group.label !== undefined) {
			if (typeof group.label !== "string" || !group.label.trim()) {
				throw new TypeError(
					`overflowMenu: group at index ${index} label must be a non-empty string.`,
				);
			}
			if (group.label.length > 80) {
				throw new RangeError(
					`overflowMenu: group at index ${index} label must be at most 80 characters.`,
				);
			}
		}
		if (!Array.isArray(group.components) || group.components.length === 0) {
			throw new TypeError(
				`overflowMenu: group at index ${index} must contain at least one component.`,
			);
		}
		itemCount += group.components.length;
		for (const [childIndex, child] of group.components.entries()) {
			if (!child || child.type !== ComponentType.MenuActionItem) {
				throw new TypeError(
					`overflowMenu: group at index ${index} component ${childIndex} must be a MenuActionItem.`,
				);
			}
			validateComponentPayload(
				child,
				`overflowMenu.groups[${index}].components[${childIndex}]`,
			);
		}
		mappedGroups.push({
			...(group.label !== undefined ? { label: group.label } : {}),
			components: group.components,
		});
	}
	if (itemCount > 8) {
		throw new RangeError(
			`overflowMenu: supports at most 8 menu action items (got ${itemCount}).`,
		);
	}

	const comp: APIMessageComponent = {
		type: ComponentType.OverflowMenu,
		groups: mappedGroups,
	};
	validateComponentPayload(comp, "overflowMenu");
	return comp;
}
