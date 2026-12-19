/**
 * Credits: The OpenUwU Project
 * Author:  @bre4d777 and collaborators
 * Project: Assistant Chawn
 * github.com/openUwU/assistant-chawn
 */

/**
 * Discord API v10 type definitions
 * Minimal subset needed for the bot's REST operations
 */

// Gateway types
export interface APIGateway {
	url: string;
}

export interface APIGatewayBot extends APIGateway {
	shards: number;
	session_start_limit: {
		total: number;
		remaining: number;
		reset_after: number;
		max_concurrency: number;
	};
}

// Application Command types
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

// Interaction Response types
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

export enum MessageFlags {
	Crossposted = 1 << 0,
	IsCrosspost = 1 << 1,
	SuppressEmbeds = 1 << 2,
	SourceMessageDeleted = 1 << 3,
	Urgent = 1 << 4,
	HasThread = 1 << 5,
	Ephemeral = 1 << 6,
	Loading = 1 << 7,
	FailedToMentionSomeRolesInThread = 1 << 8,
	SuppressNotifications = 1 << 12,
	IsVoiceMessage = 1 << 13,
	IsComponentsV2 = 1 << 15, // 32768
}

export enum InteractionType {
	Ping = 1,
	ApplicationCommand = 2,
	MessageComponent = 3,
	ApplicationCommandAutocomplete = 4,
	ModalSubmit = 5,
}

export enum ComponentType {
	ActionRow = 1,
	Button = 2,
	StringSelect = 3,
	TextInput = 4,
	UserSelect = 5,
	RoleSelect = 6,
	MentionableSelect = 7,
	ChannelSelect = 8,
	Section = 9,
	TextDisplay = 10,
	Thumbnail = 11,
	MediaGallery = 12,
	File = 13,
	Separator = 14,
	Container = 17,
	Label = 18,
	FileUpload = 19,
	RadioGroup = 21,
	CheckboxGroup = 22,
	Checkbox = 23,
	Collapsible = 24,
	OverflowMenu = 25,
	MenuActionItem = 26,
	ColorPicker = 28,
}

export enum ThumbnailSize {
	LargeResponsive = 0,
	Large = 1,
	MediumResponsive = 2,
	Medium = 3,
	Small = 4,
}

export enum MenuActionItemStyle {
	Default = 1,
	Danger = 2,
	Link = 3,
}

export enum ButtonStyle {
	Primary = 1,
	Secondary = 2,
	Success = 3,
	Danger = 4,
	Link = 5,
}

export enum SeparatorSpacingSize {
	Small = 1,
	Large = 2,
}

export interface APIEmbed {
	title?: string;
	description?: string;
	url?: string;
	timestamp?: string;
	color?: number;
	footer?: {
		text: string;
		icon_url?: string;
		proxy_icon_url?: string;
	};
	image?: {
		url: string;
		proxy_url?: string;
		height?: number;
		width?: number;
	};
	thumbnail?: {
		url: string;
		proxy_url?: string;
		height?: number;
		width?: number;
	};
	video?: {
		url?: string;
		proxy_url?: string;
		height?: number;
		width?: number;
	};
	provider?: {
		name?: string;
		url?: string;
	};
	author?: {
		name: string;
		url?: string;
		icon_url?: string;
		proxy_icon_url?: string;
	};
	fields?: {
		name: string;
		value: string;
		inline?: boolean;
	}[];
}

export interface APIAttachment {
	id: string;
	filename: string;
	description?: string;
	content_type?: string;
	size: number;
	url: string;
	proxy_url: string;
	height?: number | null;
	width?: number | null;
	ephemeral?: boolean;
	duration_secs?: number;
	waveform?: string;
}

export interface APIUnfurledMediaItem {
	url: string;
}

export interface APIMediaGalleryItem {
	media: APIUnfurledMediaItem;
	description?: string | null;
	spoiler?: boolean;
}

export interface APICollapsibleItem {
	label: string;
	description?: string;
	expanded?: boolean;
	components: APIMessageComponent[];
}

export interface APIOverflowMenuGroup {
	label?: string;
	components: APIMessageComponent[];
}

export interface APIMessageComponent {
	type: number;
	id?: number;
	style?: number;
	label?: string;
	content?: string;
	emoji?: {
		id?: string;
		name?: string;
		animated?: boolean;
	};
	custom_id?: string;
	url?: string;
	disabled?: boolean;
	components?: APIMessageComponent[];
	accessory?: APIMessageComponent;
	accent_color?: number | null;
	spoiler?: boolean;
	media?: APIUnfurledMediaItem;
	description?: string | null;
	size?: number;
	items?: (APIMediaGalleryItem | APICollapsibleItem)[];
	groups?: APIOverflowMenuGroup[];
	component?: APIMessageComponent;
	required?: boolean;
	default?: number;
	value?: number | string | boolean | null;
	divider?: boolean;
	spacing?: number;
	channel_types?: number[];
	options?: {
		label: string;
		value: string;
		description?: string;
		emoji?: {
			id?: string;
			name?: string;
			animated?: boolean;
		};
		default?: boolean;
	}[];
	placeholder?: string;
	min_values?: number;
	max_values?: number;
}

