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
import { nonEmptyText, safeUrl, truncate } from "./utils.js";

export function container(
	components: APIMessageComponent[],
	accentColorOrConfig?:
		number | null | { accentColor?: number | null; spoiler?: boolean },
	spoilerArg = false,
): APIMessageComponent {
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
			comp.accent_color = Math.max(
				0x000000,
				Math.min(0xffffff, Math.trunc(accentColor)),
			);
		}
	}
	if (spoiler) comp.spoiler = true;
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
	if (!SECTION_ACCESSORY_TYPES.has(accessory.type)) {
		throw new TypeError(
			`section: accessory type ${accessory.type} is not allowed; Discord accepts only Button (2), Thumbnail (11), or OverflowMenu (25).`,
		);
	}
	const textChildren = components
		.filter((c) => c.type === ComponentType.TextDisplay)
		.slice(0, 3);
	if (textChildren.length === 0) {
		throw new TypeError(
			"section: must contain 1-3 TextDisplay (10) child components.",
		);
	}
	return {
		type: ComponentType.Section,
		components: textChildren,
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
	const trimmed = url.trim();
	if (!trimmed.startsWith("attachment://")) {
		throw new TypeError(
			'file: url must use the "attachment://<filename>" scheme.',
		);
	}
	const comp: APIMessageComponent = {
		type: ComponentType.File,
		file: { url: truncate(trimmed, 2048) },
	};
	if (spoiler) comp.spoiler = true;
	return comp;
}

export function mediaGallery(
	items: { media: { url: string }; description?: string; spoiler?: boolean }[],
): APIMessageComponent {
	if (items.length === 0) {
		throw new TypeError("mediaGallery: must contain 1-10 items.");
	}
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

const COLLAPSIBLE_CHILD_TYPES = new Set<number>([
	ComponentType.ActionRow,
	ComponentType.Section,
	ComponentType.TextDisplay,
	ComponentType.MediaGallery,
	ComponentType.File,
	ComponentType.Separator,
]);

function cleanCollapsibleChild(c: APIMessageComponent): APIMessageComponent[] {
	if (COLLAPSIBLE_CHILD_TYPES.has(c.type)) return [c];
	console.warn(
		`collapsible: component type ${c.type} is not allowed inside a collapsible item; dropped it.`,
	);
	return [];
}

/** Nested collapsibles are not allowed; keep their content as text. */
function flattenNestedCollapsible(
	c: APIMessageComponent,
): APIMessageComponent[] {
	if (c.type !== ComponentType.Collapsible) return [c];
	const nested = (c.items ?? []) as APICollapsibleItem[];
	return nested.flatMap((item) => {
		const description = item.description?.trim();
		const lines = [
			`**${nonEmptyText(item.label, "Details", 100)}**`,
			...(description ? [truncate(description, 100)] : []),
		];
		const inner = (item.components ?? []).filter(
			(x) => x.type !== ComponentType.Collapsible,
		);
		return [
			{
				type: ComponentType.TextDisplay,
				content: truncate(lines.join("\n"), 4000),
			} as APIMessageComponent,
			...inner,
		];
	});
}

export function collapsible(items: APICollapsibleItem[]): APIMessageComponent {
	const mapped = items
		.slice(0, 10)
		.map((item) => ({
			label: nonEmptyText(item.label, "Details", 100),
			...(item.description && item.description.trim().length > 0
				? { description: truncate(item.description, 100) }
				: {}),
			...(item.expanded !== undefined ? { expanded: item.expanded } : {}),
			components: item.components
				.slice(0, 10)
				.flatMap((c) => flattenNestedCollapsible(c))
				.flatMap((c) => cleanCollapsibleChild(c))
				.slice(0, 10),
		}))
		.filter((item) => item.components.length > 0);

	if (mapped.length === 0) {
		// A collapsible with no items is invalid; keep the labels visible.
		const labels = items
			.slice(0, 10)
			.map((item) => item.label?.trim())
			.filter(Boolean)
			.join("\n");
		console.warn(
			"collapsible: no items with content; replaced it with a text display.",
		);
		return textDisplay(labels);
	}

	return { type: ComponentType.Collapsible, items: mapped };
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
		const rawUrl = options.url ?? "https://discord.com";
		item.url = safeUrl(rawUrl, "https://discord.com");
		if (item.url !== rawUrl.trim()) {
			console.warn(
				`menuActionItem: link URL "${truncate(rawUrl, 80)}" is not a valid http(s) URL; using https://discord.com.`,
			);
		}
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
	if (cappedGroups.length === 0) {
		console.warn(
			"overflowMenu: no groups with items; added a disabled placeholder item.",
		);
		return {
			type: ComponentType.OverflowMenu,
			groups: [
				{
					components: [
						{
							type: ComponentType.MenuActionItem,
							style: MenuActionItemStyle.Default,
							label: "No actions",
							custom_id: "no_actions",
							disabled: true,
						},
					],
				},
			],
		};
	}

	return {
		type: ComponentType.OverflowMenu,
		groups: cappedGroups,
	};
}
