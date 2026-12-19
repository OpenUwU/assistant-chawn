/**
 * Credits: The OpenUwU Project
 * Author:  @bre4d777 and collaborators
 * Project: Assistant Chawn
 * github.com/openUwU/assistant-chawn
 */

import { applyCommandLocalizations } from "../lib/cmdLocalizations.js";
import { logger } from "../utils/logger.js";
import { getCommandPath } from "./builders/commands.js";
import type { Command } from "./client/BotClient.js";
import {
	ApplicationCommandOptionType,
	ApplicationCommandType,
	ApplicationIntegrationType,
	InteractionContextType,
	type ApplicationCommandOption,
	type RESTPostAPIApplicationCommandsJSONBody,
} from "./types/commands.js";
import type { APIInteraction } from "./types/interactions.js";

function normalizeSegment(seg: string, lowercase = true): string {
	const base = (lowercase ? seg.toLowerCase() : seg).trim();
	return base.slice(0, 32);
}

export function getCommandKey(command: Command): string {
	const isChatInput =
		(command.data.type ?? ApplicationCommandType.ChatInput) ===
		ApplicationCommandType.ChatInput;
	return getCommandPath(command.data)
		.slice(0, 3)
		.map((seg, i, arr) =>
			normalizeSegment(seg, isChatInput || i < arr.length - 1),
		)
		.join(" ");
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
		const cmdType = cmd.data.type ?? ApplicationCommandType.ChatInput;
		const isChatInput = cmdType === ApplicationCommandType.ChatInput;
		const path = getCommandPath(cmd.data);
		const root = normalizeSegment(path[0], isChatInput || path.length > 1);
		const groupKey = `${cmdType}:${root}`;
		const list = grouped.get(groupKey);
		if (list) {
			list.push(cmd);
		} else {
			grouped.set(groupKey, [cmd]);
		}
	}

	const payload: RESTPostAPIApplicationCommandsJSONBody[] = [];

	for (const [groupKey, cmds] of grouped.entries()) {
		const root = groupKey.slice(groupKey.indexOf(":") + 1);
		if (cmds.length === 1 && getCommandPath(cmds[0].data).length === 1) {
			payload.push(structuredClone(cmds[0].data));
			continue;
		}

		const options: ApplicationCommandOption[] = [];
		const subcommandGroups = new Map<string, ApplicationCommandOption>();
		const subcommandNames = new Set<string>();

		for (const cmd of cmds) {
			const path = getCommandPath(cmd.data);

			if (path.length === 1) {
				logger.error(
					`Flat command "/${root}" cannot coexist with subcommands under "/${root}"; skipping flat command.`,
				);
				continue;
			}

			if (path.length === 2) {
				const subName = normalizeSegment(path[1]);
				const childOptions: ApplicationCommandOption[] | undefined =
					cmd.data.options;
				const hasSubcommands =
					childOptions?.some(
						(opt) => opt.type === ApplicationCommandOptionType.SubCommand,
					) ?? false;

				if (hasSubcommands) {
					if (subcommandNames.has(subName)) {
						logger.error(
							`Subcommand group "/${root} ${subName}" collides with an existing subcommand of the same name.`,
						);
						continue;
					}
					const validSubOpts = structuredClone(
						(childOptions ?? []).filter(
							(opt) => opt.type === ApplicationCommandOptionType.SubCommand,
						),
					);
					const existingGroup = subcommandGroups.get(subName);
					if (existingGroup) {
						existingGroup.description = cmd.data.description;
						const seenSubs = new Set(
							(existingGroup.options ?? []).map((o) => o.name),
						);
						const merged = [...(existingGroup.options ?? [])];
						for (const opt of validSubOpts) {
							if (!seenSubs.has(opt.name)) {
								seenSubs.add(opt.name);
								merged.push(opt);
							}
						}
						if (merged.length > 25) {
							logger.error(
								`Subcommand group "/${root} ${subName}" has ${merged.length} options (Discord limit is 25).`,
							);
						}
						existingGroup.options = merged.slice(0, 25);
					} else {
						if (validSubOpts.length > 25) {
							logger.error(
								`Subcommand group "/${root} ${subName}" has ${validSubOpts.length} options (Discord limit is 25).`,
							);
						}
						const groupOption: ApplicationCommandOption = {
							type: ApplicationCommandOptionType.SubCommandGroup,
							name: subName,
							description: cmd.data.description,
							options: validSubOpts.slice(0, 25),
						};
						subcommandGroups.set(subName, groupOption);
						options.push(groupOption);
					}
					continue;
				}

				if (subcommandGroups.has(subName)) {
					logger.error(
						`Subcommand "/${root} ${subName}" collides with an existing subcommand group of the same name.`,
					);
					continue;
				}
				if (subcommandNames.has(subName)) {
					logger.error(`Duplicate subcommand "/${root} ${subName}"; skipping.`);
					continue;
				}
				subcommandNames.add(subName);

				const option: ApplicationCommandOption = {
					type: ApplicationCommandOptionType.SubCommand,
					name: subName,
					description: cmd.data.description,
				};
				if (childOptions !== undefined) {
					option.options = structuredClone(childOptions).slice(0, 25);
				}
				options.push(option);
				continue;
			}

			const groupName = normalizeSegment(path[1]);
			const subName = normalizeSegment(path[2]);
			if (subcommandNames.has(groupName)) {
				logger.error(
					`Subcommand group "/${root} ${groupName}" collides with an existing subcommand of the same name.`,
				);
				continue;
			}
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
				subOpt.options = structuredClone(cmd.data.options).slice(0, 25);
			}
			if (groupOpt.options!.some((o) => o.name === subName)) {
				logger.error(
					`Duplicate subcommand "/${root} ${groupName} ${subName}"; skipping.`,
				);
				continue;
			}
			if (groupOpt.options!.length < 25) {
				groupOpt.options!.push(subOpt);
			} else {
				logger.error(
					`Subcommand group "/${root} ${groupName}" exceeds 25 subcommands; dropping "${subName}".`,
				);
			}
		}

		if (options.length > 25) {
			logger.error(
				`Root command "/${root}" has ${options.length} top-level options (Discord limit is 25); ${options.length - 25} option(s) will be dropped!`,
			);
		}

		const firstData = (cmds.find((c) => getCommandPath(c.data).length > 1)
			?.data ?? cmds[0].data) as RESTPostAPIApplicationCommandsJSONBody;
		const rootPayload: RESTPostAPIApplicationCommandsJSONBody = {
			name: root,
			description: `${root} commands`.slice(0, 100),
			type: ApplicationCommandType.ChatInput,
			integration_types: firstData.integration_types ?? [
				ApplicationIntegrationType.UserInstall,
			],
			contexts: firstData.contexts ?? [
				InteractionContextType.Guild,
				InteractionContextType.BotDM,
				InteractionContextType.PrivateChannel,
			],
			options: options.slice(0, 25),
		};
		if (firstData.nsfw !== undefined) {
			rootPayload.nsfw = firstData.nsfw;
		}
		if (firstData.default_member_permissions !== undefined) {
			rootPayload.default_member_permissions =
				firstData.default_member_permissions;
		}

		payload.push(rootPayload);
	}

	return applyCommandLocalizations(payload);
}

