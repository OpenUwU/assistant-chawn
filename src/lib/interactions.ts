/**
 * Credits: The OpenUwU Project
 * Author:  @bre4d777 and collaborators
 * Project: Assistant Chawn
 * github.com/openUwU/assistant-chawn
 */

import { createHash, randomBytes } from "node:crypto";
import type { BotClient } from "../discord/client.js";
import { validateModalData } from "../discord/builders/validate.js";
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
	type RESTPostAPIApplicationCommandsJSONBody,
	ApplicationCommandOptionType,
	ButtonStyle,
	ComponentType,
	InteractionContextType,
	InteractionResponseType,
	MenuActionItemStyle,
	MessageFlags,
} from "../discord/types.js";
import { logger } from "../utils/logger.js";
import { MemoryCache } from "./cache.js";
import { sanitizeMessageData } from "./messageSanitize.js";

export { sanitizeMessageData } from "./messageSanitize.js";

const CUSTOM_ID_MAX_LENGTH = 100;
const CUSTOM_ID_TTL_MS = 15 * 60 * 1000;
const REF_PREFIX = "~ref:";
const HASH_REF_PREFIX = "~h:";
const FOLLOWUP_LIMIT_USER_INSTALL_ONLY = 5;
const SEND_MESSAGES_PERMISSION = 1n << 11n;

/**
 * Overflow custom-id payloads are cached in-process only. This is sufficient
 * for the single-process bot runtime; a worker restart or multi-process
 * deployment loses outstanding overflow references. Cache misses are logged
 * and counted so that limitation is observable.
 */
const customIdCache = new MemoryCache<string>(60_000);
let customIdCacheMisses = 0;

export function getCustomIdCacheMissCount(): number {
	return customIdCacheMisses;
}

export function resetCustomIdCacheMisses(): void {
	customIdCacheMisses = 0;
}

/** Cut text to `max` code units without splitting a surrogate pair. */
function sliceSafe(str: string, max: number): string {
	if (str.length <= max) return str;
	let end = Math.max(0, max);
	const lastCode = str.charCodeAt(end - 1);
	if (lastCode >= 0xd800 && lastCode <= 0xdbff) end -= 1;
	return str.slice(0, end);
}

export interface InteractionResponseState {
	initialResponded: boolean;
	deferred: boolean;
	deferredEphemeral: boolean;
	deferredUpdate: boolean;
	followUpCount: number;
}

const responseStates = new WeakMap<APIInteraction, InteractionResponseState>();

export function getInteractionResponseState(
	interaction: APIInteraction,
): InteractionResponseState {
	let state = responseStates.get(interaction);
	if (!state) {
		state = {
			initialResponded: false,
			deferred: false,
			deferredEphemeral: false,
			deferredUpdate: false,
			followUpCount: 0,
		};
		responseStates.set(interaction, state);
	}
	return state;
}

export function isInteractionAcknowledged(
	interaction: APIInteraction,
): boolean {
	return getInteractionResponseState(interaction).initialResponded;
}

function requireUnacknowledged(
	interaction: APIInteraction,
	action: string,
): InteractionResponseState {
	const state = getInteractionResponseState(interaction);
	if (state.initialResponded) {
		throw new Error(
			`Interaction ${interaction.id} was already acknowledged; cannot ${action}.`,
		);
	}
	return state;
}

export interface InteractionAuthorization {
	/** Raw `context` value from the interaction, if Discord supplied it. */
	context: InteractionContextType | null;
	/** `app_permissions` parsed as a bitfield (0n when absent/invalid). */
	appPermissions: bigint;
	authorizingIntegrationOwners: Readonly<Record<string, string>>;
	authorizingUserId: string | null;
	guildOwnerId: string | null;
	/** True when `authorizing_integration_owners` contains USER_INSTALL only. */
	isUserInstallOnly: boolean;
	/** Whether a non-ephemeral response is permitted in this surface. */
	canSendNonEphemeral: boolean;
}

const authorizationCache = new WeakMap<
	APIInteraction,
	InteractionAuthorization
