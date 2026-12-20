/**
 * Credits: The OpenUwU Project
 * Author:  @bre4d777 and collaborators
 * Project: Assistant Chawn
 * github.com/openUwU/assistant-chawn
 */

import type { BotClient } from "../discord/client.js";
import type { APIReadyDispatch } from "../discord/types.js";
import type { BotEvent } from "../types/index.js";
import { startReminderScheduler } from "../lib/reminders.js";
import { logger } from "../utils/logger.js";

let commandsDeployed = false;

const event: BotEvent<"READY"> = {
	name: "READY",
	execute: async (data: APIReadyDispatch, client: BotClient) => {
		client.user = data.user;
		client.readyTimestamp ??= Date.now();
		if (data.application?.id) {
			client.applicationId = data.application.id;
		}

		logger.info(`Logged in as ${data.user.username}`);
		startReminderScheduler(client);

		client.setPresence({
			activities: [{ name: "lund lele", type: 2 }],
			status: "online",
		});

		if (!commandsDeployed) {
			const payload = client.getDeployPayload();
			try {
				logger.info(`Deploying ${payload.length} global command(s)...`);
				const deployed = await client.rest.setApplicationCommands(
					client.applicationId,
					payload,
				);
				client.commandIds.clear();
				for (const cmd of deployed) {
					client.commandIds.set(cmd.name, cmd.id);
				}
				commandsDeployed = true;
				logger.info("Commands deployed.");
			} catch (err) {
				logger.error(`Deploy failed: ${err}`);
			}
		}
	},
};

export default event;
