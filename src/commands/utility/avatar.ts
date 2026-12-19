/**
 * Credits: The OpenUwU Project
 * Author:  @bre4d777 and collaborators
 * Project: Assistant Chawn
 * github.com/openUwU/assistant-chawn
 */

import { slashCommand, userOption } from "../../discord/builders.js";
import type { Command } from "../../discord/client.js";
import {
	type APIUser,
	type AttachmentFile,
	MessageFlags,
} from "../../discord/types.js";
import { resolveLocale, t } from "../../lib/i18n.js";
import { editReply, getUserOption } from "../../lib/interactions.js";
import {
	ActionRow,
	errorContainer,
	linkButton,
} from "../../utils/components.js";

function getAvatarUrl(user: APIUser, size: number, ext: string): string {
	if (user.avatar) {
		return `https://cdn.discordapp.com/avatars/${user.id}/${user.avatar}.${ext}?size=${size}`;
	}
	const defaultIndex =
		user.discriminator && user.discriminator !== "0"
			? Number(user.discriminator) % 5
			: Number((BigInt(user.id) >> 22n) % 6n);
	return `https://cdn.discordapp.com/embed/avatars/${defaultIndex}.png`;
}

const command: Command = {
	data: slashCommand(["utility", "avatar"], "Get a user's avatar.", [
		userOption("user", "The user to get the avatar of", true),
	]),

	execute: async (interaction, client) => {
		const locale = resolveLocale(interaction);
		const user = getUserOption(interaction, "user");
		if (!user) {
			await editReply(interaction, client, {
				components: [
					errorContainer(t(locale, "utility.avatar.resolveError"), locale),
				],
				flags: MessageFlags.IsComponentsV2 | MessageFlags.Ephemeral,
			});
			return;
		}

		try {
			const isAnimated = user.avatar?.startsWith("a_") ?? false;
			const extension = isAnimated ? "gif" : "png";

			const avatar1024 = getAvatarUrl(user, 1024, extension);
			const avatar2048 = getAvatarUrl(user, 2048, extension);
			const avatar4096 = getAvatarUrl(user, 4096, extension);

			const res = await fetch(avatar1024, {
				signal: AbortSignal.timeout(10_000),
			});
			if (!res.ok) {
				await res.body?.cancel().catch(() => {});
				throw new Error(`HTTP ${res.status}`);
			}
			const arrayBuffer = await res.arrayBuffer();
			const file: AttachmentFile = {
				name: `avatar.${extension}`,
				data: new Uint8Array(arrayBuffer),
				contentType: isAnimated ? "image/gif" : "image/png",
			};

			const row = ActionRow([
				linkButton("1024x", avatar1024),
				linkButton("2048x", avatar2048),
				linkButton("4096x", avatar4096),
			]);

			await editReply(
				interaction,
				client,
				{
					content: t(locale, "utility.avatar.title", {
						username: user.username,
					}),
					components: [row],
				},
				[file],
			);
		} catch {
			await editReply(interaction, client, {
				components: [
					errorContainer(t(locale, "utility.avatar.fetchError"), locale),
				],
				flags: MessageFlags.IsComponentsV2 | MessageFlags.Ephemeral,
			});
		}
	},
};

export default command;