export function resolveCommandFromInteraction(
	commands: Map<string, Command>,
	interaction: APIInteraction,
): { command: Command; key: string } | null {
	const root = interaction.data?.name;
	if (!root) return null;

	const cmdType = interaction.data?.type ?? ApplicationCommandType.ChatInput;
	if (cmdType !== ApplicationCommandType.ChatInput) {
		const rootCmd = commands.get(root);
		return rootCmd ? { command: rootCmd, key: root } : null;
	}

	const normalizedRoot = normalizeSegment(root);
	const opt0 = interaction.data?.options?.[0];

	if (opt0?.type === ApplicationCommandOptionType.SubCommandGroup) {
		const opt1 = opt0.options?.[0];
		if (opt1?.name) {
			const key = `${normalizedRoot} ${opt0.name} ${opt1.name}`;
			const cmd = commands.get(key);
			if (cmd) return { command: cmd, key };
		}
		const groupKey = `${normalizedRoot} ${opt0.name}`;
		const groupCmd = commands.get(groupKey);
		if (groupCmd) return { command: groupCmd, key: groupKey };
	} else if (opt0?.type === ApplicationCommandOptionType.SubCommand) {
		const subKey = `${normalizedRoot} ${opt0.name}`;
		const subCmd = commands.get(subKey);
		if (subCmd) return { command: subCmd, key: subKey };
	}

	const rootCmd = commands.get(normalizedRoot);
	return rootCmd ? { command: rootCmd, key: normalizedRoot } : null;
}
