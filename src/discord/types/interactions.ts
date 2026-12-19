/**
 * Credits: The OpenUwU Project
 * Author:  @bre4d777 and collaborators
 * Project: Assistant Chawn
 * github.com/openUwU/assistant-chawn
 */

import type {
	APIApplicationCommandOptionChoice,
	ApplicationCommandOptionType,
	ApplicationCommandType,
	InteractionContextType,
} from "./commands.js";
import type { APIEmbed, APIMessageComponent } from "./components.js";
import type {
	APIChannel,
	APIGuildMember,
	APIRole,
	APIUser,
} from "./entities.js";
import type {
	APIAllowedMentions,
	APIAttachment,
	APIMessage,
	APIRESTAttachment,
} from "./messages.js";

export enum InteractionType {
	Ping = 1,
	ApplicationCommand = 2,
	MessageComponent = 3,
	ApplicationCommandAutocomplete = 4,
	ModalSubmit = 5,
}

export enum InteractionResponseType {
	Pong = 1,
	ChannelMessageWithSource = 4,
	DeferredChannelMessageWithSource = 5,
	DeferredUpdateMessage = 6,
	UpdateMessage = 7,
	ApplicationCommandAutocompleteResult = 8,
	Modal = 9,
	PremiumRequired = 10,
}

export interface APIInteractionResponseCallbackData {
	tts?: boolean;
	content?: string;
	embeds?: APIEmbed[];
	allowed_mentions?: APIAllowedMentions;
	flags?: number;
	components?: APIMessageComponent[];
	attachments?: APIRESTAttachment[];
}

export interface APIInteractionResponse {
	type: InteractionResponseType;
	data?: APIInteractionResponseCallbackData;
}

export interface APIModalInteractionResponseCallbackData {
	custom_id: string;
	title: string;
	components: APIMessageComponent[];
}

export interface APIModalInteractionResponse {
	type: InteractionResponseType.Modal;
	data: APIModalInteractionResponseCallbackData;
}

export type APIModalSubmitInteraction = APIModalInteractionResponse;

export interface APICommandAutocompleteInteractionResponseCallbackData {
	choices: APIApplicationCommandOptionChoice[];
}

export interface APICommandAutocompleteInteractionResponse {
	type: InteractionResponseType.ApplicationCommandAutocompleteResult;
	data: APICommandAutocompleteInteractionResponseCallbackData;
}

export type APIAutocompleteInteraction =
	APICommandAutocompleteInteractionResponse;

export interface APIApplicationCommandInteractionDataOption {
	name: string;
	type: ApplicationCommandOptionType;
	value?: string | number | boolean;
	options?: APIApplicationCommandInteractionDataOption[];
	focused?: boolean;
}

export interface APIInteractionDataResolved {
	users?: Record<string, APIUser>;
	members?: Record<string, APIGuildMember>;
	roles?: Record<string, APIRole>;
	channels?: Record<string, APIChannel>;
	messages?: Record<string, APIMessage>;
	attachments?: Record<string, APIAttachment>;
}

export interface APIInteractionData {
	id?: string;
	name?: string;
	type?: ApplicationCommandType;
	options?: APIApplicationCommandInteractionDataOption[];
	resolved?: APIInteractionDataResolved;
	custom_id?: string;
	component_type?: number;
	values?: string[];
	components?: APIMessageComponent[];
	target_id?: string;
}

export interface APIInteraction {
	id: string;
	application_id: string;
	type: InteractionType;
	data?: APIInteractionData;
	guild_id?: string;
	channel_id?: string;
	user?: APIUser;
	member?: {
		user: APIUser;
		nick?: string | null;
		avatar?: string | null;
		roles?: string[];
		joined_at?: string;
		permissions?: string;
	};
	token: string;
	version: number;
	message?: APIMessage;
	app_permissions?: string;
	locale?: string;
	guild_locale?: string;
	context?: InteractionContextType;
	authorizing_integration_owners?: Record<string, string>;
}
