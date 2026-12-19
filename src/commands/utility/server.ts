/**
 * Credits: The OpenUwU Project
 * Author:  @bre4d777 and collaborators
 * Project: Assistant Chawn
 * github.com/openUwU/assistant-chawn
 */

import { randomBytes } from "node:crypto";
import type { SupportedLocale } from "../../db/users.js";
import {
	mediaGallery,
	slashCommand,
	stringOption,
} from "../../discord/builders.js";
import type { Command } from "../../discord/client.js";
import {
	type APIInvite,
	type APIMessageComponent,
	MessageFlags,
} from "../../discord/types.js";
import { MemoryCache } from "../../lib/cache.js";
import { resolveLocale, t } from "../../lib/i18n.js";
import {
	buildCustomId,
	editReply,
	getInteractionUser,
	getStringOption,
} from "../../lib/interactions.js";
import {
	ActionRow,
	baseContainer,
	baseSection,
	Collapsible,
	errorContainer,
	Separator,
	secondaryButton,
	TextDisplay,
	Thumbnail,
	ThumbnailSize,
} from "../../utils/components.js";

export const SERVER_CACHE_TTL_MS = 5 * 60 * 1000;

export interface ServerSession {
	guildName: string;
	description: string;
	iconUrl: string | null;
	bannerUrl: string | null;
	infoText: string;
	features: string[];
}

export const serverCache = new MemoryCache<ServerSession>(60_000);

const KNOWN_VERIFICATION_LEVELS = new Set([0, 1, 2, 3, 4]);

function formatVerificationLevel(
	level: number | undefined,
	locale: SupportedLocale,
): string {
	if (level === undefined) {
		return t(locale, "utility.server.none");
	}
	if (KNOWN_VERIFICATION_LEVELS.has(level)) {
		return t(locale, `utility.server.verificationLevels.${level}`);
	}
	return String(level);
}

const FEATURE_CATEGORIES: Record<string, string[]> = {
	Verification: ["VERIFIED", "PARTNERED", "DEVELOPER_SUPPORT_SERVER"],
	Discovery: [
		"COMMUNITY",
		"DISCOVERABLE",
		"FEATURABLE",
		"PREVIEW_ENABLED",
		"WELCOME_SCREEN_ENABLED",
	],
	Monetization: [
		"CREATOR_MONETIZABLE_PROVISIONAL",
		"CREATOR_STORE_PAGE",
		"ROLE_SUBSCRIPTIONS_ENABLED",
		"ROLE_SUBSCRIPTIONS_AVAILABLE_FOR_PURCHASE",
		"TICKETED_EVENTS_ENABLED",
	],
	Cosmetics: [
		"ANIMATED_BANNER",
		"ANIMATED_ICON",
		"BANNER",
		"INVITE_SPLASH",
		"ROLE_ICONS",
		"ENHANCED_ROLE_COLORS",
		"VANITY_URL",
	],
	Audio: ["VIP_REGIONS", "SOUNDBOARD", "MORE_SOUNDBOARD"],
	Moderation: [
		"AUTO_MODERATION",
		"MEMBER_VERIFICATION_GATE_ENABLED",
		"RAID_ALERTS_DISABLED",
		"INVITES_DISABLED",
	],
	Other: [
		"NEWS",
		"MORE_STICKERS",
		"GUESTS_ENABLED",
		"GUILD_TAGS",
		"APPLICATION_COMMAND_PERMISSIONS_V2",
	],
};

const KNOWN_FEATURE_KEYS = new Set<string>(
	Object.values(FEATURE_CATEGORIES).flat(),
);

