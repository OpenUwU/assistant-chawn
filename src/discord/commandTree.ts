/**
 * Credits: The OpenUwU Project
 * Author:  @bre4d777 and collaborators
 * Project: Assistant Chawn
 * github.com/openUwU/assistant-chawn
 */

import { applyCommandLocalizations } from "../lib/cmdLocalizations.js";
import { logger } from "../utils/logger.js";
import { getCommandPath } from "./builders.js";
import type { Command } from "./client.js";
import {
	ApplicationCommandOptionType,
	ApplicationCommandType,
	ApplicationIntegrationType,
	InteractionContextType,
	type APIInteraction,
	type ApplicationCommandOption,
	type RESTPostAPIApplicationCommandsJSONBody,
} from "./types.js";

export function getCommandKey(command: Command): string {
	return getCommandPath(command.data).join(" ");
}

/**
 * Build a Discord API v10 deploy payload by grouping hierarchical commands
 * into root commands, subcommand groups, and subcommands.
 */
export function buildDeployPayload(
	commands: Iterable<Command>,
): RESTPostAPIApplicationCommandsJSONBody[] {
	const grouped = new Map<string, Command[]>();

	for (const cmd of commands) {
		const path = getCommandPath(cmd.data);
		const root = path[0];
		const list = grouped.get(root);
		if (list) {
			list.push(cmd);
		} else {
			grouped.set(root, [cmd]);
		}
	}

	const payload: RESTPostAPIApplicationCommandsJSONBody[] = [];

	for (const [root, cmds] of grouped.entries()) {
		if (cmds.length === 1 && getCommandPath(cmds[0].data).length === 1) {
			payload.push(cmds[0].data);
			continue;
		}

		const options: ApplicationCommandOption[] = [];
		const subcommandGroups = new Map<string, ApplicationCommandOption>();

		for (const cmd of cmds) {
			const path = getCommandPath(cmd.data);

			if (path.length === 1) {
				continue;
			}

			if (path.length === 2) {
				const childOptions: ApplicationCommandOption[] | undefined =
					cmd.data.options;
				const hasSubcommands =
					childOptions?.some(
						(opt) => opt.type === ApplicationCommandOptionType.SubCommand,
					) ?? false;

				if (hasSubcommands) {
					const existingGroup = subcommandGroups.get(path[1]);
					if (existingGroup) {
						existingGroup.description = cmd.data.description;
						const merged = [
							...(existingGroup.options ?? []),
							...(childOptions ?? []),
						];
						if (merged.length > 25) {
							logger.error(
								`Subcommand group "/${root} ${path[1]}" has ${merged.length} options (Discord limit is 25).`,
							);
						}
						existingGroup.options = merged.slice(0, 25);
					} else {
						const opts = childOptions ? [...childOptions] : [];
						if (opts.length > 25) {
							logger.error(
								`Subcommand group "/${root} ${path[1]}" has ${opts.length} options (Discord limit is 25).`,
							);
						}
						const groupOption: ApplicationCommandOption = {
							type: ApplicationCommandOptionType.SubCommandGroup,
							name: path[1],
							description: cmd.data.description,
							options: opts.slice(0, 25),
						};
						subcommandGroups.set(path[1], groupOption);
						options.push(groupOption);
					}
					continue;
				}

				const option: ApplicationCommandOption = {
					type: ApplicationCommandOptionType.SubCommand,
					name: path[1],
					description: cmd.data.description,
				};
				if (childOptions !== undefined) {
					option.options = childOptions;
				}
				options.push(option);
				continue;
			}

			const groupName = path[1];
			const subName = path[2];
			let groupOpt = subcommandGroups.get(groupName);
			if (!groupOpt) {
				groupOpt = {
					type: ApplicationCommandOptionType.SubCommandGroup,
					name: groupName,
					description: `${groupName} commands`,
					options: [],
				};
				subcommandGroups.set(groupName, groupOpt);
				options.push(groupOpt);
			}

			const subOpt: ApplicationCommandOption = {
				type: ApplicationCommandOptionType.SubCommand,
				name: subName,
				description: cmd.data.description,
			};
			if (cmd.data.options !== undefined) {
				subOpt.options = cmd.data.options.slice(0, 25);
			}
			if (groupOpt.options!.length < 25) {
				groupOpt.options!.push(subOpt);
			}
		}

		if (options.length > 25) {
			logger.error(
				`Root command "/${root}" has ${options.length} top-level options (Discord limit is 25); ${options.length - 25} option(s) will be dropped!`,
			);
		}

		payload.push({
			name: root.toLowerCase().slice(0, 32),
			description: `${root} commands`.slice(0, 100),
			type: ApplicationCommandType.ChatInput,
			integration_types: [ApplicationIntegrationType.UserInstall],
			contexts: [
				InteractionContextType.Guild,
				InteractionContextType.BotDM,
				InteractionContextType.PrivateChannel,
			],
			options: options.slice(0, 25),
		});
	}

	return applyCommandLocalizations(payload);
}

export function resolveCommandFromInteraction(
	commands: Map<string, Command>,
	interaction: APIInteraction,
): { command: Command; key: string } | null {
	const root = interaction.data?.name;
	if (!root) return null;

	const opt0 = interaction.data?.options?.[0];

	if (opt0?.type === ApplicationCommandOptionType.SubCommandGroup) {
		const opt1 = opt0.options?.[0];
		if (opt1?.name) {
			const key = `${root} ${opt0.name} ${opt1.name}`;
			const cmd = commands.get(key);
			if (cmd) return { command: cmd, key };
		}
		const groupKey = `${root} ${opt0.name}`;
		const groupCmd = commands.get(groupKey);
		if (groupCmd) return { command: groupCmd, key: groupKey };
	} else if (opt0?.type === ApplicationCommandOptionType.SubCommand) {
		const subKey = `${root} ${opt0.name}`;
		const subCmd = commands.get(subKey);
		if (subCmd) return { command: subCmd, key: subKey };
	}

	const rootCmd = commands.get(root);
	return rootCmd ? { command: rootCmd, key: root } : null;
}
