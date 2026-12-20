/**
 * Credits: The OpenUwU Project
 * Author:  @bre4d777 and collaborators
 * Project: Assistant Chawn
 * github.com/openUwU/assistant-chawn
 */

import "./lib/preload.js";
import { loadCommands } from "./commands/index.js";
import { BotClient } from "./discord/client.js";
import { loadEvents } from "./events/index.js";
import { loadInteractionHandlers } from "./interactions/index.js";
import { flushAllDbs } from "./lib/db.js";
import { stopReminderScheduler } from "./lib/reminders.js";
import { logger } from "./utils/logger.js";

let activeClient: BotClient | null = null;

function extractApplicationId(token: string): string {
	const firstSegment = token.split(".")[0];
	if (!firstSegment) return "";
	return Buffer.from(firstSegment, "base64").toString("utf8");
}

async function bootstrap(): Promise<void> {
	const token = process.env.DISCORD_TOKEN;
	if (!token) throw new Error("DISCORD_TOKEN is missing from .env");

	const applicationId = extractApplicationId(token);
	const client = new BotClient(token, applicationId);
	activeClient = client;

	client.on("error", (err) => {
		logger.error(
			`Fatal gateway error; shutting down: ${err instanceof Error ? (err.stack ?? err.message) : String(err)}`,
		);
		stopReminderScheduler();
		client.close();
		flushAllDbs();
		process.exit(1);
	});

	const [commands, interactionHandlers, events] = await Promise.all([
		loadCommands(),
		loadInteractionHandlers(),
		loadEvents(),
	]);

	for (const cmd of commands) {
		client.registerCommand(cmd);
	}

	for (const [id, handler] of Object.entries(interactionHandlers)) {
		client.registerInteractionHandler(id, handler);
	}

	for (const event of events) {
		if (event.once) {
			let fired = false;
			client.on(event.name, (data: unknown) => {
				if (fired) return;
				fired = true;
				void Promise.resolve(event.execute(data, client)).catch((err) => {
					logger.error(`Error in event ${event.name}: ${err}`);
				});
			});
		} else {
			client.on(event.name, (data: unknown) => {
				void Promise.resolve(event.execute(data, client)).catch((err) => {
					logger.error(`Error in event ${event.name}: ${err}`);
				});
			});
		}
	}

	await client.connect();
}

function shutdown(signal: string): void {
	logger.info(`Received ${signal}, shutting down…`);
	stopReminderScheduler();
	activeClient?.close();
	flushAllDbs();
	process.exit(0);
}

process.on("SIGTERM", () => shutdown("SIGTERM"));
process.on("SIGINT", () => shutdown("SIGINT"));

bootstrap().catch((err) => {
	logger.error(`Fatal error during bootstrap: ${err}`);
	process.exit(1);
});

process.on("unhandledRejection", (reason) => {
	logger.error(`Unhandled rejection: ${reason}`);
});
