/**
 * Credits: The OpenUwU Project
 * Author:  @bre4d777 and collaborators
 * Project: Assistant Chawn
 * github.com/openUwU/assistant-chawn
 */

import type { BotClient } from "../discord/client.js";
import {
	type APIInteraction,
	InteractionType,
	MessageFlags,
} from "../discord/types.js";
import { resolveLocale, t } from "../lib/i18n.js";
import {
	checkCommandInteractionPolicy,
	deferReply,
	deferUpdate,
	editReply,
	followUp,
	getInteractionResponseState,
	getInteractionUser,
	replyInteraction,
	respondAutocomplete,
} from "../lib/interactions.js";
import type { BotEvent } from "../types/index.js";
import { errorContainer } from "../utils/components.js";
import {
	applyCooldown,
	clearCooldown,
	getRemainingCooldown,
} from "../utils/cooldown.js";
import { logger } from "../utils/logger.js";

const DISCORD_EPOCH = 1420070400000;

function interactionAgeMs(id: string): number {
	try {
		return Date.now() - (Number(BigInt(id) >> 22n) + DISCORD_EPOCH);
	} catch {
		return -1;
	}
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

function describeInteraction(interaction: APIInteraction): string {
	const userId =
		interaction.user?.id ?? interaction.member?.user.id ?? "unknown";
	return [
		`type=${interaction.type}`,
		`id=${interaction.id}`,
		`user=${userId}`,
		`guild=${interaction.guild_id ?? "none"}`,
		`channel=${interaction.channel_id ?? "none"}`,
		`context=${interaction.context ?? "unknown"}`,
		`name=${interaction.data?.name ?? "none"}`,
		`custom_id=${interaction.data?.custom_id ?? "none"}`,
	].join(" ");
}

function errorPayload(interaction: APIInteraction, localeKey: string) {
	const locale = resolveLocale(interaction);
	return {
		components: [errorContainer(t(locale, localeKey), locale)],
		flags: MessageFlags.IsComponentsV2 | MessageFlags.Ephemeral,
	};
}

async function sendFallbackResponse(
	interaction: APIInteraction,
	client: BotClient,
	payload: ReturnType<typeof errorPayload>,
): Promise<void> {
	const state = getInteractionResponseState(interaction);
	try {
		if (state.initialResponded) {
			await followUp(interaction, client, payload);
		} else {
			await replyInteraction(interaction, client, payload);
		}
	} catch (err) {
		logger.error(
			`Failed to send fallback response (${describeInteraction(interaction)}): ${(err as Error).message}`,
		);
	}
}

async function sendEmptyAutocomplete(
	interaction: APIInteraction,
	client: BotClient,
	reason: string,
): Promise<void> {
	if (getInteractionResponseState(interaction).initialResponded) return;
	try {
		await respondAutocomplete(interaction, client, []);
	} catch (err) {
		logger.error(
			`Failed to send empty autocomplete response (${reason}; ${describeInteraction(interaction)}): ${(err as Error).message}`,
		);
	}
}

async function sendHandlerError(
	interaction: APIInteraction,
	client: BotClient,
	payload: ReturnType<typeof errorPayload>,
	contextLabel: string,
): Promise<void> {
	const state = getInteractionResponseState(interaction);
	try {
		if (state.deferred && !state.deferredUpdate) {
			await editReply(interaction, client, payload);
		} else if (state.deferredUpdate || state.initialResponded) {
			await followUp(interaction, client, payload);
		} else {
			await replyInteraction(interaction, client, payload);
		}
	} catch (replyErr) {
		logger.error(
			`Failed to send error response for ${contextLabel}: ${(replyErr as Error).message}`,
		);
	}
}

const event: BotEvent<"INTERACTION_CREATE"> = {
	name: "INTERACTION_CREATE",
	execute: async (interaction: APIInteraction, client: BotClient) => {
		if (interaction.type === InteractionType.ApplicationCommandAutocomplete) {
			const resolved = client.resolveCommand(interaction);
			if (!resolved?.command.autocomplete) {
				logger.warn(
					`Autocomplete handler missing for /${resolved?.key ?? "unknown"} (${describeInteraction(interaction)}).`,
				);
				await sendEmptyAutocomplete(
					interaction,
					client,
					"missing autocomplete handler",
				);
				return;
			}

			try {
				await resolved.command.autocomplete(interaction, client);
			} catch (err) {
				logger.error(
					`Autocomplete error for /${resolved.key}: ${(err as Error).stack ?? err}`,
				);
				await sendEmptyAutocomplete(
					interaction,
					client,
					"autocomplete handler threw",
				);
			}
			return;
		}

		if (
			interaction.type === InteractionType.MessageComponent ||
			interaction.type === InteractionType.ModalSubmit
		) {
			const customId = interaction.data?.custom_id;
			if (!customId) {
				logger.warn(
					`Unmatched component/modal interaction with missing custom_id (${describeInteraction(interaction)}).`,
				);
				await sendFallbackResponse(
					interaction,
					client,
					errorPayload(interaction, "common.expired"),
				);
				return;
			}

			const handler = client.getInteractionHandler(customId);
			if (!handler) {
				logger.warn(
					`No interaction handler matched custom_id "${customId}" (${describeInteraction(interaction)}).`,
				);
				await sendFallbackResponse(
					interaction,
					client,
					errorPayload(interaction, "common.expired"),
				);
				return;
			}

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
				await sendHandlerError(
					interaction,
					client,
					errorPayload(interaction, "common.interactionError"),
					`component ${customId}`,
				);
			}
			return;
		}

		if (interaction.type !== InteractionType.ApplicationCommand) return;

		const resolved = client.resolveCommand(interaction);
		if (!resolved) {
			logger.warn(
				`Received unknown command (${describeInteraction(interaction)}).`,
			);
			await sendFallbackResponse(
				interaction,
				client,
				errorPayload(interaction, "common.notAllowedHere"),
			);
			return;
		}
		const { command, key: commandKey } = resolved;

		const policy = checkCommandInteractionPolicy(interaction, command);
		if (!policy.allowed) {
			logger.warn(
				`Rejected /${commandKey}: ${policy.reason ?? "context policy mismatch"} (${describeInteraction(interaction)}).`,
			);
			await sendFallbackResponse(
				interaction,
				client,
				errorPayload(interaction, "common.notAllowedHere"),
			);
			return;
		}

		const user = getInteractionUser(interaction);
		const owner = isOwner(user.id);
		let cooldownKey: string | null = null;
		let cooldownToken: number | undefined;
		let cooldownApplied = false;
		const refundCooldown = async (): Promise<void> => {
			if (!cooldownApplied || !cooldownKey) return;
			cooldownApplied = false;
			await clearCooldown(cooldownKey, cooldownToken);
			cooldownToken = undefined;
		};

		if (!owner) {
			// Intentional default: commands without an explicit cooldown share a
			// 5s cross-command anti-spam bucket keyed by user. Explicit cooldowns
			// are scoped per command. Failed commands refund their reservation.
			const hasPerCmdCooldown = command.cooldown !== undefined;
			cooldownKey = hasPerCmdCooldown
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
				cooldownToken = await applyCooldown(cooldownKey, command.cooldown);
				cooldownApplied = true;
			}
		}

		if (!command.skipAutoDefer) {
			try {
				await deferReply(interaction, client, Boolean(command.ephemeral));
			} catch (deferErr) {
				logger.error(
					`Failed to defer /${commandKey} (age=${interactionAgeMs(interaction.id)}ms): ${(deferErr as Error).message}`,
				);
				await refundCooldown();
				return;
			}
		}

		try {
			await command.execute(interaction, client);
		} catch (err) {
			logger.error(
				`Error executing /${commandKey}: ${(err as Error).stack ?? err}`,
			);
			await refundCooldown();
			await sendHandlerError(
				interaction,
				client,
				errorPayload(interaction, "common.commandError"),
				`/${commandKey}`,
			);
		}
	},
};

export default event;
