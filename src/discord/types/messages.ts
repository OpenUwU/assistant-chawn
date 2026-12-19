/**
 * Credits: The OpenUwU Project
 * Author:  @bre4d777 and collaborators
 * Project: Assistant Chawn
 * github.com/openUwU/assistant-chawn
 */

import type { APIEmbed, APIMessageComponent } from "./components.js";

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

export interface APIRESTAttachment {
	id: number | string;
	filename: string;
	description?: string;
}

export interface APIAllowedMentions {
	parse?: ("roles" | "users" | "everyone")[];
	roles?: string[];
	users?: string[];
	replied_user?: boolean;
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
	attachments?: APIRESTAttachment[];
}

export interface RESTPatchAPIInteractionOriginalResponseJSONBody {
	content?: string | null;
	embeds?: APIEmbed[] | null;
	allowed_mentions?: APIAllowedMentions | null;
	components?: APIMessageComponent[] | null;
	attachments?: APIRESTAttachment[] | null;
	flags?: number;
}

export interface AttachmentFile {
	name: string;
	data: Uint8Array;
	contentType?: string;
}
