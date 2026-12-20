/**
 * Credits: The OpenUwU Project
 * Author:  @bre4d777 and collaborators
 * Project: Assistant Chawn
 * github.com/openUwU/assistant-chawn
 */

import { deleteReminder, getDueReminders } from "../db/reminders.js";
import { getUserLanguage, setUserDmEnabled } from "../db/users.js";
import type { BotClient } from "../discord/client.js";
import { MessageFlags } from "../discord/types.js";
import { baseContainer, Separator, TextDisplay } from "../utils/components.js";
import { logger } from "../utils/logger.js";
import { t } from "./i18n.js";

const DEFAULT_CRON_INTERVAL_MS = 15_000;

let schedulerTimer: NodeJS.Timeout | null = null;
let isTicking = false;
let warnedUnsupportedProactiveDm = false;

async function runReminderTick(client: BotClient): Promise<void> {
	if (isTicking) return;
	isTicking = true;

	try {
		const due = getDueReminders(Date.now());
		if (!client.supportsProactiveDms()) {
			if (due.length > 0 && !warnedUnsupportedProactiveDm) {
				warnedUnsupportedProactiveDm = true;
				logger.warn(
					`Skipping ${due.length} due reminder(s): proactive DMs require GUILD_INSTALL deployment and a server-installed bot (set ENABLE_GUILD_INSTALL=true).`,
				);
			}
			return;
		}
		warnedUnsupportedProactiveDm = false;
		await Promise.allSettled(
			due.map(async (reminder) => {
				const locale = getUserLanguage(reminder.userId) ?? "en";
				const createdSec = Math.floor(reminder.createdAt / 1000);

				try {
					await client.rest.sendDM(reminder.userId, {
						components: [
							baseContainer([
								TextDisplay(`### ${t(locale, "utility.reminder.dmTitle")}`),
								Separator(),
								TextDisplay(reminder.text),
								Separator(),
								TextDisplay(
									`-# ${t(locale, "utility.reminder.dmSetAt", { time: `<t:${createdSec}:R>` })}`,
								),
							]),
						],
						flags: MessageFlags.IsComponentsV2,
					});
					deleteReminder(reminder.userId, reminder.id);
				} catch (err) {
					const msg = err instanceof Error ? err.message : String(err);
					if (msg.includes("50007") || msg.includes("403")) {
						setUserDmEnabled(reminder.userId, false);
						deleteReminder(reminder.userId, reminder.id);
						logger.warn(
							`Disabled DM flag and dropped reminder ${reminder.id} for ${reminder.userId}: ${msg}`,
						);
					} else if (msg.includes("10013") || msg.includes("404")) {
						deleteReminder(reminder.userId, reminder.id);
						logger.warn(
							`Dropped reminder ${reminder.id} for unknown user ${reminder.userId}: ${msg}`,
						);
					} else {
						logger.error(
							`Failed to deliver reminder ${reminder.id} to ${reminder.userId}: ${msg}`,
						);
					}
				}
			}),
		);
	} finally {
		isTicking = false;
	}
}

export function startReminderScheduler(
	client: BotClient,
	intervalMs = DEFAULT_CRON_INTERVAL_MS,
): void {
	if (schedulerTimer) return;
	void runReminderTick(client);
	schedulerTimer = setInterval(() => {
		void runReminderTick(client);
	}, intervalMs);
	schedulerTimer.unref?.();
}

export function stopReminderScheduler(): void {
	if (!schedulerTimer) return;
	clearInterval(schedulerTimer);
	schedulerTimer = null;
}
