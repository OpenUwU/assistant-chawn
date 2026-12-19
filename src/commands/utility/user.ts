/**
 * Credits: The OpenUwU Project
 * Author:  @bre4d777 and collaborators
 * Project: Assistant Chawn
 * github.com/openUwU/assistant-chawn
 */

import type { SupportedLocale } from "../../db/users.js";
import {
	mediaGallery,
	slashCommand,
	stringOption,
	userOption,
} from "../../discord/builders.js";
import type { Command } from "../../discord/client.js";
import {
	type APIMessageComponent,
	type APIUser,
	MessageFlags,
} from "../../discord/types.js";
import { resolveLocale, t } from "../../lib/i18n.js";
import {
	editReply,
	getInteractionUser,
	getStringOption,
	getUserOption,
} from "../../lib/interactions.js";
import {
	BRAND_COLOR,
	baseContainer,
	baseSection,
	errorContainer,
	TextDisplay,
	Thumbnail,
	ThumbnailSize,
} from "../../utils/components.js";

const DISCORD_EPOCH = 1420070400000;

const USER_FLAGS: Array<[number, string]> = [
	[1 << 0, "staff"],
	[1 << 1, "partner"],
	[1 << 2, "hypesquad"],
	[1 << 3, "bugHunter"],
	[1 << 6, "bravery"],
	[1 << 7, "brilliance"],
	[1 << 8, "balance"],
	[1 << 9, "earlySupporter"],
	[1 << 10, "teamUser"],
	[1 << 14, "bugHunterGold"],
	[1 << 16, "verifiedBot"],
	[1 << 17, "earlyVerifiedBotDev"],
	[1 << 18, "modAlumni"],
	[1 << 19, "httpBot"],
	[1 << 22, "activeDev"],
];

function getBadges(publicFlags = 0, locale: SupportedLocale = "en"): string {
	const badges = USER_FLAGS.filter(([bit]) => (publicFlags & bit) !== 0).map(
		([, key]) => t(locale, `utility.user.badges.${key}`),
	);
	return badges.join(", ") || t(locale, "utility.user.none");
}

function getAvatarUrl(user: APIUser): string {
	if (user.avatar) {
		const ext = user.avatar.startsWith("a_") ? "gif" : "png";
		return `https://cdn.discordapp.com/avatars/${user.id}/${user.avatar}.${ext}?size=1024`;
	}
	const defaultIndex =
		user.discriminator && user.discriminator !== "0"
			? Number(user.discriminator) % 5
			: Number((BigInt(user.id) >> 22n) % 6n);
	return `https://cdn.discordapp.com/embed/avatars/${defaultIndex}.png`;
}

function getBannerUrl(user: APIUser): string | null {
	if (!user.banner) {
		return null;
	}
	const ext = user.banner.startsWith("a_") ? "gif" : "png";
	return `https://cdn.discordapp.com/banners/${user.id}/${user.banner}.${ext}?size=1024`;
}

const SNOWFLAKE_RE = /^\d{17,20}$/;

const command: Command = {
	data: slashCommand(["utility", "user"], "view a Discord user's profile", [
		userOption("user", "the user to look up"),
		stringOption("id", "user ID to look up (works for any Discord user)"),
	]),
	cooldown: 8_000,

	execute: async (interaction, client) => {
		const locale = resolveLocale(interaction);
		const rawId = getStringOption(interaction, "id")?.trim();
		if (rawId !== undefined && !SNOWFLAKE_RE.test(rawId)) {
			await editReply(interaction, client, {
				components: [
					errorContainer(t(locale, "utility.user.invalidId"), locale),
				],
				flags: MessageFlags.IsComponentsV2,
			});
			return;
		}

		const targetId =
			rawId ??
			getUserOption(interaction, "user")?.id ??
			getInteractionUser(interaction).id;

		let fullUser: APIUser;
		try {
			fullUser = await client.rest.getUser(targetId);
		} catch {
			await editReply(interaction, client, {
				components: [
					errorContainer(t(locale, "utility.user.fetchError"), locale),
				],
				flags: MessageFlags.IsComponentsV2,
			});
			return;
		}

		const badges = getBadges(fullUser.public_flags, locale);
		const primaryGuild = fullUser.primary_guild;
		const tag =
			fullUser.discriminator && fullUser.discriminator !== "0"
				? `${fullUser.username}#${fullUser.discriminator}`
				: fullUser.username;
		const createdSec = Math.floor(
			(Number(BigInt(fullUser.id) >> 22n) + DISCORD_EPOCH) / 1000,
		);

		const yes = t(locale, "utility.user.yes");
		const no = t(locale, "utility.user.no");
		const identity = [
			`### ${fullUser.global_name ?? fullUser.username}`,
			fullUser.global_name
				? `**${t(locale, "utility.user.fields.username")}:** ${fullUser.username}`
				: null,
			`**${t(locale, "utility.user.fields.id")}:** \`${fullUser.id}\``,
			`**${t(locale, "utility.user.fields.tag")}:** ${tag}`,
			`**${t(locale, "utility.user.fields.bot")}:** ${fullUser.bot ? yes : no}`,
			fullUser.system
				? `**${t(locale, "utility.user.fields.system")}:** ${yes}`
				: null,
		]
			.filter(Boolean)
			.join("\n");

		const details = [
			`> **${t(locale, "utility.user.fields.created")}:** <t:${createdSec}:R> (<t:${createdSec}:D>)`,
			primaryGuild?.tag
				? `> **${t(locale, "utility.user.fields.serverTag")}:** ${primaryGuild.tag}${primaryGuild.identity_guild_id ? ` (\`${primaryGuild.identity_guild_id}\`)` : ""}`
				: null,
			`> **${t(locale, "utility.user.fields.badges")}:** ${badges}`,
		]
			.filter(Boolean)
			.join("\n");

		const sectionComponent = baseSection(
			[TextDisplay(identity), TextDisplay(details)],
			Thumbnail(
				t(locale, "utility.user.avatarAlt"),
				getAvatarUrl(fullUser),
				ThumbnailSize.Medium,
			),
		);

		const children: APIMessageComponent[] = [sectionComponent];
		const banner = getBannerUrl(fullUser);
		if (banner) {
			children.push(
				mediaGallery([
					{
						media: { url: banner },
						description: t(locale, "utility.user.bannerAlt"),
					},
				]),
			);
		}

		const resultContainer = baseContainer(
			children,
			fullUser.accent_color ?? BRAND_COLOR,
		);

		await editReply(interaction, client, {
			components: [resultContainer],
			flags: MessageFlags.IsComponentsV2,
		});
	},
};

export default command;
