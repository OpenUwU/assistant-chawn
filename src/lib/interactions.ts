/**
 * Credits: The OpenUwU Project
 * Author:  @bre4d777 and collaborators
 * Project: Assistant Chawn
 * github.com/openUwU/assistant-chawn
 */

import { randomBytes } from "node:crypto";
import type { BotClient } from "../discord/client.js";
import {
	type APIApplicationCommandInteractionDataOption,
	type APIApplicationCommandOptionChoice,
	type APIAttachment,
	type APIInteraction,
	type APIInteractionResponse,
	type APIInteractionResponseCallbackData,
	type APIMessage,
	type APIMessageComponent,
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

const customIdCache = new MemoryCache<string>(60_000);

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

	const key = randomBytes(6).toString("hex");
	customIdCache.set(key, data, CUSTOM_ID_TTL_MS);
	return `${action}:${userId}:${REF_PREFIX}${key}`;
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
	await client.rest.createInteractionResponse(
		interaction.id,
		interaction.token,
		{
			type: InteractionResponseType.ChannelMessageWithSource,
			data,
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
	return client.rest.editOriginalInteractionResponse(
		client.applicationId,
		interaction.token,
		data,
		files,
	);
}

export async function updateInteraction(
	interaction: APIInteraction,
	client: BotClient,
	data: APIInteractionResponseCallbackData,
	files?: AttachmentFile[],
): Promise<void> {
	await client.rest.createInteractionResponse(
		interaction.id,
		interaction.token,
		{
			type: InteractionResponseType.UpdateMessage,
			data,
		},
		files,
	);
}

export async function respondAutocomplete(
	interaction: APIInteraction,
	client: BotClient,
	choices: APIApplicationCommandOptionChoice[],
): Promise<void> {
	await client.rest.createInteractionResponse(
		interaction.id,
		interaction.token,
		{
			type: InteractionResponseType.ApplicationCommandAutocompleteResult,
			data: { choices },
		} as unknown as APIInteractionResponse,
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

	return {
		...comp,
		...(isButton || isSelect ? { disabled: true } : {}),
		...(comp.components
			? { components: disableMessageComponents(comp.components) }
			: {}),
		...(comp.accessory ? { accessory: disableComponent(comp.accessory) } : {}),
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
		if (deferred) {
			try {
				await editReply(interaction, client, updateData);
			} catch {
				// Ignore if the original message was deleted or can no longer be edited
			}
		} else {
			await updateInteraction(interaction, client, updateData);
		}
		await client.rest.createFollowupMessage(
			client.applicationId,
			interaction.token,
			errorPayload,
		);
		return;
	}

	if (deferred) {
		await client.rest.createFollowupMessage(
			client.applicationId,
			interaction.token,
			errorPayload,
		);
	} else {
		await replyInteraction(interaction, client, errorPayload);
	}
}
