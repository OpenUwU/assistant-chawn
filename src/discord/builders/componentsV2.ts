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
import { nonEmptyText, truncate } from "./utils.js";

export function container(
	components: APIMessageComponent[],
	accentColorOrConfig?:
		number | null | { accentColor?: number | null; spoiler?: boolean },
	spoilerArg = false,
): APIMessageComponent {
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
			comp.accent_color = Math.max(
				0x000000,
				Math.min(0xffffff, Math.trunc(accentColor)),
			);
		}
	}
	if (spoiler) comp.spoiler = true;
	return comp;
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
		content: nonEmptyText(content, "\u200b", 4000),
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

	const comp: APIMessageComponent = {
		type: ComponentType.Thumbnail,
		media: { url: truncate(url, 2048) },
	};
	if (description !== undefined && description.trim().length > 0) {
		comp.description = truncate(description, 1024);
	}
	if (spoiler) comp.spoiler = true;
	if (size !== undefined) comp.size = size;
	return comp;
}

export function file(url: string, spoiler = false): APIMessageComponent {
	const comp: APIMessageComponent = {
		type: ComponentType.File,
		file: { url: truncate(url, 2048) },
	};
	if (spoiler) comp.spoiler = true;
	return comp;
}

export function mediaGallery(
	items: { media: { url: string }; description?: string; spoiler?: boolean }[],
): APIMessageComponent {
	return {
		type: ComponentType.MediaGallery,
		items: items.slice(0, 10).map((item) => ({
			media: { url: truncate(item.media.url, 2048) },
			...(item.description !== undefined && item.description.trim().length > 0
				? { description: truncate(item.description, 1024) }
				: {}),
			...(item.spoiler !== undefined ? { spoiler: item.spoiler } : {}),
		})),
	};
}

export function separator(
	divider = true,
	spacing: number = SeparatorSpacingSize.Small,
): APIMessageComponent {
	return {
		type: ComponentType.Separator,
		divider,
		spacing:
			spacing === SeparatorSpacingSize.Large
				? SeparatorSpacingSize.Large
				: SeparatorSpacingSize.Small,
	};
}

export function collapsible(items: APICollapsibleItem[]): APIMessageComponent {
	return {
		type: ComponentType.Collapsible,
		items: items
			.slice(0, 10)
			.map((item) => ({
				label: nonEmptyText(item.label, "Details", 100),
				...(item.description && item.description.trim().length > 0
					? { description: truncate(item.description, 100) }
					: {}),
				...(item.expanded !== undefined ? { expanded: item.expanded } : {}),
				components: item.components.filter(
					(c) => c.type !== ComponentType.Collapsible,
				),
			}))
			.filter((item) => item.components.length > 0),
	};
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
	const item: APIMessageComponent = {
		type: ComponentType.MenuActionItem,
		style,
		label: nonEmptyText(label, "Action", 80),
	};
	if (style === MenuActionItemStyle.Link) {
		item.url = truncate(options.url ?? "https://discord.com", 512);
	} else {
		item.custom_id = truncate(options.customId ?? "action", 100);
	}
	if (options.description !== undefined) {
		item.description = truncate(options.description, 100);
	}
	if (options.emoji && (options.emoji.id || options.emoji.name)) {
		item.emoji = options.emoji;
	}
	if (options.disabled !== undefined) item.disabled = options.disabled;
	return item;
}

export function overflowMenu(
	groups: APIOverflowMenuGroup[],
): APIMessageComponent {
	let remainingItems = 8;
	const cappedGroups: APIOverflowMenuGroup[] = [];
	for (const group of groups.slice(0, 8)) {
		if (remainingItems <= 0 || group.components.length === 0) continue;
		const items = group.components.slice(0, remainingItems);
		remainingItems -= items.length;
		const label = group.label?.trim();
		cappedGroups.push({
			...(label ? { label: truncate(label, 80) } : {}),
			components: items,
		});
	}
	return {
		type: ComponentType.OverflowMenu,
		groups: cappedGroups,
	};
}
