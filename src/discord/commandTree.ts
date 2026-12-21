/**
 * Credits: The OpenUwU Project
 * Author:  @bre4d777 and collaborators
 * Project: Assistant Chawn
 * github.com/openUwU/assistant-chawn
 */

import { applyCommandLocalizations } from "../lib/cmdLocalizations.js";
import { getCommandPath } from "./builders/commands.js";
import { collectOptionListErrors } from "./builders/utils.js";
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

const DEFAULT_INTEGRATION_TYPES = [ApplicationIntegrationType.UserInstall];
const DEFAULT_CONTEXTS = [
	InteractionContextType.Guild,
	InteractionContextType.BotDM,
	InteractionContextType.PrivateChannel,
];

function normalizeIntegrationTypes(
	data: RESTPostAPIApplicationCommandsJSONBody,
): number[] {
	return [...(data.integration_types ?? DEFAULT_INTEGRATION_TYPES)].sort(
		(a, b) => a - b,
	);
}

function normalizeContexts(
	data: RESTPostAPIApplicationCommandsJSONBody,
): number[] {
	return [...(data.contexts ?? DEFAULT_CONTEXTS)].sort((a, b) => a - b);
}

function arraysEqual(a: readonly number[], b: readonly number[]): boolean {
	return a.length === b.length && a.every((value, index) => value === b[index]);
}

function commandLabel(data: RESTPostAPIApplicationCommandsJSONBody): string {
	const path = getCommandPath(data);
	return `/${path.join(" ")}`;
}

function hasSubcommandDefinitions(
	data: RESTPostAPIApplicationCommandsJSONBody,
): boolean {
	return (
		Array.isArray(data.options) &&
		data.options.some(
			(opt) =>
				opt.type === ApplicationCommandOptionType.SubCommand ||
				opt.type === ApplicationCommandOptionType.SubCommandGroup,
		)
	);
}

function validateOptionStructure(
	data: RESTPostAPIApplicationCommandsJSONBody,
	path: string[],
	errors: string[],
): void {
	const label = commandLabel(data);
	const isChatInput =
		(data.type ?? ApplicationCommandType.ChatInput) ===
		ApplicationCommandType.ChatInput;
	if (!isChatInput) {
		if (data.options !== undefined) {
			errors.push(`${label}: context/message commands cannot declare options.`);
		}
		return;
	}
	if (path.length > 3) {
		errors.push(`${label}: command path supports at most 3 segments.`);
		return;
	}
	if (path.length === 1) {
		errors.push(
			...collectOptionListErrors(data.options ?? [], label, "mixed-root"),
		);
		return;
	}
	if (path.length === 2 && hasSubcommandDefinitions(data)) {
		errors.push(...collectOptionListErrors(data.options, label, "subcommands"));
		return;
	}
	errors.push(...collectOptionListErrors(data.options ?? [], label, "plain"));
}

interface GroupedCommand {
	cmd: Command;
	data: RESTPostAPIApplicationCommandsJSONBody;
	cmdType: ApplicationCommandType;
	root: string;
}