>();

function parseAppPermissions(raw: unknown): bigint {
	if (typeof raw !== "string" || !/^\d+$/.test(raw.trim())) return 0n;
	try {
		return BigInt(raw.trim());
	} catch {
		return 0n;
	}
}

export function getInteractionAuthorization(
	interaction: APIInteraction,
): InteractionAuthorization {
	const cached = authorizationCache.get(interaction);
	if (cached) return cached;

	const owners =
		interaction.authorizing_integration_owners &&
		typeof interaction.authorizing_integration_owners === "object"
			? interaction.authorizing_integration_owners
			: {};
	const context = interaction.context ?? null;
	const effectiveContext =
		context ??
		(interaction.guild_id
			? InteractionContextType.Guild
			: InteractionContextType.BotDM);
	const appPermissions = parseAppPermissions(interaction.app_permissions);
	const hasUserInstall =
		typeof owners["1"] === "string" && owners["1"].length > 0;
	const hasGuildInstall =
		typeof owners["0"] === "string" && owners["0"].length > 0;
	const isUserInstallOnly = hasUserInstall && !hasGuildInstall;
	// Discord does not report SEND_MESSAGES for DM and group DM channels, so
	// only guild context depends on the permission check.
	// A user-install-only app is not a member of the guild, so Discord's
	// app_permissions is not a reliable source for SEND_MESSAGES there.
	// Attempt a public reply and fall back to ephemeral on a permission error.
	const needsSendPermission =
		effectiveContext === InteractionContextType.Guild && !isUserInstallOnly;
	const canSendNonEphemeral =
		!needsSendPermission ||
		(appPermissions & SEND_MESSAGES_PERMISSION) === SEND_MESSAGES_PERMISSION;
	const authorization: InteractionAuthorization = {
		context,
		appPermissions,
		authorizingIntegrationOwners: owners,
		authorizingUserId: hasUserInstall ? owners["1"] : null,
		guildOwnerId: hasGuildInstall && owners["0"] !== "0" ? owners["0"] : null,
		isUserInstallOnly,
		canSendNonEphemeral,
	};
	logger.debug(
		`Interaction auth: context=${context ?? "unknown"} app_permissions=${interaction.app_permissions ?? "none"} userInstallOnly=${isUserInstallOnly} canSendNonEphemeral=${canSendNonEphemeral}`,
	);
	authorizationCache.set(interaction, authorization);
	return authorization;
}

export function requiresEphemeralResponse(
	interaction: APIInteraction,
): boolean {
	return !getInteractionAuthorization(interaction).canSendNonEphemeral;
}

export interface CommandPolicyResult {
	allowed: boolean;
	reason?: string;
}

/**
 * Runtime guard matching the command's declared contexts and installation
 * types. Discord filters command visibility, but this protects against stale
 * registrations/config changes and keeps surface-specific commands gated.
 */
export function checkCommandInteractionPolicy(
	interaction: APIInteraction,
	command: { data?: RESTPostAPIApplicationCommandsJSONBody },
): CommandPolicyResult {
	const data = command.data;
	const contexts: number[] =
		Array.isArray(data?.contexts) && data.contexts.length > 0
			? (data.contexts as number[])
			: [
					InteractionContextType.Guild,
					InteractionContextType.BotDM,
					InteractionContextType.PrivateChannel,
				];
	if (
		interaction.context !== undefined &&
		!contexts.includes(interaction.context)
	) {
		return {
			allowed: false,
			reason: `context ${String(interaction.context)} is not enabled for this command`,
		};
	}

	const integrationTypes: number[] =
		Array.isArray(data?.integration_types) && data.integration_types.length > 0
			? (data.integration_types as number[])
			: [1];
	const owners = interaction.authorizing_integration_owners;
	if (owners && typeof owners === "object" && Object.keys(owners).length > 0) {
		const presentTypes = new Set<number>();
		for (const [key, value] of Object.entries(owners)) {
			if (typeof value !== "string" || value.length === 0) continue;
			const type = Number(key);
			if (Number.isInteger(type)) presentTypes.add(type);
		}
		if (
			presentTypes.size > 0 &&
			!integrationTypes.some((type) => presentTypes.has(type))
		) {
			return {
				allowed: false,
				reason: "installation context is not authorized for this command",
			};
		}
	}
	return { allowed: true };
}

