/**
 * Credits: The OpenUwU Project
 * Author:  @bre4d777 and collaborators
 * Project: Assistant Chawn
 * github.com/openUwU/assistant-chawn
 */

import { getUserBrandColor, getUserErrorColor } from "../db/users.js";
import { validateComponentPayload } from "../discord/builders/validate.js";
import {
	ButtonStyle,
	ComponentType,
	MessageFlags,
	type APICollapsibleItem,
	type APIMessageComponent,
	type APIOverflowMenuGroup,
} from "../discord/types.js";
import { getBrandColor, getErrorColor } from "../utils/components.js";

const MESSAGE_CONTENT_MAX = 2000;
const COMPONENTS_V2_MAX = 40;
const V2_TEXT_MAX = 4000;
const LEGACY_MAX_ROWS = 5;
const LEGACY_MAX_COMPONENTS = 25;

const LEGACY_CHILD_TYPES = new Set<number>([
	ComponentType.Button,
	ComponentType.StringSelect,
	ComponentType.UserSelect,
	ComponentType.RoleSelect,
	ComponentType.MentionableSelect,
	ComponentType.ChannelSelect,
]);

const LEGACY_SELECT_TYPES = new Set<number>([
	ComponentType.StringSelect,
	ComponentType.UserSelect,
	ComponentType.RoleSelect,
	ComponentType.MentionableSelect,
	ComponentType.ChannelSelect,
]);

/** Cut text to `max` code units without splitting a surrogate pair. */
function sliceSafe(str: string, max: number): string {
	if (str.length <= max) return str;
	let end = Math.max(0, max);
	const lastCode = str.charCodeAt(end - 1);
	if (lastCode >= 0xd800 && lastCode <= 0xdbff) end -= 1;
	return str.slice(0, end);
}

function truncateText(str: string, max: number): string {
	if (str.length <= max) return str;
	return `${sliceSafe(str, max - 3)}...`;
}

function countComponents(components: APIMessageComponent[]): number {
	let count = 0;
	for (const comp of components) {
		count += 1;
		if (comp.accessory) {
			count += countComponents([comp.accessory]);
		}
		if (comp.components) {
			count += countComponents(comp.components);
		}
		if (comp.type === ComponentType.Collapsible && Array.isArray(comp.items)) {
			for (const item of comp.items as APICollapsibleItem[]) {
				if (Array.isArray(item.components)) {
					count += countComponents(item.components);
				}
			}
		}
		if (
			comp.type === ComponentType.OverflowMenu &&
			Array.isArray(comp.groups)
		) {
			for (const group of comp.groups as APIOverflowMenuGroup[]) {
				if (Array.isArray(group.components)) {
					count += countComponents(group.components);
				}
			}
		}
	}
	return count;
}

function capComponentsTree(
	components: APIMessageComponent[],
	budget: { remaining: number },
): APIMessageComponent[] {
	const result: APIMessageComponent[] = [];
	for (const comp of components) {
		if (budget.remaining <= 0) break;
		budget.remaining -= 1;

		let nextComp = comp;
		if (comp.accessory) {
			if (budget.remaining <= 0) continue;
			const [cappedAccessory] = capComponentsTree([comp.accessory], budget);
			if (!cappedAccessory) continue;
			nextComp = { ...nextComp, accessory: cappedAccessory };
		}

		if (comp.components) {
			const cappedChildren = capComponentsTree(comp.components, budget);
			if (cappedChildren.length === 0) continue;
			nextComp = {
				...nextComp,
				components: cappedChildren,
			};
		}

		if (comp.type === ComponentType.Collapsible && Array.isArray(comp.items)) {
			const cappedItems: APICollapsibleItem[] = [];
			for (const item of comp.items as APICollapsibleItem[]) {
				if (budget.remaining <= 0) break;
				const children = Array.isArray(item.components)
					? capComponentsTree(item.components, budget)
					: [];
				if (children.length > 0) {
					cappedItems.push({ ...item, components: children });
				}
			}
			if (cappedItems.length === 0) continue;
			nextComp = { ...nextComp, items: cappedItems };
		}

		if (
			comp.type === ComponentType.OverflowMenu &&
			Array.isArray(comp.groups)
		) {
			const cappedGroups: APIOverflowMenuGroup[] = [];
			for (const group of comp.groups as APIOverflowMenuGroup[]) {
				if (budget.remaining <= 0) break;
				const children = Array.isArray(group.components)
					? capComponentsTree(group.components, budget)
					: [];
				if (children.length > 0) {
					cappedGroups.push({ ...group, components: children });
				}
			}
			if (cappedGroups.length === 0) continue;
			nextComp = { ...nextComp, groups: cappedGroups };
		}

		result.push(nextComp);
	}
	return result;
}

