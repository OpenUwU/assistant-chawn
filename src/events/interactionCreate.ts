/**
 * Credits: The OpenUwU Project
 * Author:  @bre4d777 and collaborators
 * Project: Assistant Chawn
 * github.com/openUwU/assistant-chawn
 */

import type { BotClient } from "../discord/client.js";
import {
	type APIInteraction,
	InteractionContextType,
	InteractionType,
	MessageFlags,
} from "../discord/types.js";
import { resolveLocale, t } from "../lib/i18n.js";
import {
	deferReply,
	deferUpdate,
	editReply,
	getInteractionUser,
	replyInteraction,
} from "../lib/interactions.js";
import type { BotEvent } from "../types/index.js";
import { errorContainer } from "../utils/components.js";
import { applyCooldown, getRemainingCooldown } from "../utils/cooldown.js";
import { logger } from "../utils/logger.js";

const DISCORD_EPOCH = 1420070400000;

function interactionAgeMs(id: string): number {
	return Date.now() - (Number(BigInt(id) >> 22n) + DISCORD_EPOCH);
}

let cachedOwnerRaw: string | undefined;
let cachedOwnerSet = new Set<string>();

function isOwner(userId: string): boolean {
	const raw = process.env.OWNER_IDS ?? "";
	if (raw !== cachedOwnerRaw) {
		cachedOwnerRaw = raw;
		cachedOwnerSet = new Set(
			raw
				.split(",")
				.map((id) => id.trim())
				.filter(Boolean),
		);
	}
	return cachedOwnerSet.has(userId);
}

const event: BotEvent<"INTERACTION_CREATE"> = {
	name: "INTERACTION_CREATE",
	execute: async (interaction: APIInteraction, client: BotClient) => {
		if (
			interaction.context !== undefined &&
			interaction.context !== InteractionContextType.Guild &&
			interaction.context !== InteractionContextType.BotDM &&
			interaction.context !== InteractionContextType.PrivateChannel
		) {
			if (
				interaction.type === InteractionType.ApplicationCommand ||
				interaction.type === InteractionType.MessageComponent ||
				interaction.type === InteractionType.ModalSubmit
			) {
				try {
					const locale = resolveLocale(interaction);
					await replyInteraction(interaction, client, {
						components: [
							errorContainer(t(locale, "common.unsupportedContext"), locale),
						],
						flags: MessageFlags.IsComponentsV2 | MessageFlags.Ephemeral,
					});
				} catch (err) {
					logger.error(
						`Failed to reject unsupported context ${interaction.context}: ${(err as Error).message}`,
					);
				}
			}
			return;
		}

		if (interaction.type === InteractionType.ApplicationCommandAutocomplete) {
			const resolved = client.resolveCommand(interaction);
			if (!resolved?.command.autocomplete) return;

			try {
				await resolved.command.autocomplete(interaction, client);
			} catch (err) {
				logger.error(`Autocomplete error for /${resolved.key}: ${err}`);
			}
			return;
		}

		if (
			interaction.type === InteractionType.MessageComponent ||
			interaction.type === InteractionType.ModalSubmit
		) {
			const customId = interaction.data?.custom_id;
			if (!customId) return;

			const handler = client.getInteractionHandler(customId);
			if (!handler) return;

			const skipAutoDefer =
				typeof handler === "function" ? false : Boolean(handler.skipAutoDefer);
			const exec = typeof handler === "function" ? handler : handler.execute;

			if (!skipAutoDefer) {
				try {
					if (
						interaction.type === InteractionType.ModalSubmit &&
						!interaction.message
					) {
						await deferReply(interaction, client, true);
					} else {
						await deferUpdate(interaction, client);
					}
				} catch (deferErr) {
					logger.error(
						`Failed to defer component ${customId} (age=${interactionAgeMs(interaction.id)}ms): ${(deferErr as Error).message}`,
					);
					return;
				}
			}

			try {
				await exec(interaction, client);
			} catch (err) {
				logger.error(
					`Component handler error for ${customId}: ${(err as Error).stack ?? err}`,
				);

				const locale = resolveLocale(interaction);
				const payload = {
					components: [
						errorContainer(t(locale, "common.interactionError"), locale),
					],
					flags: MessageFlags.IsComponentsV2 | MessageFlags.Ephemeral,
				};

				try {
					if (!skipAutoDefer) {
						await client.rest.createFollowupMessage(
							client.applicationId,
							interaction.token,
							payload,
						);
					} else {
						await replyInteraction(interaction, client, payload);
					}
				} catch (replyErr) {
					logger.error(
						`Failed to send error response for component ${customId}: ${(replyErr as Error).message}`,
					);
				}
			}
			return;
		}

		if (interaction.type !== InteractionType.ApplicationCommand) return;

		const resolved = client.resolveCommand(interaction);
		if (!resolved) {
			logger.warn(
				`Received unknown command: ${interaction.data?.name ?? "unknown"}`,
			);
			return;
		}
		const { command, key: commandKey } = resolved;

		const user = getInteractionUser(interaction);
		const owner = isOwner(user.id);

		if (!owner) {
			const hasPerCmdCooldown = command.cooldown !== undefined;
			const cooldownKey = hasPerCmdCooldown
				? `cmd:${commandKey}:${user.id}`
				: user.id;

			if (!hasPerCmdCooldown || command.cooldown! > 0) {
				const remaining = await getRemainingCooldown(cooldownKey);
				if (remaining > 0) {
					try {
						const locale = resolveLocale(interaction);
						await replyInteraction(interaction, client, {
							components: [
								errorContainer(
									t(locale, "common.cooldown", {
										seconds: (remaining / 1000).toFixed(1),
									}),
									locale,
								),
							],
							flags: MessageFlags.IsComponentsV2 | MessageFlags.Ephemeral,
						});
					} catch (replyErr) {
						logger.error(
							`Failed to send cooldown reply for /${commandKey}: ${(replyErr as Error).message}`,
						);
					}
					return;
				}
				await applyCooldown(cooldownKey, command.cooldown);
			}
		}

		if (!command.skipAutoDefer) {
			try {
				await deferReply(interaction, client, Boolean(command.ephemeral));
			} catch (deferErr) {
				logger.error(
					`Failed to defer /${commandKey} (age=${interactionAgeMs(interaction.id)}ms): ${(deferErr as Error).message}`,
				);
				return;
			}
		}

		try {
			await command.execute(interaction, client);
		} catch (err) {
			logger.error(
				`Error executing /${commandKey}: ${(err as Error).stack ?? err}`,
			);

			const locale = resolveLocale(interaction);
			const payload = {
				components: [errorContainer(t(locale, "common.commandError"), locale)],
				flags: MessageFlags.IsComponentsV2 | MessageFlags.Ephemeral,
			};

			try {
				if (!command.skipAutoDefer) {
					await editReply(interaction, client, payload);
				} else {
					await replyInteraction(interaction, client, payload);
				}
			} catch (replyErr) {
				logger.error(
					`Failed to send error response for /${commandKey}: ${(replyErr as Error).message}`,
				);
			}
		}
	},
};

export default event;