function isPermissionError(err: unknown): boolean {
	if (!err || typeof err !== "object") return false;
	const candidate = err as {
		status?: unknown;
		code?: unknown;
		message?: unknown;
	};
	if (candidate.status === 403 || candidate.code === 50013) return true;
	return (
		typeof candidate.message === "string" &&
		/Missing Permissions|50013/i.test(candidate.message)
	);
}

function hasEphemeralFlag(flags: number | undefined): boolean {
	return ((flags ?? 0) & MessageFlags.Ephemeral) !== 0;
}

function withEphemeralFlag<T extends { flags?: number }>(data: T): T {
	if (hasEphemeralFlag(data.flags)) return data;
	return { ...data, flags: (data.flags ?? 0) | MessageFlags.Ephemeral };
}

/**
 * Build a custom_id string within Discord's 100-character limit.
 * Overflowing data payloads are stored in an in-memory TTL cache; if even
 * the action/user prefix cannot fit, a shortened key plus a cached hash
 * reference is used so this function never throws for oversized inputs.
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
	if (maxKeyLen >= 4) {
		const key = randomBytes(Math.ceil(maxKeyLen / 2))
			.toString("hex")
			.slice(0, Math.min(12, maxKeyLen));
		customIdCache.set(key, data, CUSTOM_ID_TTL_MS);
		return `${prefix}${key}`;
	}

	// Prefix itself is too long: shorten action/user but preserve a hash
	// reference that resolves to the original fields on a cache hit.
	const digest = createHash("sha256")
		.update(action)
		.update("\0")
		.update(userId)
		.update("\0")
		.update(data)
		.digest("base64url")
		.slice(0, 12);
	const marker = `${HASH_REF_PREFIX}${digest}`;
	const prefixBudget = CUSTOM_ID_MAX_LENGTH - marker.length - 2; // two colons
	const shortAction = sliceSafe(action || "a", Math.max(1, prefixBudget - 1));
	const userIdBudget = Math.max(1, prefixBudget - shortAction.length);
	const shortUser = sliceSafe(userId || "0", userIdBudget);
	customIdCache.set(
		`h:${digest}`,
		JSON.stringify({ action, userId, data }),
		CUSTOM_ID_TTL_MS,
	);
	return `${shortAction}:${shortUser}:${marker}`;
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
		const key = rawData.slice(REF_PREFIX.length);
		const cached = customIdCache.get(key);
		if (cached === undefined) {
			customIdCacheMisses += 1;
			logger.warn(
				`Custom ID reference cache miss for "${customId}" (process-local cache expired or restarted).`,
			);
			return null;
		}
		return { action, userId, data: cached };
	}

	if (rawData.startsWith(HASH_REF_PREFIX)) {
		const digest = rawData.slice(HASH_REF_PREFIX.length);
		const cached = customIdCache.get(`h:${digest}`);
		if (cached === undefined) {
			customIdCacheMisses += 1;
			logger.warn(
				`Hashed custom ID cache miss for "${customId}" (process-local cache expired or restarted).`,
			);
			return null;
		}
		try {
			const parsed = JSON.parse(cached) as {
				action?: unknown;
				userId?: unknown;
				data?: unknown;
			};
			if (
				typeof parsed.action === "string" &&
				typeof parsed.userId === "string" &&
				typeof parsed.data === "string"
			) {
				return {
					action: parsed.action,
					userId: parsed.userId,
					data: parsed.data,
				};
			}
		} catch {
			// fall through to miss handling
		}
		customIdCacheMisses += 1;
		logger.warn(`Malformed hashed custom ID cache entry for "${customId}".`);
		return null;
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

function getInteractionUserId(interaction: APIInteraction): string | undefined {
	return interaction.user?.id ?? interaction.member?.user.id;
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
	const state = requireUnacknowledged(interaction, "defer update");
	await client.rest.createInteractionResponse(
		interaction.id,
		interaction.token,
		{
			type: InteractionResponseType.DeferredUpdateMessage,
		},
	);
	state.initialResponded = true;
	state.deferred = true;
	state.deferredEphemeral = false;
	state.deferredUpdate = true;
}

export async function deferReply(
	interaction: APIInteraction,
	client: BotClient,
	ephemeral = false,
): Promise<void> {
	const state = requireUnacknowledged(interaction, "defer reply");
	let effectiveEphemeral = ephemeral || requiresEphemeralResponse(interaction);
	const send = async (isEphemeral: boolean) =>
		client.rest.createInteractionResponse(interaction.id, interaction.token, {
			type: InteractionResponseType.DeferredChannelMessageWithSource,
			data: isEphemeral ? { flags: MessageFlags.Ephemeral } : undefined,
		});
	try {
		await send(effectiveEphemeral);
	} catch (err) {
		if (!effectiveEphemeral && isPermissionError(err)) {
			logger.debug(
				`Non-ephemeral defer rejected (${(err as Error).message}); falling back to ephemeral for interaction ${interaction.id}.`,
			);
			effectiveEphemeral = true;
			await send(true);
		} else {
			throw err;
		}
	}
	state.initialResponded = true;
	state.deferred = true;
	state.deferredEphemeral = effectiveEphemeral;
	state.deferredUpdate = false;
}

export async function replyInteraction(
	interaction: APIInteraction,
	client: BotClient,
	data: APIInteractionResponseCallbackData,
	files?: AttachmentFile[],
): Promise<void> {
	const state = requireUnacknowledged(interaction, "send initial reply");
	const userId = getInteractionUserId(interaction);
	const sanitized = sanitizeMessageData(
		{ ...data } as APIInteractionResponseCallbackData,
		userId,
	);
	let effectiveEphemeral = hasEphemeralFlag(sanitized.flags);
	let payload = sanitized;
	if (requiresEphemeralResponse(interaction) && !effectiveEphemeral) {
		payload = withEphemeralFlag(sanitized);
		effectiveEphemeral = true;
	}
	const send = async (responseData: APIInteractionResponseCallbackData) =>
		client.rest.createInteractionResponse(
			interaction.id,
			interaction.token,
			{
				type: InteractionResponseType.ChannelMessageWithSource,
				data: responseData,
			},
			files,
		);
	try {
		await send(payload);
	} catch (err) {
		if (!effectiveEphemeral && isPermissionError(err)) {
			logger.debug(
				`Non-ephemeral reply rejected (${(err as Error).message}); falling back to ephemeral for interaction ${interaction.id}.`,
			);
			payload = withEphemeralFlag(sanitized);
			effectiveEphemeral = true;
			await send(payload);
		} else {
			throw err;
		}
	}
	state.initialResponded = true;
	state.deferred = false;
	state.deferredEphemeral = effectiveEphemeral;
	state.deferredUpdate = false;
}

export async function editReply(
	interaction: APIInteraction,
	client: BotClient,
	data: RESTPatchAPIInteractionOriginalResponseJSONBody,
	files?: AttachmentFile[],
): Promise<APIMessage> {
	const userId = getInteractionUserId(interaction);
	const result = await client.rest.editOriginalInteractionResponse(
		client.applicationId,
		interaction.token,
		sanitizeMessageData(data, userId),
		files,
	);
	getInteractionResponseState(interaction).initialResponded = true;
	return result;
}

export async function updateInteraction(
	interaction: APIInteraction,
	client: BotClient,
	data: APIInteractionResponseCallbackData,
	files?: AttachmentFile[],
): Promise<void> {
	const state = requireUnacknowledged(interaction, "update the message");
	const userId = getInteractionUserId(interaction);
	await client.rest.createInteractionResponse(
		interaction.id,
		interaction.token,
		{
			type: InteractionResponseType.UpdateMessage,
			data: sanitizeMessageData(
				{ ...data } as APIInteractionResponseCallbackData,
				userId,
			),
		},
		files,
	);
	state.initialResponded = true;
	state.deferred = false;
	state.deferredEphemeral = false;
	state.deferredUpdate = false;
}

export async function showModal(
	interaction: APIInteraction,
	client: BotClient,
	modalData: APIModalInteractionResponseCallbackData,
): Promise<void> {
	validateModalData(modalData);
	const state = requireUnacknowledged(interaction, "show modal");
	await client.rest.createInteractionResponse(
		interaction.id,
		interaction.token,
		{
			type: InteractionResponseType.Modal,
			data: modalData,
		} as unknown as APIInteractionResponse,
	);
	state.initialResponded = true;
	state.deferred = false;
	state.deferredEphemeral = false;
	state.deferredUpdate = false;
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

function findFocusedOptionData(
	options: APIApplicationCommandInteractionDataOption[] | undefined,
): APIApplicationCommandInteractionDataOption | null {
	if (!Array.isArray(options)) return null;
	for (const opt of options) {
		if (opt.focused) return opt;
		if (Array.isArray(opt.options)) {
			const nested = findFocusedOptionData(opt.options);
			if (nested) return nested;
		}
	}
	return null;
}

function findCommandOptionDefinition(
	options: unknown,
	name: string,
): { type?: ApplicationCommandOptionType } | null {
	if (!Array.isArray(options)) return null;
	for (const raw of options) {
		if (!raw || typeof raw !== "object") continue;
		const opt = raw as {
			name?: unknown;
			type?: ApplicationCommandOptionType;
			options?: unknown;
		};
		if (opt.name === name) return { type: opt.type };
		if (Array.isArray(opt.options)) {
			const nested = findCommandOptionDefinition(opt.options, name);
			if (nested) return nested;
		}
	}
	return null;
}

function resolveAutocompleteOptionType(
	interaction: APIInteraction,
	client: BotClient,
	focusedName: string | null,
): ApplicationCommandOptionType | null {
	const focused = findFocusedOptionData(interaction.data?.options);
	if (
		focused &&
		typeof focused.type === "number" &&
		Number.isInteger(focused.type)
	) {
		return focused.type;
	}
	if (!focusedName) return null;
	const resolved = client.resolveCommand(interaction);
	if (!resolved) return null;
	const definition = findCommandOptionDefinition(
		resolved.command.data?.options,
		focusedName,
	);
	return definition?.type ?? null;
}

function validateAutocompleteChoices(
	choices: APIApplicationCommandOptionChoice[],
	expectedType: ApplicationCommandOptionType | null,
): APIApplicationCommandOptionChoice[] {
	if (!Array.isArray(choices)) return [];
	if (
		expectedType !== null &&
		expectedType !== ApplicationCommandOptionType.String &&
		expectedType !== ApplicationCommandOptionType.Integer &&
		expectedType !== ApplicationCommandOptionType.Number
	) {
		logger.warn(
			`Autocomplete choices rejected: unsupported option type ${String(expectedType)}.`,
		);
		return [];
	}
	const out: APIApplicationCommandOptionChoice[] = [];
	const seen = new Set<string>();
	let dropped = 0;
	for (const raw of choices) {
		if (out.length >= 25) break;
		if (!raw || typeof raw !== "object") {
			dropped += 1;
			continue;
		}
		const nameRaw = (raw as { name?: unknown }).name;
		const valueRaw = (raw as { value?: unknown }).value;
		if (typeof nameRaw !== "string") {
			dropped += 1;
			continue;
		}
		const name = nameRaw.trim();
		if (name.length < 1 || name.length > 100) {
			dropped += 1;
			continue;
		}
		let value: string | number;
		const type =
			expectedType ??
			(typeof valueRaw === "string"
				? ApplicationCommandOptionType.String
				: typeof valueRaw === "number"
					? ApplicationCommandOptionType.Number
					: null);
		if (type === ApplicationCommandOptionType.String) {
			if (typeof valueRaw !== "string") {
				dropped += 1;
				continue;
			}
			if (valueRaw.length < 1 || valueRaw.length > 100) {
				dropped += 1;
				continue;
			}
			value = valueRaw;
		} else if (type === ApplicationCommandOptionType.Integer) {
			if (
				typeof valueRaw !== "number" ||
				!Number.isFinite(valueRaw) ||
				!Number.isInteger(valueRaw) ||
				!Number.isSafeInteger(valueRaw)
			) {
				dropped += 1;
				continue;
			}
			value = valueRaw;
		} else if (type === ApplicationCommandOptionType.Number) {
			if (typeof valueRaw !== "number" || !Number.isFinite(valueRaw)) {
				dropped += 1;
				continue;
			}
			value = valueRaw;
		} else {
			dropped += 1;
			continue;
		}
		const key = `${typeof value}:${String(value)}`;
		if (seen.has(key)) {
			dropped += 1;
			continue;
		}
		seen.add(key);
		out.push({ name, value });
	}
	if (dropped > 0) {
		logger.warn(
			`Autocomplete dropped ${dropped} invalid or duplicate choice(s) before responding.`,
		);
	}
	return out;
}

export async function respondAutocomplete(
	interaction: APIInteraction,
	client: BotClient,
	choices: APIApplicationCommandOptionChoice[],
): Promise<void> {
	const state = requireUnacknowledged(interaction, "respond to autocomplete");
	const focusedName = getFocusedOption(interaction)?.name ?? null;
	const expectedType = resolveAutocompleteOptionType(
		interaction,
		client,
		focusedName,
	);
	const sanitizedChoices = validateAutocompleteChoices(choices, expectedType);
	await client.rest.createInteractionResponse(
		interaction.id,
		interaction.token,
		{
			type: InteractionResponseType.ApplicationCommandAutocompleteResult,
			data: { choices: sanitizedChoices },
		} as unknown as APIInteractionResponse,
	);
	state.initialResponded = true;
}

export async function followUp(
	interaction: APIInteraction,
	client: BotClient,
	data: Parameters<BotClient["rest"]["createFollowupMessage"]>[2],
	files?: AttachmentFile[],
): Promise<unknown> {
	const state = getInteractionResponseState(interaction);
	const authorization = getInteractionAuthorization(interaction);
	if (
		authorization.isUserInstallOnly &&
		state.followUpCount >= FOLLOWUP_LIMIT_USER_INSTALL_ONLY
	) {
		logger.warn(
			`Follow-up limit (${FOLLOWUP_LIMIT_USER_INSTALL_ONLY}) reached for interaction ${interaction.id}; refusing additional follow-up.`,
		);
		throw new RangeError(
			`Interaction follow-up limit of ${FOLLOWUP_LIMIT_USER_INSTALL_ONLY} reached for user-installed apps.`,
		);
	}
	const userId = getInteractionUserId(interaction);
	state.followUpCount += 1;
	try {
		return await client.rest.createFollowupMessage(
			client.applicationId,
			interaction.token,
			sanitizeMessageData(
				data as Parameters<typeof sanitizeMessageData>[0],
				userId,
			) as Parameters<BotClient["rest"]["createFollowupMessage"]>[2],
			files,
		);
	} catch (err) {
		state.followUpCount = Math.max(0, state.followUpCount - 1);
		throw err;
	}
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
		comp.type === ComponentType.MenuActionItem &&
		(comp.style === MenuActionItemStyle.Default ||
			comp.style === MenuActionItemStyle.Danger ||
			comp.style === MenuActionItemStyle.Link);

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
		try {
			await editReply(interaction, client, errorPayload);
			return;
		} catch {
			// The deferred response can no longer be edited; fall back to a follow-up.
		}
		await followUp(interaction, client, errorPayload);
		return;
	}
	await replyInteraction(interaction, client, errorPayload);
}
