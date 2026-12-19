/**
 * Credits: The OpenUwU Project
 * Author:  @bre4d777 and collaborators
 * Project: Assistant Chawn
 * github.com/openUwU/assistant-chawn
 */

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

export enum TextInputStyle {
	Short = 1,
	Paragraph = 2,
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
	Premium = 6,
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

export interface APISelectDefaultValue {
	id: string;
	type: "user" | "role" | "channel";
}

export interface APIMessageComponent {
	type: ComponentType | number;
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
	sku_id?: string;
	disabled?: boolean;
	components?: APIMessageComponent[];
	accessory?: APIMessageComponent;
	accent_color?: number | null;
	spoiler?: boolean;
	media?: APIUnfurledMediaItem;
	file?: APIUnfurledMediaItem;
	description?: string | null;
	size?: number;
	items?: (APIMediaGalleryItem | APICollapsibleItem)[];
	groups?: APIOverflowMenuGroup[];
	component?: APIMessageComponent;
	required?: boolean;
	default?: number | boolean;
	value?: number | string | boolean | null;
	values?: string[];
	checked?: boolean;
	divider?: boolean;
	spacing?: number;
	channel_types?: number[];
	file_types?: string[];
	default_values?: APISelectDefaultValue[];
	min_length?: number;
	max_length?: number;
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
