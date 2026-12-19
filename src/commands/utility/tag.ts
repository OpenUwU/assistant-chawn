/**
 * Credits: The OpenUwU Project
 * Author:  @bre4d777 and collaborators
 * Project: Assistant Chawn
 * github.com/openUwU/assistant-chawn
 */

import {
	clearTags,
	countTags,
	createTag,
	deleteTag,
	editTag,
	getTag,
	incrementTagUses,
	listTags,
	MAX_TAG_CONTENT_LENGTH,
	MAX_TAG_NAME_LENGTH,
	MAX_TAGS_PER_USER,
	renameTag,
	setTag,
	type TagWriteResult,
} from "../../db/tags.js";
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

function writeErrorMessage(
	locale: ReturnType<typeof resolveLocale>,
	result: Extract<TagWriteResult, { ok: false }>,
	name: string,
): string {
	switch (result.reason) {
		case "invalid_name":
			return t(locale, "utility.tag.invalidName", {
				max: String(MAX_TAG_NAME_LENGTH),
			});
		case "invalid_content":
			return t(locale, "utility.tag.invalidContent", {
				max: String(MAX_TAG_CONTENT_LENGTH),
			});
		case "exists":
			return t(locale, "utility.tag.alreadyExists", {
				name: name.slice(0, 100),
			});
		case "not_found":
			return t(locale, "utility.tag.notFound", { name: name.slice(0, 100) });
		case "limit":
			return t(locale, "utility.tag.limitReached", {
				max: String(MAX_TAGS_PER_USER),
			});
	}
}