function applyUserContainerColors(
	components: APIMessageComponent[],
	userId: string,
): APIMessageComponent[] {
	const customBrand = getUserBrandColor(userId);
	const customError = getUserErrorColor(userId);
	if (customBrand === null && customError === null) return components;

	const defaultBrand = getBrandColor();
	const defaultError = getErrorColor();

	return components.map((comp) => {
		if (comp.type !== ComponentType.Container) return comp;
		if (customBrand !== null && comp.accent_color === defaultBrand) {
			return { ...comp, accent_color: customBrand };
		}
		if (customError !== null && comp.accent_color === defaultError) {
			return { ...comp, accent_color: customError };
		}
		return comp;
	});
}

function capV2TextDisplayTotal(
	components: APIMessageComponent[],
	budget: { remaining: number },
): APIMessageComponent[] {
	const result: APIMessageComponent[] = [];
	for (const comp of components) {
		let next = comp;
		if (
			comp.type === ComponentType.TextDisplay &&
			typeof comp.content === "string"
		) {
			if (budget.remaining <= 0) continue;
			if (comp.content.length > budget.remaining) {
				const truncated = sliceSafe(comp.content, budget.remaining);
				if (truncated.trim().length === 0) {
					budget.remaining = 0;
					continue;
				}
				next = { ...next, content: truncated };
				budget.remaining -= truncated.length;
			} else {
				budget.remaining -= comp.content.length;
			}
		}
		if (comp.accessory) {
			const accessory = capV2TextDisplayTotal([comp.accessory], budget);
			if (accessory.length === 0) continue;
			next = { ...next, accessory: accessory[0] };
		}
		if (comp.components) {
			const children = capV2TextDisplayTotal(comp.components, budget);
			if (children.length === 0) continue;
			next = { ...next, components: children };
		}
		if (comp.type === ComponentType.Collapsible && Array.isArray(comp.items)) {
			const items: APICollapsibleItem[] = [];
			for (const item of comp.items as APICollapsibleItem[]) {
				const children = Array.isArray(item.components)
					? capV2TextDisplayTotal(item.components, budget)
					: [];
				if (children.length > 0) {
					items.push({ ...item, components: children });
				}
			}
			if (items.length === 0) continue;
			next = { ...next, items };
		}
		if (
			comp.type === ComponentType.OverflowMenu &&
			Array.isArray(comp.groups)
		) {
			const groups: APIOverflowMenuGroup[] = [];
			for (const group of comp.groups as APIOverflowMenuGroup[]) {
				const children = Array.isArray(group.components)
					? capV2TextDisplayTotal(group.components, budget)
					: [];
				if (children.length > 0) {
					groups.push({ ...group, components: children });
				}
			}
			if (groups.length === 0) continue;
			next = { ...next, groups };
		}
		result.push(next);
	}
	return result;
}

function assertUniqueCustomIds(components: APIMessageComponent[]): void {
	const seen = new Set<string>();
	const visit = (comp: APIMessageComponent): void => {
		if (typeof comp.custom_id === "string" && comp.custom_id.length > 0) {
			if (seen.has(comp.custom_id)) {
				throw new RangeError(
					`Duplicate custom_id "${comp.custom_id}" in message components.`,
				);
			}
			seen.add(comp.custom_id);
		}
		if (comp.accessory) visit(comp.accessory);
		if (Array.isArray(comp.components)) {
			for (const child of comp.components) visit(child);
		}
		if (comp.type === ComponentType.Collapsible && Array.isArray(comp.items)) {
			for (const item of comp.items as APICollapsibleItem[]) {
				if (Array.isArray(item.components)) {
					for (const child of item.components) visit(child);
				}
			}
		}
		if (
			comp.type === ComponentType.OverflowMenu &&
			Array.isArray(comp.groups)
		) {
			for (const group of comp.groups as APIOverflowMenuGroup[]) {
				if (Array.isArray(group.components)) {
					for (const child of group.components) visit(child);
				}
			}
		}
	};
	for (const comp of components) visit(comp);
}