export function buildDeployPayload(
	commands: Iterable<Command>,
): RESTPostAPIApplicationCommandsJSONBody[] {
	const entries = [...commands];
	const errors: string[] = [];
	const seenCommandKeys = new Set<string>();
	const grouped = new Map<string, GroupedCommand[]>();

	for (const [index, cmd] of entries.entries()) {
		const data = cmd?.data as
			RESTPostAPIApplicationCommandsJSONBody | undefined;
		if (!data || typeof data !== "object") {
			errors.push(`Command at index ${index}: data must be an object.`);
			continue;
		}
		const cmdType = (data.type ??
			ApplicationCommandType.ChatInput) as ApplicationCommandType;
		if (
			cmdType !== ApplicationCommandType.ChatInput &&
			cmdType !== ApplicationCommandType.User &&
			cmdType !== ApplicationCommandType.Message
		) {
			errors.push(
				`Command at index ${index}: invalid command type ${String(cmdType)}.`,
			);
			continue;
		}
		const path = getCommandPath(data).map((seg, i, arr) =>
			normalizeSegment(
				seg,
				cmdType === ApplicationCommandType.ChatInput || i < arr.length - 1,
			),
		);
		if (path.length === 0 || path.some((seg) => !seg)) {
			errors.push(
				`Command at index ${index}: command name path is empty/invalid.`,
			);
			continue;
		}
		const label = commandLabel(data);
		const identity = `${cmdType}:${path.join(" ")}`;
		if (seenCommandKeys.has(identity)) {
			errors.push(`${label}: duplicate command definition (${identity}).`);
		}
		seenCommandKeys.add(identity);
		validateOptionStructure(data, path, errors);

		const root = path[0];
		const groupKey = `${cmdType}:${root}`;
		const entry: GroupedCommand = { cmd, data, cmdType, root };
		const list = grouped.get(groupKey);
		if (list) list.push(entry);
		else grouped.set(groupKey, [entry]);
	}

	if (errors.length > 0) {
		throw new Error(`Invalid command definitions:\n- ${errors.join("\n- ")}`);
	}

	const payload: RESTPostAPIApplicationCommandsJSONBody[] = [];

	for (const [groupKey, cmds] of grouped.entries()) {
		const root = cmds[0].root;
		const rootLabel = `/${root}`;
		const groupErrors: string[] = [];

		if (cmds.length === 1 && getCommandPath(cmds[0].data).length === 1) {
			payload.push(structuredClone(cmds[0].data));
			continue;
		}

		const flatCommands = cmds.filter(
			(entry) => getCommandPath(entry.data).length === 1,
		);
		if (flatCommands.length > 0) {
			groupErrors.push(
				`${rootLabel}: flat command cannot coexist with subcommands under the same root.`,
			);
		}

		const integrationTypes = normalizeIntegrationTypes(cmds[0].data);
		const contexts = normalizeContexts(cmds[0].data);
		const nsfw = cmds[0].data.nsfw ?? false;
		const defaultMemberPermissions =
			cmds[0].data.default_member_permissions ?? null;
		for (const entry of cmds.slice(1)) {
			if (
				!arraysEqual(integrationTypes, normalizeIntegrationTypes(entry.data))
			) {
				groupErrors.push(
					`${rootLabel}: conflicting integration_types among grouped commands (${commandLabel(entry.data)}).`,
				);
			}
			if (!arraysEqual(contexts, normalizeContexts(entry.data))) {
				groupErrors.push(
					`${rootLabel}: conflicting contexts among grouped commands (${commandLabel(entry.data)}).`,
				);
			}
			if ((entry.data.nsfw ?? false) !== nsfw) {
				groupErrors.push(
					`${rootLabel}: conflicting nsfw flags among grouped commands (${commandLabel(entry.data)}).`,
				);
			}
			if (
				(entry.data.default_member_permissions ?? null) !==
				defaultMemberPermissions
			) {
				groupErrors.push(
					`${rootLabel}: conflicting default_member_permissions among grouped commands (${commandLabel(entry.data)}).`,
				);
			}
		}

		const options: ApplicationCommandOption[] = [];
		const subcommandGroups = new Map<string, ApplicationCommandOption>();
		const explicitSubcommandGroups = new Set<string>();
		const subcommandNames = new Set<string>();

		for (const entry of cmds) {
			const path = getCommandPath(entry.data);
			if (path.length === 1) continue;
			const data = entry.data;

			if (path.length === 2 && hasSubcommandDefinitions(data)) {
				const groupName = normalizeSegment(path[1]);
				if (subcommandNames.has(groupName)) {
					groupErrors.push(
						`${rootLabel}: subcommand group "${groupName}" collides with an existing subcommand of the same name.`,
					);
					continue;
				}
				if (explicitSubcommandGroups.has(groupName)) {
					groupErrors.push(
						`${rootLabel}: duplicate subcommand group "${groupName}".`,
					);
					continue;
				}
				const existingGroup = subcommandGroups.get(groupName);
				if (existingGroup) {
					// Merge into a group synthesized by an earlier three-segment command.
					const incoming = structuredClone(data.options ?? []);
					const existingNames = new Set(
						(existingGroup.options ?? []).map((opt) => opt.name),
					);
					let hasConflict = false;
					for (const sub of incoming) {
						if (existingNames.has(sub.name)) {
							groupErrors.push(
								`${rootLabel}: duplicate subcommand "${groupName} ${sub.name}".`,
							);
							hasConflict = true;
						}
						existingNames.add(sub.name);
					}
					if (hasConflict) continue;
					existingGroup.description = data.description;
					existingGroup.options = [
						...(existingGroup.options ?? []),
						...incoming,
					];
					explicitSubcommandGroups.add(groupName);
					continue;
				}
				const groupOption: ApplicationCommandOption = {
					type: ApplicationCommandOptionType.SubCommandGroup,
					name: groupName,
					description: data.description,
					options: structuredClone(data.options ?? []),
				};
				explicitSubcommandGroups.add(groupName);
				subcommandGroups.set(groupName, groupOption);
				options.push(groupOption);
				continue;
			}

			if (path.length === 2) {
				const subName = normalizeSegment(path[1]);
				if (subcommandGroups.has(subName)) {
					groupErrors.push(
						`${rootLabel}: subcommand "${subName}" collides with an existing subcommand group of the same name.`,
					);
					continue;
				}
				if (subcommandNames.has(subName)) {
					groupErrors.push(`${rootLabel}: duplicate subcommand "${subName}".`);
					continue;
				}
				subcommandNames.add(subName);
				const option: ApplicationCommandOption = {
					type: ApplicationCommandOptionType.SubCommand,
					name: subName,
					description: data.description,
				};
				if (data.options !== undefined) {
					option.options = structuredClone(data.options);
				}
				options.push(option);
				continue;
			}

			const groupName = normalizeSegment(path[1]);
			const subName = normalizeSegment(path[2]);
			if (subcommandNames.has(groupName)) {
				groupErrors.push(
					`${rootLabel}: subcommand group "${groupName}" collides with an existing subcommand of the same name.`,
				);
				continue;
			}
			let groupOpt = subcommandGroups.get(groupName);
			if (!groupOpt) {
				groupOpt = {
					type: ApplicationCommandOptionType.SubCommandGroup,
					name: groupName,
					description: `${groupName} commands`.slice(0, 100),
					options: [],
				};
				subcommandGroups.set(groupName, groupOpt);
				options.push(groupOpt);
			}
			if (groupOpt.options!.some((o) => o.name === subName)) {
				groupErrors.push(
					`${rootLabel}: duplicate subcommand "${groupName} ${subName}".`,
				);
				continue;
			}
			const subOpt: ApplicationCommandOption = {
				type: ApplicationCommandOptionType.SubCommand,
				name: subName,
				description: data.description,
			};
			if (data.options !== undefined) {
				subOpt.options = structuredClone(data.options);
			}
			groupOpt.options!.push(subOpt);
		}

		if (options.length > 25) {
			groupErrors.push(
				`${rootLabel}: has ${options.length} top-level options (Discord limit is 25).`,
			);
		}
		for (const option of options) {
			if (
				option.type === ApplicationCommandOptionType.SubCommandGroup &&
				(option.options?.length ?? 0) < 1
			) {
				groupErrors.push(
					`${rootLabel} ${option.name}: subcommand group must contain at least one subcommand.`,
				);
			}
			if (
				option.type === ApplicationCommandOptionType.SubCommandGroup &&
				(option.options?.length ?? 0) > 25
			) {
				groupErrors.push(
					`${rootLabel} ${option.name}: subcommand group has ${option.options!.length} subcommands (Discord limit is 25).`,
				);
			}
			if (
				(option.options?.length ?? 0) > 25 &&
				option.type === ApplicationCommandOptionType.SubCommand
			) {
				groupErrors.push(
					`${rootLabel} ${option.name}: has ${option.options!.length} options (Discord limit is 25).`,
				);
			}
		}

		const firstData = cmds[0].data;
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
			options,
		};
		if (firstData.nsfw !== undefined) {
			rootPayload.nsfw = firstData.nsfw;
		}
		if (firstData.default_member_permissions !== undefined) {
			rootPayload.default_member_permissions =
				firstData.default_member_permissions;
		}

		if (groupErrors.length > 0) {
			throw new Error(
				`Invalid command group ${groupKey}:\n- ${groupErrors.join("\n- ")}`,
			);
		}
		payload.push(rootPayload);
	}

	const chatInputCount = payload.filter(
		(cmd) =>
			(cmd.type ?? ApplicationCommandType.ChatInput) ===
			ApplicationCommandType.ChatInput,
	).length;
	if (chatInputCount > 100) {
		throw new Error(
			`Invalid command definitions: ${chatInputCount} global chat-input commands exceed Discord's limit of 100.`,
		);
	}

	return applyCommandLocalizations(payload);
}