const command: Command = {
	data: slashCommand("tag", "Save and send personal text tags (up to 25).", [
		subcommand("send", "Send one of your saved tags", [
			stringOption("name", "Tag name", true, { autocomplete: true }),
		]),
		subcommand("set", "Create or update a tag", [
			stringOption("name", "Tag name (max 32 chars)", true),
			stringOption("content", "Tag text content (max 2000 chars)", true),
		]),
		subcommand("create", "Create a new tag", [
			stringOption("name", "Tag name (max 32 chars)", true),
			stringOption("content", "Tag text content (max 2000 chars)", true),
		]),
		subcommand("edit", "Edit an existing tag", [
			stringOption("name", "Tag name", true, { autocomplete: true }),
			stringOption("content", "New tag text content", true),
		]),
		subcommand("rename", "Rename an existing tag", [
			stringOption("name", "Current tag name", true, { autocomplete: true }),
			stringOption("new_name", "New tag name", true),
		]),
		subcommand("info", "View details about a tag", [
			stringOption("name", "Tag name", true, { autocomplete: true }),
		]),
		subcommand("list", "List all of your saved tags", []),
		subcommand("delete", "Delete a saved tag", [
			stringOption("name", "Tag name", true, { autocomplete: true }),
		]),
		subcommand("clear", "Delete all of your saved tags", []),
	]),

	autocomplete: async (interaction: APIInteraction, client: BotClient) => {
		const userId = getInteractionUser(interaction).id;
		const focused = getFocusedOption(interaction);
		const query = (focused?.value ?? "").trim().toLowerCase();

		const choices = listTags(userId)
			.filter((tag) => !query || tag.name.includes(query))
			.slice(0, 25)
			.map((tag) => ({
				name: `${tag.name} (${tag.uses})`.slice(0, 100),
				value: tag.name,
			}));

		await respondAutocomplete(interaction, client, choices);
	},

	cooldown: 2_000,
	execute: async (interaction: APIInteraction, client: BotClient) => {
		const locale = resolveLocale(interaction);
		const userId = getInteractionUser(interaction).id;
		const sub = getSubcommand(interaction);

		if (sub === "send") {
			const name = getStringOption(interaction, "name") ?? "";
			const tag = getTag(userId, name);
			if (!tag) {
				await editReply(interaction, client, {
					components: [
						errorContainer(
							t(locale, "utility.tag.notFound", { name: name.slice(0, 100) }),
							locale,
						),
					],
					flags: MessageFlags.IsComponentsV2,
				});
				return;
			}
			incrementTagUses(userId, tag.name);
			await editReply(interaction, client, {
				content: tag.content.slice(0, 2000),
				allowed_mentions: { parse: [] },
			});
			return;
		}

		if (sub === "set" || sub === "create" || sub === "edit") {
			const name = getStringOption(interaction, "name") ?? "";
			const content = getStringOption(interaction, "content") ?? "";
			const result =
				sub === "set"
					? setTag(userId, name, content)
					: sub === "create"
						? createTag(userId, name, content)
						: editTag(userId, name, content);

			if (!result.ok) {
				await editReply(interaction, client, {
					components: [
						errorContainer(writeErrorMessage(locale, result, name), locale),
					],
					flags: MessageFlags.IsComponentsV2,
				});
				return;
			}

			const count = countTags(userId);
			const key = result.created
				? "utility.tag.created"
				: "utility.tag.updated";
			await editReply(interaction, client, {
				components: [
					baseContainer([
						TextDisplay(
							t(locale, key, {
								name: result.tag.name,
								count: String(count),
								max: String(MAX_TAGS_PER_USER),
							}),
						),
					]),
				],
				flags: MessageFlags.IsComponentsV2,
			});
			return;
		}

		if (sub === "rename") {
			const name = getStringOption(interaction, "name") ?? "";
			const newName = getStringOption(interaction, "new_name") ?? "";
			const result = renameTag(userId, name, newName);

			if (!result.ok) {
				await editReply(interaction, client, {
					components: [
						errorContainer(
							writeErrorMessage(
								locale,
								result,
								result.reason === "exists" ? newName : name,
							),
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
							t(locale, "utility.tag.renamed", {
								oldName: name.trim().toLowerCase(),
								newName: result.tag.name,
							}),
						),
					]),
				],
				flags: MessageFlags.IsComponentsV2,
			});
			return;
		}

		if (sub === "info") {
			const name = getStringOption(interaction, "name") ?? "";
			const tag = getTag(userId, name);
			if (!tag) {
				await editReply(interaction, client, {
					components: [
						errorContainer(
							t(locale, "utility.tag.notFound", { name: name.slice(0, 100) }),
							locale,
						),
					],
					flags: MessageFlags.IsComponentsV2,
				});
				return;
			}

			const createdSec = Math.floor(tag.createdAt / 1000);
			const updatedSec = Math.floor(tag.updatedAt / 1000);
			const lines = [
				`### ${tag.name}`,
				`- ${t(locale, "utility.tag.usesLabel")}: **${tag.uses}**`,
				`- ${t(locale, "utility.tag.lengthLabel")}: **${tag.content.length}/${MAX_TAG_CONTENT_LENGTH}**`,
				`- ${t(locale, "utility.tag.createdLabel")}: <t:${createdSec}:R>`,
				`- ${t(locale, "utility.tag.updatedLabel")}: <t:${updatedSec}:R>`,
			];

			await editReply(interaction, client, {
				components: [baseContainer([TextDisplay(lines.join("\n"))])],
				flags: MessageFlags.IsComponentsV2,
			});
			return;
		}

		if (sub === "list") {
			const tags = listTags(userId);
			if (tags.length === 0) {
				await editReply(interaction, client, {
					components: [
						baseContainer([TextDisplay(t(locale, "utility.tag.empty"))]),
					],
					flags: MessageFlags.IsComponentsV2,
				});
				return;
			}

			const lines = tags.map(
				(tag, idx) =>
					`${idx + 1}. \`${tag.name}\` — ${t(locale, "utility.tag.usesCount", { count: String(tag.uses) })}`,
			);
			await editReply(interaction, client, {
				components: [
					baseContainer([
						TextDisplay(
							`### ${t(locale, "utility.tag.listTitle", { count: String(tags.length), max: String(MAX_TAGS_PER_USER) })}`,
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
			const name = getStringOption(interaction, "name") ?? "";
			const deleted = deleteTag(userId, name);
			if (!deleted) {
				await editReply(interaction, client, {
					components: [
						errorContainer(
							t(locale, "utility.tag.notFound", { name: name.slice(0, 100) }),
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
							t(locale, "utility.tag.deleted", {
								name: name.trim().toLowerCase(),
								count: String(countTags(userId)),
								max: String(MAX_TAGS_PER_USER),
							}),
						),
					]),
				],
				flags: MessageFlags.IsComponentsV2,
			});
			return;
		}

		if (sub === "clear") {
			const removed = clearTags(userId);
			await editReply(interaction, client, {
				components: [
					baseContainer([
						TextDisplay(
							removed === 0
								? t(locale, "utility.tag.empty")
								: t(locale, "utility.tag.cleared", { count: String(removed) }),
						),
					]),
				],
				flags: MessageFlags.IsComponentsV2,
			});
			return;
		}
	},
};

export default command;
