/**
 * Credits: The OpenUwU Project
 * Author:  @bre4d777 and collaborators
 * Project: Assistant Chawn
 * github.com/openUwU/assistant-chawn
 */

import { randomBytes } from "node:crypto";
import type { BotClient } from "../discord/client.js";
import { getUserBrandColor, getUserErrorColor } from "../db/users.js";
import { getBrandColor, getErrorColor } from "../utils/components.js";
import {
	type APICollapsibleItem,
	type APIApplicationCommandInteractionDataOption,
	type APIApplicationCommandOptionChoice,
	type APIAttachment,
	type APIInteraction,
	type APIInteractionResponse,
	type APIInteractionResponseCallbackData,
	type APIMessage,
	type APIMessageComponent,
	type APIModalInteractionResponseCallbackData,
	type APIOverflowMenuGroup,
	type APIUser,
	type AttachmentFile,
	type RESTPatchAPIInteractionOriginalResponseJSONBody,
	ApplicationCommandOptionType,
	ButtonStyle,
	ComponentType,
	InteractionResponseType,
	MessageFlags,
} from "../discord/types.js";
import { MemoryCache } from "./cache.js";

const CUSTOM_ID_MAX_LENGTH = 100;
const CUSTOM_ID_TTL_MS = 15 * 60 * 1000;
const REF_PREFIX = "~ref:";
const MESSAGE_CONTENT_MAX = 2000;
const COMPONENTS_V2_MAX = 40;

const customIdCache = new MemoryCache<string>(60_000);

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
	return components.map((comp) => {
		let next = comp;
		if (
			comp.type === ComponentType.TextDisplay &&
			typeof comp.content === "string"
		) {
			if (budget.remaining <= 0) {
				next = { ...next, content: "\u200b" };
			} else if (comp.content.length > budget.remaining) {
				next = {
					...next,
					content: sliceSafe(comp.content, budget.remaining) || "\u200b",
				};
				budget.remaining = 0;
			} else {
				budget.remaining -= comp.content.length;
			}
		}
		if (comp.accessory) {
			next = {
				...next,
				accessory: capV2TextDisplayTotal([comp.accessory], budget)[0],
			};
		}
		if (comp.components) {
			next = {
				...next,
				components: capV2TextDisplayTotal(comp.components, budget),
			};
		}
		if (comp.type === ComponentType.Collapsible && Array.isArray(comp.items)) {
			next = {
				...next,
				items: (comp.items as APICollapsibleItem[]).map((item) => ({
					...item,
					components: Array.isArray(item.components)
						? capV2TextDisplayTotal(item.components, budget)
						: [],
				})),
			};
		}
		return next;
	});
}

function sanitizeMessageData<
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

	const isV2 = ((data.flags ?? 0) & MessageFlags.IsComponentsV2) !== 0;
	if (isV2) {
		if ("content" in next) {
			delete next.content;
		}
		if ("embeds" in next) {
			delete next.embeds;
		}
		if (Array.isArray(next.components)) {
			let comps = next.components;
			if (countComponents(comps) > COMPONENTS_V2_MAX) {
				comps = capComponentsTree(comps, {
					remaining: COMPONENTS_V2_MAX,
				});
			}
			next = {
				...next,
				components: capV2TextDisplayTotal(comps, { remaining: 4000 }),
			};
		}
	}

	return next;
}

/**
 * Build a custom_id string within Discord's 100-character limit.
 * Overflowing data payloads are stored in an in-memory TTL cache.
 */
export function buildCustomId(
	action: string,
	userId: string,
	data = "",
): string {
	const full = `${action}:${userId}:${data}`;
	if (full.length <= CUSTOM_ID_MAX_LENGTH) {
		return full;
	}

	const prefix = `${action}:${userId}:${REF_PREFIX}`;
	const maxKeyLen = CUSTOM_ID_MAX_LENGTH - prefix.length;
	if (maxKeyLen < 4) {
		throw new RangeError(
			`buildCustomId: action "${action}" and userId "${userId}" exceed ${CUSTOM_ID_MAX_LENGTH} chars.`,
		);
	}
	const key = randomBytes(Math.ceil(maxKeyLen / 2))
		.toString("hex")
		.slice(0, Math.min(12, maxKeyLen));
	customIdCache.set(key, data, CUSTOM_ID_TTL_MS);
	return `${prefix}${key}`;
}

/**
 * Parse a custom_id built by buildCustomId, resolving cached payloads if needed.
 */
export function parseCustomId(
	customId: string,
): { action: string; userId: string; data: string } | null {
	const firstColon = customId.indexOf(":");
	if (firstColon === -1) {
		return null;
	}

	const secondColon = customId.indexOf(":", firstColon + 1);
	if (secondColon === -1) {
		return {
			action: customId.slice(0, firstColon),
			userId: customId.slice(firstColon + 1),
			data: "",
		};
	}

	const action = customId.slice(0, firstColon);
	const userId = customId.slice(firstColon + 1, secondColon);
	const rawData = customId.slice(secondColon + 1);

	if (rawData.startsWith(REF_PREFIX)) {
		const cached = customIdCache.get(rawData.slice(REF_PREFIX.length));
		if (cached === undefined) {
			return null;
		}
		return { action, userId, data: cached };
	}

	return { action, userId, data: rawData };
}

