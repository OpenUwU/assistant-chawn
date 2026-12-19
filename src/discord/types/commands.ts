/**
 * Credits: The OpenUwU Project
 * Author:  @bre4d777 and collaborators
 * Project: Assistant Chawn
 * github.com/openUwU/assistant-chawn
 */

export enum ApplicationCommandType {
	ChatInput = 1,
	User = 2,
	Message = 3,
}

export enum ApplicationCommandOptionType {
	SubCommand = 1,
	SubCommandGroup = 2,
	String = 3,
	Integer = 4,
	Boolean = 5,
	User = 6,
	Channel = 7,
	Role = 8,
	Mentionable = 9,
	Number = 10,
	Attachment = 11,
}

export interface ApplicationCommandOptionChoice {
	name: string;
	name_localizations?: Record<string, string>;
	value: string | number;
}

export type APIApplicationCommandOptionChoice = ApplicationCommandOptionChoice;

export interface ApplicationCommandOption {
	type: ApplicationCommandOptionType;
	name: string;
	name_localizations?: Record<string, string>;
	description: string;
	description_localizations?: Record<string, string>;
	required?: boolean;
	choices?: ApplicationCommandOptionChoice[];
	options?: ApplicationCommandOption[];
	autocomplete?: boolean;
	min_value?: number;
	max_value?: number;
	min_length?: number;
	max_length?: number;
	channel_types?: number[];
	file_types?: string[];
}

export enum ApplicationIntegrationType {
	GuildInstall = 0,
	UserInstall = 1,
}

export enum InteractionContextType {
	Guild = 0,
	BotDM = 1,
	PrivateChannel = 2,
}

export interface RESTPostAPIApplicationCommandsJSONBody {
	name: string;
	name_localizations?: Record<string, string>;
	description: string;
	description_localizations?: Record<string, string>;
	type?: ApplicationCommandType;
	options?: ApplicationCommandOption[];
	default_member_permissions?: string | null;
	dm_permission?: boolean;
	default_permission?: boolean;
	nsfw?: boolean;
	integration_types?: ApplicationIntegrationType[];
	contexts?: InteractionContextType[];
}

export interface APIApplicationCommand extends RESTPostAPIApplicationCommandsJSONBody {
	id: string;
	application_id: string;
	version: string;
	guild_id?: string;
}
