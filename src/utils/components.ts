/**
 * Credits: The OpenUwU Project
 * Author:  @bre4d777 and collaborators
 * Project: Assistant Chawn
 * github.com/openUwU/assistant-chawn
 */

import type { SupportedLocale } from "../db/users.js";
import {
	actionRow,
	button,
	collapsible,
	container,
	linkButton as buildLinkButton,
	menuActionItem,
	overflowMenu,
	section,
	separator,
	stringSelectMenu,
	textDisplay,
	thumbnail,
	userSelectMenu,
} from "../discord/builders.js";
import {
	type APICollapsibleItem,
	type APIMessageComponent,
	type APIOverflowMenuGroup,
	ButtonStyle,
	SeparatorSpacingSize,
	ThumbnailSize,
} from "../discord/types.js";
import { t } from "../lib/i18n.js";
import { logger } from "./logger.js";

function parseColorEnv(raw: string | undefined, fallback: number): number {
	const trimmed = raw?.trim();
	if (!trimmed) return fallback;
	const parsed = Number(trimmed);
	return Number.isInteger(parsed) && parsed >= 0 && parsed <= 0xffffff
		? parsed
		: fallback;
}

// The env file is loaded after this module is imported, so the value is
// read on the first call and then kept. This avoids an env parse per reply.
let brandColor: number | undefined;
let errorColor: number | undefined;

export function getBrandColor(): number {
	brandColor ??= parseColorEnv(process.env.BRAND_COLOR, 0x5865f2);
	return brandColor;
}

export function getErrorColor(): number {
	errorColor ??= parseColorEnv(process.env.ERROR_COLOR, 0xed4245);
	return errorColor;
}

export const BRAND_COLOR = getBrandColor();
export const ERROR_COLOR = getErrorColor();

export type SelectOption = {
	label: string;
	value: string;
	description?: string;
	emoji?: { id?: string; name?: string; animated?: boolean };
	default?: boolean;
};

export function errorContainer(
	message: string,
	locale?: SupportedLocale,
): APIMessageComponent {
	return container(
		[
			textDisplay(t(locale ?? "en", "common.errorTitle")),
			separator(),
			textDisplay(`>>> ${message}`),
		],
		{ accentColor: getErrorColor() },
	);
}

export function baseContainer(
	components: APIMessageComponent[] = [],
	accentColor = getBrandColor(),
): APIMessageComponent {
	return container(components, { accentColor });
}

export function baseSection(
	components: APIMessageComponent[],
	accessory: APIMessageComponent,
): APIMessageComponent {
	return section(components, accessory);
}

export function TextDisplay(content: string): APIMessageComponent {
	return textDisplay(content);
}

export function Thumbnail(
	description: string,
	url: string,
	size?: ThumbnailSize | number,
): APIMessageComponent {
	return thumbnail(url, {
		...(description ? { description } : {}),
		...(size !== undefined ? { size } : {}),
	});
}

export function Collapsible(items: APICollapsibleItem[]): APIMessageComponent {
	return collapsible(items);
}

export function OverflowMenu(
	groups: APIOverflowMenuGroup[],
): APIMessageComponent {
	return overflowMenu(groups);
}

export { menuActionItem as MenuActionItem, ThumbnailSize };

export function Separator(
	divider = true,
	size: SeparatorSpacingSize = SeparatorSpacingSize.Small,
): APIMessageComponent {
	return separator(divider, size);
}

export function linkButton(
	label: string,
	url: string,
	disabled = false,
): APIMessageComponent {
	return buildLinkButton(url, label, { disabled });
}

export function primaryButton(
	label: string,
	customId: string,
	disabled = false,
): APIMessageComponent {
	return button(customId, label, {
		style: ButtonStyle.Primary,
		disabled,
	});
}

export function secondaryButton(
	label: string,
	customId: string,
	disabled = false,
): APIMessageComponent {
	return button(customId, label, {
		style: ButtonStyle.Secondary,
		disabled,
	});
}

export function successButton(
	label: string,
	customId: string,
	disabled = false,
): APIMessageComponent {
	return button(customId, label, {
		style: ButtonStyle.Success,
		disabled,
	});
}

export function dangerButton(
	label: string,
	customId: string,
	disabled = false,
): APIMessageComponent {
	return button(customId, label, {
		style: ButtonStyle.Danger,
		disabled,
	});
}

export function ActionRow(
	components: APIMessageComponent[] = [],
): APIMessageComponent {
	const valid = components.filter(Boolean);
	if (valid.length === 0) {
		// Discord rejects an empty action row and the whole message fails.
		logger.warn("ActionRow: empty row replaced by an empty text display");
		return textDisplay("\u200b");
	}
	return actionRow(valid);
}

export function SelectMenu(
	placeholder: string,
	options: SelectOption[],
	customId: string,
	min = 1,
	max = 1,
	disabled = false,
): APIMessageComponent {
	return stringSelectMenu(customId, options, {
		placeholder,
		minValues: min,
		maxValues: max,
		disabled,
	});
}

export function UserSelectMenu(
	placeholder: string,
	customId: string,
	min = 1,
	max = 1,
	disabled = false,
): APIMessageComponent {
	return userSelectMenu(customId, {
		placeholder,
		minValues: min,
		maxValues: max,
		disabled,
	});
}