function extractInviteCode(input: string): string | null {
	const trimmed = input.trim();
	const urlMatch = trimmed.match(
		/^(?:https?:\/\/)?(?:(?:www|ptb|canary)\.)?(?:discord\.gg\/|discord(?:app)?\.com\/invite\/)([a-zA-Z0-9-]{2,64})(?:[/?#].*)?$/i,
	);
	if (urlMatch) {
		return urlMatch[1];
	}
	if (/^[a-zA-Z0-9-]{2,64}$/.test(trimmed)) {
		return trimmed;
	}
	return null;
}

function truncate(text: string, length: number): string {
	if (text.length > length) return `${text.slice(0, length - 3)}...`;
	return text;
}

function formatFeature(feature: string, locale: SupportedLocale): string {
	if (KNOWN_FEATURE_KEYS.has(feature)) {
		return t(locale, `utility.server.features.${feature}`);
	}
	return feature
		.toLowerCase()
		.split("_")
		.map((w) => w.charAt(0).toUpperCase() + w.slice(1))
		.join(" ");
}

function buildFeaturesText(
	activeFeatures: string[],
	locale: SupportedLocale = "en",
): string {
	if (activeFeatures.length === 0) {
		return `> ${t(locale, "utility.server.none")}`;
	}

	const activeSet = new Set(activeFeatures);
	const lines: string[] = [];

	for (const [category, keys] of Object.entries(FEATURE_CATEGORIES)) {
		const matched = keys.filter((k) => activeSet.has(k));
		if (matched.length === 0) continue;
		lines.push(`**${t(locale, `utility.server.categories.${category}`)}**`);
		for (const k of matched) {
			lines.push(`> ${formatFeature(k, locale)}`);
			activeSet.delete(k);
		}
	}

	if (activeSet.size > 0) {
		lines.push(`**${t(locale, "utility.server.categories.Misc")}**`);
		for (const f of activeSet) {
			lines.push(`> ${formatFeature(f, locale)}`);
		}
	}

	return lines.join("\n").slice(0, 3900);
}

function buildGuildIconUrl(
	guildId: string,
	icon: string | null,
): string | null {
	if (!icon) return null;
	const ext = icon.startsWith("a_") ? "gif" : "png";
	return `https://cdn.discordapp.com/icons/${guildId}/${icon}.${ext}?size=1024`;
}

function buildGuildBannerUrl(
	guildId: string,
	banner: string | null,
): string | null {
	if (!banner) return null;
	const ext = banner.startsWith("a_") ? "gif" : "png";
	return `https://cdn.discordapp.com/banners/${guildId}/${banner}.${ext}?size=1024`;
}

export function buildServerInfoContainer(
	session: ServerSession,
	_userId: string,
	_sessionId: string,
	locale: SupportedLocale = "en",
): APIMessageComponent {
	const headerTexts = [
		TextDisplay(`### ${session.guildName}`),
		TextDisplay(`>>> ${session.description}`),
		TextDisplay(session.infoText),
	];

	const children: APIMessageComponent[] = session.iconUrl
		? [
				baseSection(
					headerTexts,
					Thumbnail(
						t(locale, "utility.server.iconAlt"),
						session.iconUrl,
						ThumbnailSize.Medium,
					),
				),
			]
		: headerTexts;

	if (session.bannerUrl) {
		children.push(
			mediaGallery([
				{
					media: { url: session.bannerUrl },
					description: t(locale, "utility.server.bannerAlt"),
				},
			]),
		);
	}

	if (session.features.length > 0) {
		children.push(
			Collapsible([
				{
					label: t(locale, "utility.server.viewFeatures"),
					expanded: false,
					components: [
						TextDisplay(buildFeaturesText(session.features, locale)),
					],
				},
			]),
		);
	}

	return baseContainer(children);
}

export function buildServerFeaturesContainer(
	session: ServerSession,
	userId: string,
	sessionId: string,
	locale: SupportedLocale = "en",
): APIMessageComponent {
	return baseContainer([
		TextDisplay(
			`### ${t(locale, "utility.server.featuresTitle", { name: session.guildName })}`,
		),
		Separator(),
		TextDisplay(buildFeaturesText(session.features, locale)),
		Separator(),
		ActionRow([
			secondaryButton(
				t(locale, "utility.server.backToInfo"),
				buildCustomId("server_info", userId, sessionId),
			),
		]),
	]);
}

const command: Command = {
	data: slashCommand(
		["utility", "server"],
		"Fetch public server info from a Discord invite link or code.",
		[stringOption("invite", "Discord invite link or code", true)],
	),
	cooldown: 10_000,

	execute: async (interaction, client) => {
		const locale = resolveLocale(interaction);
		const rawInvite = getStringOption(interaction, "invite") ?? "";

		const code = extractInviteCode(rawInvite);
		if (!code) {
			await editReply(interaction, client, {
				components: [
					errorContainer(t(locale, "utility.server.invalidInvite"), locale),
				],
				flags: MessageFlags.IsComponentsV2,
			});
			return;
		}

		let invite: APIInvite;
		try {
			invite = await client.rest.getInvite(code);
		} catch {
			await editReply(interaction, client, {
				components: [
					errorContainer(t(locale, "utility.server.fetchError"), locale),
				],
				flags: MessageFlags.IsComponentsV2,
			});
			return;
		}

		const guild = invite.guild;
		if (!guild) {
			await editReply(interaction, client, {
				components: [
					errorContainer(t(locale, "utility.server.notAServer"), locale),
				],
				flags: MessageFlags.IsComponentsV2,
			});
			return;
		}

		const features = guild.features ?? [];
		const verification = formatVerificationLevel(
			guild.verification_level,
			locale,
		);
		const none = t(locale, "utility.server.none");
		const unknown = t(locale, "utility.server.unknown");
		const onlineLabel = t(locale, "utility.server.online");

		const infoLines = [
			`> **${t(locale, "utility.server.fields.id")}:** \`${guild.id}\``,
			`> **${t(locale, "utility.server.fields.members")}:** ${invite.approximate_member_count?.toLocaleString() ?? unknown} (${invite.approximate_presence_count?.toLocaleString() ?? "?"} ${onlineLabel})`,
			`> **${t(locale, "utility.server.fields.boosts")}:** ${guild.premium_subscription_count ?? 0}`,
			`> **${t(locale, "utility.server.fields.verification")}:** ${verification}`,
			`> **${t(locale, "utility.server.fields.vanityUrl")}:** ${guild.vanity_url_code ?? none}`,
			`> **${t(locale, "utility.server.fields.features")}:** ${features.length}`,
		];
		if (invite.channel?.name) {
			infoLines.push(
				`> **${t(locale, "utility.server.fields.inviteChannel")}:** #${invite.channel.name}`,
			);
		}
		if (invite.expires_at) {
			const expiresSec = Math.floor(Date.parse(invite.expires_at) / 1000);
			if (Number.isFinite(expiresSec)) {
				infoLines.push(
					`> **${t(locale, "utility.server.fields.inviteExpires")}:** <t:${expiresSec}:R>`,
				);
			}
		}

		const session: ServerSession = {
			guildName: guild.name,
			description: truncate(guild.description || none, 1024),
			iconUrl: buildGuildIconUrl(guild.id, guild.icon),
			bannerUrl: buildGuildBannerUrl(guild.id, guild.banner),
			infoText: infoLines.join("\n"),
			features,
		};

		const userId = getInteractionUser(interaction).id;
		const sessionId = randomBytes(8).toString("hex");
		serverCache.set(sessionId, session, SERVER_CACHE_TTL_MS);

		await editReply(interaction, client, {
			components: [
				buildServerInfoContainer(session, userId, sessionId, locale),
			],
			flags: MessageFlags.IsComponentsV2,
		});
	},
};

export default command;