export interface APIAllowedMentions {
	parse?: ("roles" | "users" | "everyone")[];
	roles?: string[];
	users?: string[];
	replied_user?: boolean;
}

export interface APIInteractionResponseCallbackData {
	tts?: boolean;
	content?: string;
	embeds?: APIEmbed[];
	allowed_mentions?: APIAllowedMentions;
	flags?: number;
	components?: APIMessageComponent[];
	attachments?: { id: number; filename: string; description?: string }[];
}

export interface APIInteractionResponse {
	type: InteractionResponseType;
	data?: APIInteractionResponseCallbackData;
}

export interface APIMessage {
	id: string;
	channel_id: string;
	author: {
		id: string;
		username: string;
		discriminator: string;
		avatar: string | null;
		bot?: boolean;
		system?: boolean;
	};
	content: string;
	timestamp: string;
	edited_timestamp: string | null;
	tts: boolean;
	mention_everyone: boolean;
	mentions: unknown[];
	mention_roles: string[];
	mention_channels?: unknown[];
	attachments: APIAttachment[];
	embeds: APIEmbed[];
	reactions?: unknown[];
	nonce?: string | number;
	pinned: boolean;
	webhook_id?: string;
	type: number;
	activity?: unknown;
	application?: unknown;
	application_id?: string;
	message_reference?: unknown;
	flags?: number;
	referenced_message?: APIMessage | null;
	interaction?: unknown;
	thread?: unknown;
	components?: APIMessageComponent[];
	sticker_items?: unknown[];
	position?: number;
}

export interface RESTPostAPIInteractionFollowupJSONBody {
	content?: string;
	tts?: boolean;
	embeds?: APIEmbed[];
	allowed_mentions?: APIAllowedMentions;
	components?: APIMessageComponent[];
	flags?: number;
	attachments?: { id: number; filename: string; description?: string }[];
}

export interface RESTPatchAPIInteractionOriginalResponseJSONBody {
	content?: string | null;
	embeds?: APIEmbed[] | null;
	allowed_mentions?: APIAllowedMentions | null;
	components?: APIMessageComponent[] | null;
	attachments?: { id: number; filename: string; description?: string }[] | null;
	flags?: number;
}

// Modal types
export interface APIModalInteractionResponseCallbackData {
	custom_id: string;
	title: string;
	components: APIMessageComponent[];
}

export interface APIModalSubmitInteraction {
	type: InteractionResponseType.Modal;
	data: APIModalInteractionResponseCallbackData;
}

// Autocomplete types
export interface APIApplicationCommandOptionChoice {
	name: string;
	value: string | number;
}

export interface APICommandAutocompleteInteractionResponseCallbackData {
	choices: APIApplicationCommandOptionChoice[];
}

export interface APIAutocompleteInteraction {
	type: InteractionResponseType.ApplicationCommandAutocompleteResult;
	data: APICommandAutocompleteInteractionResponseCallbackData;
}

export interface APIUser {
	id: string;
	username: string;
	discriminator: string;
	global_name?: string | null;
	avatar: string | null;
	bot?: boolean;
	system?: boolean;
	banner?: string | null;
	accent_color?: number | null;
	public_flags?: number;
	primary_guild?: {
		identity_guild_id?: string | null;
		identity_enabled?: boolean | null;
		tag?: string | null;
		badge?: string | null;
	} | null;
}

export interface APIInvite {
	code: string;
	guild?: {
		id: string;
		name: string;
		icon: string | null;
		banner: string | null;
		description: string | null;
		verification_level?: number;
		vanity_url_code?: string | null;
		premium_subscription_count?: number;
		features?: string[];
	};
	channel?: {
		id: string;
		name: string | null;
		type: number;
	} | null;
	approximate_member_count?: number;
	approximate_presence_count?: number;
	expires_at?: string | null;
}

export interface APIApplicationCommandInteractionDataOption {
	name: string;
	type: ApplicationCommandOptionType;
	value?: string | number | boolean;
	options?: APIApplicationCommandInteractionDataOption[];
	focused?: boolean;
}

export interface APIInteractionDataResolved {
	users?: Record<string, APIUser>;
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
	channel_id?: string;
	user?: APIUser;
	member?: {
		user: APIUser;
		nick?: string | null;
		avatar?: string | null;
		roles?: string[];
		joined_at?: string;
	};
	token: string;
	version: number;
	message?: APIMessage;
	app_permissions?: string;
	locale?: string;
	context?: InteractionContextType;
	authorizing_integration_owners?: Record<string, string>;
}

export interface APIReadyDispatch {
	v: number;
	user: APIUser;
	session_id: string;
	resume_gateway_url?: string;
	application: {
		id: string;
		flags: number;
	};
}

export interface AttachmentFile {
	name: string;
	data: Uint8Array;
	contentType?: string;
}