function validateLegacyComponents(components: APIMessageComponent[]): void {
	if (components.length > LEGACY_MAX_ROWS) {
		throw new RangeError(
			`Legacy message supports at most ${LEGACY_MAX_ROWS} action rows (got ${components.length}).`,
		);
	}
	let total = 0;
	for (const [index, row] of components.entries()) {
		if (!row || row.type !== ComponentType.ActionRow) {
			throw new TypeError(
				`Legacy message components[${index}] must be an ActionRow.`,
			);
		}
		if (!Array.isArray(row.components) || row.components.length < 1) {
			throw new RangeError(
				`Legacy message action row ${index} must contain 1-5 components.`,
			);
		}
		if (row.components.length > 5) {
			throw new RangeError(
				`Legacy message action row ${index} supports at most 5 components.`,
			);
		}
		for (const [childIndex, child] of row.components.entries()) {
			if (!child || !LEGACY_CHILD_TYPES.has(child.type)) {
				throw new TypeError(
					`Legacy message components[${index}].components[${childIndex}] has invalid type ${String(child?.type)}.`,
				);
			}
			if (
				child.type === ComponentType.Button &&
				child.style === ButtonStyle.Premium
			) {
				throw new TypeError(
					`Legacy message components[${index}].components[${childIndex}]: premium buttons are not supported in legacy messages.`,
				);
			}
			if (LEGACY_SELECT_TYPES.has(child.type) && row.components.length > 1) {
				throw new TypeError(
					`Legacy message action row ${index}: a select menu must be alone in its row.`,
				);
			}
			validateComponentPayload(
				child,
				`components[${index}].components[${childIndex}]`,
			);
			total += 1;
		}
	}
	if (total > LEGACY_MAX_COMPONENTS) {
		throw new RangeError(
			`Legacy message supports at most ${LEGACY_MAX_COMPONENTS} components (got ${total}).`,
		);
	}
	assertUniqueCustomIds(components);
}

export function sanitizeMessageData<
	T extends {
		content?: string | null;
		embeds?: unknown[] | null;
		components?: APIMessageComponent[] | null;
		flags?: number;
		allowed_mentions?: unknown;
	},
>(data: T, userId?: string): T {
	let next: T = {
		...data,
		allowed_mentions: data.allowed_mentions ?? { parse: [] },
	};
	if (
		typeof data.content === "string" &&
		data.content.length > MESSAGE_CONTENT_MAX
	) {
		next = {
			...next,
			content: truncateText(data.content, MESSAGE_CONTENT_MAX),
		};
	}

	if (userId && Array.isArray(next.components)) {
		next = {
			...next,
			components: applyUserContainerColors(next.components, userId),
		};
	}

	const flags = typeof data.flags === "number" ? data.flags : 0;
	const isV2 = (flags & MessageFlags.IsComponentsV2) !== 0;
	if (isV2) {
		if (data.content !== undefined) {
			throw new TypeError(
				"IS_COMPONENTS_V2 messages cannot include content; use components only.",
			);
		}
		if (data.embeds !== undefined) {
			throw new TypeError(
				"IS_COMPONENTS_V2 messages cannot include embeds; use components only.",
			);
		}
		if (!Array.isArray(data.components) || data.components.length === 0) {
			throw new TypeError(
				"IS_COMPONENTS_V2 messages require at least one component.",
			);
		}
		let comps = next.components!;
		for (const [index, comp] of comps.entries()) {
			validateComponentPayload(comp, `components[${index}]`);
		}
		assertUniqueCustomIds(comps);
		if (countComponents(comps) > COMPONENTS_V2_MAX) {
			comps = capComponentsTree(comps, {
				remaining: COMPONENTS_V2_MAX,
			});
		}
		comps = capV2TextDisplayTotal(comps, { remaining: V2_TEXT_MAX });
		if (comps.length === 0) {
			throw new TypeError(
				"IS_COMPONENTS_V2 message has no components after applying size limits.",
			);
		}
		next = { ...next, components: comps };
	} else if (Array.isArray(next.components) && next.components.length > 0) {
		validateLegacyComponents(next.components);
	}

	return next;
}
