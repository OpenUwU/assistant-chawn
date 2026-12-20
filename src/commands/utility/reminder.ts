/**
 * Credits: The OpenUwU Project
 * Author:  @bre4d777 and collaborators
 * Project: Assistant Chawn
 * github.com/openUwU/assistant-chawn
 */

import {
	addReminder,
	type AddReminderResult,
	clearReminders,
	countReminders,
	deleteReminder,
	listReminders,
	MAX_REMINDER_TEXT_LENGTH,
	MAX_REMINDERS_PER_USER,
} from "../../db/reminders.js";
import { isUserDmEnabled } from "../../db/users.js";
import {
	slashCommand,
	stringOption,
	subcommand,
} from "../../discord/builders.js";
import type { BotClient } from "../../discord/client.js";
import { type APIInteraction, MessageFlags } from "../../discord/types.js";
import { resolveLocale, t } from "../../lib/i18n.js";
import {
	editReply,
	getFocusedOption,
	getInteractionUser,
	getStringOption,
	getSubcommand,
	respondAutocomplete,
} from "../../lib/interactions.js";
import type { Command } from "../../types/index.js";
import {
	baseContainer,
	errorContainer,
	Separator,
	TextDisplay,
} from "../../utils/components.js";

function reminderErrorMessage(
	locale: ReturnType<typeof resolveLocale>,
	result: Extract<AddReminderResult, { ok: false }>,
): string {
	switch (result.reason) {
		case "invalid_duration":
			return t(locale, "utility.reminder.invalidDuration");
		case "too_short":
			return t(locale, "utility.reminder.tooShort");
		case "too_long":
			return t(locale, "utility.reminder.tooLong");
		case "invalid_text":
			return t(locale, "utility.reminder.invalidText", {
				max: String(MAX_REMINDER_TEXT_LENGTH),
			});
		case "limit":
			return t(locale, "utility.reminder.limitReached", {
				max: String(MAX_REMINDERS_PER_USER),
			});
	}
}

const command: Command = {
	data: slashCommand("reminder", "Set and manage personal DM reminders.", [
		subcommand("set", "Set a reminder (minimum 3 minutes, requires DM setup)", [
			stringOption("in", "Time from now (e.g. 5m, 1h30m, 2d)", true),
			stringOption("message", "What to remind you about", true),
		]),
		subcommand("list", "List your active reminders", []),
		subcommand("delete", "Cancel an active reminder", [
			stringOption("id", "Reminder ID", true, { autocomplete: true }),
		]),
		subcommand("clear", "Cancel all of your active reminders", []),
	]),

	autocomplete: async (interaction: APIInteraction, client: BotClient) => {
		const userId = getInteractionUser(interaction).id;
		const focused = getFocusedOption(interaction);
		const query = (focused?.value ?? "").trim().toLowerCase();

		const choices = listReminders(userId)
			.filter(
				(r) =>
					!query ||
					r.id.toLowerCase().includes(query) ||
					r.text.toLowerCase().includes(query),
			)
			.slice(0, 25)
			.map((r) => ({
				name: `${r.id} — ${r.text}`.slice(0, 100),
				value: r.id,
			}));

		await respondAutocomplete(interaction, client, choices);
	},

	cooldown: 3_000,
	execute: async (interaction: APIInteraction, client: BotClient) => {
		const locale = resolveLocale(interaction);
		const userId = getInteractionUser(interaction).id;
		const sub = getSubcommand(interaction);

		if (sub === "set") {
			if (!client.supportsProactiveDms()) {
				await editReply(interaction, client, {
					components: [
						errorContainer(
							t(locale, "utility.reminder.guildInstallRequired"),
							locale,
						),
					],
					flags: MessageFlags.IsComponentsV2,
				});
				return;
			}
			if (!isUserDmEnabled(userId)) {
				await editReply(interaction, client, {
					components: [
						errorContainer(t(locale, "utility.reminder.dmRequired"), locale),
					],
					flags: MessageFlags.IsComponentsV2,
				});
				return;
			}

			const duration = getStringOption(interaction, "in") ?? "";
			const message = getStringOption(interaction, "message") ?? "";
			const result = addReminder(userId, message, duration);

			if (!result.ok) {
				await editReply(interaction, client, {
					components: [
						errorContainer(reminderErrorMessage(locale, result), locale),
					],
					flags: MessageFlags.IsComponentsV2,
				});
				return;
			}

			const dueSec = Math.floor(result.reminder.dueAt / 1000);
			await editReply(interaction, client, {
				components: [
					baseContainer([
						TextDisplay(`### ${t(locale, "utility.reminder.setTitle")}`),
						Separator(),
						TextDisplay(
							t(locale, "utility.reminder.setBody", {
								id: result.reminder.id,
								time: `<t:${dueSec}:F> (<t:${dueSec}:R>)`,
								message: result.reminder.text,
							}),
						),
					]),
				],
				flags: MessageFlags.IsComponentsV2,
			});
			return;
		}

		if (sub === "list") {
			const reminders = listReminders(userId);
			if (reminders.length === 0) {
				await editReply(interaction, client, {
					components: [
						baseContainer([TextDisplay(t(locale, "utility.reminder.empty"))]),
					],
					flags: MessageFlags.IsComponentsV2,
				});
				return;
			}

			const lines = reminders.map((r) => {
				const dueSec = Math.floor(r.dueAt / 1000);
				const preview =
					r.text.length > 80 ? `${r.text.slice(0, 77)}...` : r.text;
				return `- \`${r.id}\` <t:${dueSec}:R> — ${preview}`;
			});

			await editReply(interaction, client, {
				components: [
					baseContainer([
						TextDisplay(
							`### ${t(locale, "utility.reminder.listTitle", { count: String(reminders.length), max: String(MAX_REMINDERS_PER_USER) })}`,
						),
						Separator(),
						TextDisplay(lines.join("\n")),
					]),
				],
				flags: MessageFlags.IsComponentsV2,
			});
			return;
		}

		if (sub === "delete") {
			const id = getStringOption(interaction, "id") ?? "";
			if (!deleteReminder(userId, id)) {
				await editReply(interaction, client, {
					components: [
						errorContainer(
							t(locale, "utility.reminder.notFound", {
								id: id.slice(0, 32),
							}),
							locale,
						),
					],
					flags: MessageFlags.IsComponentsV2,
				});
				return;
			}

			await editReply(interaction, client, {
				components: [
					baseContainer([
						TextDisplay(
							t(locale, "utility.reminder.deleted", {
								id: id.trim().toLowerCase().slice(0, 32),
								count: String(countReminders(userId)),
								max: String(MAX_REMINDERS_PER_USER),
							}),
						),
					]),
				],
				flags: MessageFlags.IsComponentsV2,
			});
			return;
		}

		if (sub === "clear") {
			const removed = clearReminders(userId);
			await editReply(interaction, client, {
				components: [
					baseContainer([
						TextDisplay(
							removed === 0
								? t(locale, "utility.reminder.empty")
								: t(locale, "utility.reminder.cleared", {
										count: String(removed),
									}),
						),
					]),
				],
				flags: MessageFlags.IsComponentsV2,
			});
		}
	},
};

export default command;