export function getInteractionUser(interaction: APIInteraction): APIUser {
	const user = interaction.user ?? interaction.member?.user;
	if (!user) {
		throw new Error("Interaction does not contain a user");
	}
	return user;
}

function getResolvedOptions(
	interaction: APIInteraction,
): APIApplicationCommandInteractionDataOption[] {
	const options = interaction.data?.options;
	if (!options || options.length === 0) {
		return [];
	}

	const first = options[0];
	if (first.type === ApplicationCommandOptionType.SubCommandGroup) {
		return first.options?.[0]?.options ?? [];
	}
	if (first.type === ApplicationCommandOptionType.SubCommand) {
		return first.options ?? [];
	}

	return options;
}

function findOption(
	interaction: APIInteraction,
	name: string,
): APIApplicationCommandInteractionDataOption | undefined {
	return getResolvedOptions(interaction).find((opt) => opt.name === name);
}

export function getSubcommand(interaction: APIInteraction): string | null {
	const first = interaction.data?.options?.[0];
	if (!first) {
		return null;
	}

	if (first.type === ApplicationCommandOptionType.SubCommand) {
		return first.name;
	}
	if (first.type === ApplicationCommandOptionType.SubCommandGroup) {
		return first.options?.[0]?.name ?? null;
	}

	return null;
}

export function getStringOption(
	interaction: APIInteraction,
	name: string,
): string | null {
	const opt = findOption(interaction, name);
	return typeof opt?.value === "string" ? opt.value : null;
}

export function getIntegerOption(
	interaction: APIInteraction,
	name: string,
): number | null {
	const opt = findOption(interaction, name);
	return typeof opt?.value === "number" ? opt.value : null;
}

export function getBooleanOption(
	interaction: APIInteraction,
	name: string,
): boolean | null {
	const opt = findOption(interaction, name);
	return typeof opt?.value === "boolean" ? opt.value : null;
}

export function getUserOption(
	interaction: APIInteraction,
	name: string,
): APIUser | null {
	const opt = findOption(interaction, name);
	if (typeof opt?.value !== "string") {
		return null;
	}
	return interaction.data?.resolved?.users?.[opt.value] ?? null;
}

export function getAttachmentOption(
	interaction: APIInteraction,
	name: string,
): APIAttachment | null {
	const opt = findOption(interaction, name);
	if (typeof opt?.value !== "string") {
		return null;
	}
	return interaction.data?.resolved?.attachments?.[opt.value] ?? null;
}

export function getFocusedOption(
	interaction: APIInteraction,
): { name: string; value: string } | null {
	const opt = getResolvedOptions(interaction).find((o) => o.focused);
	if (!opt) {
		return null;
	}
	return { name: opt.name, value: String(opt.value ?? "") };
}

export async function deferUpdate(
	interaction: APIInteraction,
	client: BotClient,
): Promise<void> {
	await client.rest.createInteractionResponse(
		interaction.id,
		interaction.token,
		{
			type: InteractionResponseType.DeferredUpdateMessage,
		},
	);
}

export async function deferReply(
	interaction: APIInteraction,
	client: BotClient,
	ephemeral = false,
): Promise<void> {
	await client.rest.createInteractionResponse(
		interaction.id,
		interaction.token,
		{
			type: InteractionResponseType.DeferredChannelMessageWithSource,
			data: ephemeral ? { flags: MessageFlags.Ephemeral } : undefined,
		},
	);
}

export async function replyInteraction(
	interaction: APIInteraction,
	client: BotClient,
	data: APIInteractionResponseCallbackData,
	files?: AttachmentFile[],
): Promise<void> {
	const userId = interaction.user?.id ?? interaction.member?.user.id;
	await client.rest.createInteractionResponse(
		interaction.id,
		interaction.token,
		{
			type: InteractionResponseType.ChannelMessageWithSource,
			data: sanitizeMessageData(data, userId),
		},
		files,
	);
}

export async function editReply(
	interaction: APIInteraction,
	client: BotClient,
	data: RESTPatchAPIInteractionOriginalResponseJSONBody,
	files?: AttachmentFile[],
): Promise<APIMessage> {
	const userId = interaction.user?.id ?? interaction.member?.user.id;
	return client.rest.editOriginalInteractionResponse(
		client.applicationId,
		interaction.token,
		sanitizeMessageData(data, userId),
		files,
	);
}

export async function updateInteraction(
	interaction: APIInteraction,
	client: BotClient,
	data: APIInteractionResponseCallbackData,
	files?: AttachmentFile[],
): Promise<void> {
	const userId = interaction.user?.id ?? interaction.member?.user.id;
	await client.rest.createInteractionResponse(
		interaction.id,
		interaction.token,
		{
			type: InteractionResponseType.UpdateMessage,
			data: sanitizeMessageData(data, userId),
		},
		files,
	);
}

