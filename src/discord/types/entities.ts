/**
 * Credits: The OpenUwU Project
 * Author:  @bre4d777 and collaborators
 * Project: Assistant Chawn
 * github.com/openUwU/assistant-chawn
 */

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

export interface APIGuildMember {
	user?: APIUser;
	nick?: string | null;
	avatar?: string | null;
	roles: string[];
	joined_at: string;
	permissions?: string;
}

export interface APIRole {
	id: string;
	name: string;
	color: number;
	position: number;
	permissions: string;
	managed: boolean;
	mentionable: boolean;
}

export interface APIChannel {
	id: string;
	type: number;
	guild_id?: string;
	name?: string | null;
	topic?: string | null;
	nsfw?: boolean;
	parent_id?: string | null;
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