function hasMatchingRootOption(
	command: Command,
	type: ApplicationCommandOptionType,
	name: string,
	subName?: string,
): boolean {
	const options = command.data?.options;
	if (!Array.isArray(options)) return false;
	const match = options.find(
		(opt: ApplicationCommandOption) =>
			opt.type === type && normalizeSegment(String(opt.name)) === name,
	) as ApplicationCommandOption | undefined;
	if (!match) return false;
	if (subName === undefined) return true;
	return (
		Array.isArray(match.options) &&
		match.options.some(
			(opt) =>
				opt.type === ApplicationCommandOptionType.SubCommand &&
				normalizeSegment(String(opt.name)) === subName,
		)
	);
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
	const opt1 = opt0?.options?.[0];

	if (opt0?.type === ApplicationCommandOptionType.SubCommandGroup) {
		const groupName = opt0.name ? normalizeSegment(opt0.name) : "";
		if (groupName && opt1?.name) {
			const subName = normalizeSegment(opt1.name);
			const key = `${normalizedRoot} ${groupName} ${subName}`;
			const cmd = commands.get(key);
			if (cmd) return { command: cmd, key };
		}
		if (groupName) {
			const groupKey = `${normalizedRoot} ${groupName}`;
			const groupCmd = commands.get(groupKey);
			if (groupCmd) {
				if (!opt1?.name) {
					return { command: groupCmd, key: groupKey };
				}
				const subName = normalizeSegment(opt1.name);
				if (
					Array.isArray(groupCmd.data?.options) &&
					groupCmd.data.options.some(
						(opt: ApplicationCommandOption) =>
							opt.type === ApplicationCommandOptionType.SubCommand &&
							normalizeSegment(String(opt.name)) === subName,
					)
				) {
					return { command: groupCmd, key: groupKey };
				}
				return null;
			}
			const rootCmd = commands.get(normalizedRoot);
			if (
				rootCmd &&
				hasMatchingRootOption(
					rootCmd,
					ApplicationCommandOptionType.SubCommandGroup,
					groupName,
					opt1?.name ? normalizeSegment(opt1.name) : undefined,
				)
			) {
				return { command: rootCmd, key: normalizedRoot };
			}
		}
		return null;
	}

	if (opt0?.type === ApplicationCommandOptionType.SubCommand) {
		const subName = opt0.name ? normalizeSegment(opt0.name) : "";
		if (!subName) return null;
		const subKey = `${normalizedRoot} ${subName}`;
		const subCmd = commands.get(subKey);
		if (subCmd) return { command: subCmd, key: subKey };
		const rootCmd = commands.get(normalizedRoot);
		if (
			rootCmd &&
			hasMatchingRootOption(
				rootCmd,
				ApplicationCommandOptionType.SubCommand,
				subName,
			)
		) {
			return { command: rootCmd, key: normalizedRoot };
		}
		return null;
	}

	const rootCmd = commands.get(normalizedRoot);
	if (!rootCmd) return null;
	if (hasSubcommandDefinitions(rootCmd.data)) return null;
	return { command: rootCmd, key: normalizedRoot };
}