export async function showModal(
	interaction: APIInteraction,
	client: BotClient,
	modalData: APIModalInteractionResponseCallbackData,
): Promise<void> {
	await client.rest.createInteractionResponse(
		interaction.id,
		interaction.token,
		{
			type: InteractionResponseType.Modal,
			data: modalData,
		} as unknown as APIInteractionResponse,
	);
}

export function getModalColorValue(
	interaction: APIInteraction,
	customId: string,
): number | null {
	const top = interaction.data?.components ?? [];
	for (const comp of top) {
		const inner = comp.type === ComponentType.Label ? comp.component : comp;
		if (
			inner &&
			inner.type === ComponentType.ColorPicker &&
			inner.custom_id === customId
		) {
			return typeof inner.value === "number" ? inner.value : null;
		}
		if (Array.isArray(comp.components)) {
			for (const child of comp.components) {
				if (
					child.type === ComponentType.ColorPicker &&
					child.custom_id === customId
				) {
					return typeof child.value === "number" ? child.value : null;
				}
			}
		}
	}
	return null;
}

export async function respondAutocomplete(
	interaction: APIInteraction,
	client: BotClient,
	choices: APIApplicationCommandOptionChoice[],
): Promise<void> {
	const sanitizedChoices = choices.slice(0, 25).map((choice) => ({
		name: sliceSafe(choice.name || String(choice.value) || "-", 100),
		value:
			typeof choice.value === "string"
				? sliceSafe(choice.value, 100)
				: choice.value,
	}));

	await client.rest.createInteractionResponse(
		interaction.id,
		interaction.token,
		{
			type: InteractionResponseType.ApplicationCommandAutocompleteResult,
			data: { choices: sanitizedChoices },
		} as unknown as APIInteractionResponse,
	);
}

export async function followUp(
	interaction: APIInteraction,
	client: BotClient,
	data: Parameters<BotClient["rest"]["createFollowupMessage"]>[2],
	files?: AttachmentFile[],
): Promise<unknown> {
	const userId = getInteractionUser(interaction)?.id;
	return client.rest.createFollowupMessage(
		client.applicationId,
		interaction.token,
		sanitizeMessageData(
			data as Parameters<typeof sanitizeMessageData>[0],
			userId,
		) as Parameters<BotClient["rest"]["createFollowupMessage"]>[2],
		files,
	);
}

function disableComponent(comp: APIMessageComponent): APIMessageComponent {
	const isButton =
		comp.type === ComponentType.Button && comp.style !== ButtonStyle.Link;
	const isSelect =
		comp.type === ComponentType.StringSelect ||
		comp.type === ComponentType.UserSelect ||
		comp.type === ComponentType.RoleSelect ||
		comp.type === ComponentType.MentionableSelect ||
		comp.type === ComponentType.ChannelSelect;
	const isMenuAction =
		comp.type === ComponentType.MenuActionItem && comp.style !== 2;

	return {
		...comp,
		...(isButton || isSelect || isMenuAction ? { disabled: true } : {}),
		...(comp.components
			? { components: disableMessageComponents(comp.components) }
			: {}),
		...(comp.accessory ? { accessory: disableComponent(comp.accessory) } : {}),
		...(comp.type === ComponentType.Collapsible && Array.isArray(comp.items)
			? {
					items: (comp.items as APICollapsibleItem[]).map((item) => ({
						...item,
						components: Array.isArray(item.components)
							? disableMessageComponents(item.components)
							: [],
					})),
				}
			: {}),
		...(comp.type === ComponentType.OverflowMenu && Array.isArray(comp.groups)
			? {
					groups: (comp.groups as APIOverflowMenuGroup[]).map((group) => ({
						...group,
						components: Array.isArray(group.components)
							? disableMessageComponents(group.components)
							: [],
					})),
				}
			: {}),
	};
}

export function disableMessageComponents(
	components: APIMessageComponent[],
): APIMessageComponent[] {
	return components.map(disableComponent);
}

export async function replyExpiredInteraction(
	interaction: APIInteraction,
	client: BotClient,
	errorComp: APIMessageComponent,
	deferred = true,
): Promise<void> {
	const errorPayload = {
		components: [errorComp],
		flags: MessageFlags.IsComponentsV2 | MessageFlags.Ephemeral,
	};

	const existing = interaction.message?.components;
	if (existing && existing.length > 0) {
		const isV2 =
			((interaction.message?.flags ?? 0) & MessageFlags.IsComponentsV2) !== 0;
		const updateData = {
			components: disableMessageComponents(existing),
			...(isV2 ? { flags: MessageFlags.IsComponentsV2 } : {}),
		};
		try {
			if (deferred) {
				await editReply(interaction, client, updateData);
			} else {
				await updateInteraction(interaction, client, updateData);
			}
		} catch {
			// Ignore if the original message was deleted or can no longer be edited
		}
		await followUp(interaction, client, errorPayload);
		return;
	}

	if (deferred) {
		await followUp(interaction, client, errorPayload);
	} else {
		await replyInteraction(interaction, client, errorPayload);
	}
}
