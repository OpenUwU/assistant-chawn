import assert from "node:assert/strict";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, it } from "node:test";
import { pathToFileURL } from "node:url";
import {
	ApplicationCommandOptionType,
	ApplicationCommandType,
	ApplicationIntegrationType,
	BotClient,
	ButtonStyle,
	ComponentType,
	DiscordREST,
	HTTPError,
	InteractionContextType,
	InteractionResponseType,
	InteractionType,
	MenuActionItemStyle,
	MessageFlags,
	attachmentOption,
	buildDeployPayload,
	button,
	channelSelectMenu,
	checkbox,
	checkboxGroup,
	collapsible,
	colorPicker,
	container,
	fileUpload,
	integerOption,
	linkButton,
	mediaGallery,
	menuActionItem,
	modal,
	numberOption,
	overflowMenu,
	slashCommand,
	stringOption,
	stringSelectMenu,
	subcommand,
	subcommandGroup,
	textDisplay,
	textInput,
	thumbnail,
	userSelectMenu,
} from "../src/discord/index.js";
import { validateModalData } from "../src/discord/builders/validate.js";
import { loadCommands } from "../src/commands/index.js";
import reminderCommand from "../src/commands/utility/reminder.js";
import { clearReminders, listReminders } from "../src/db/reminders.js";
import { isUserDmEnabled, setUserDmEnabled } from "../src/db/users.js";
import setupButtons from "../src/interactions/buttons/setup.js";
import readyEvent from "../src/events/ready.js";
import interactionCreateEvent from "../src/events/interactionCreate.js";
import { loadHandlerEntries } from "../src/interactions/loader.js";
import { stopReminderScheduler } from "../src/lib/reminders.js";
import {
	buildCustomId,
	checkCommandInteractionPolicy,
	deferReply,
	deferUpdate,
	disableMessageComponents,
	followUp,
	getCustomIdCacheMissCount,
	getInteractionAuthorization,
	getInteractionResponseState,
	parseCustomId,
	replyInteraction,
	resetCustomIdCacheMisses,
	respondAutocomplete,
	sanitizeMessageData,
	showModal,
} from "../src/lib/interactions.js";
import { fetchJson } from "../src/utils/http.js";

let interactionCounter = 0;
function makeInteraction(overrides: Record<string, unknown> = {}): any {
	interactionCounter += 1;
	return {
		id: `interaction-${interactionCounter}`,
		application_id: "app-1",
		type: InteractionType.ApplicationCommand,
		token: "interaction-token",
		version: 1,
		user: {
			id: "user-1",
			username: "User",
			discriminator: "0",
			avatar: null,
		},
		locale: "en",
		context: InteractionContextType.BotDM,
		authorizing_integration_owners: { "1": "user-1" },
		app_permissions: String(1 << 11),
		data: {
			name: "test",
			type: ApplicationCommandType.ChatInput,
			options: [],
		},
		...overrides,
	};
}

const fakeMessage = { id: "message-1" };

function makeFakeClient(extra: Record<string, unknown> = {}): any {
	const calls: Array<{ kind: string; args: any[] }> = [];
	const rest = {
		createInteractionResponse: async (...args: any[]) => {
			calls.push({ kind: "createInteractionResponse", args });
		},
		editOriginalInteractionResponse: async (...args: any[]) => {
			calls.push({ kind: "editOriginalInteractionResponse", args });
			return fakeMessage;
		},
		createFollowupMessage: async (...args: any[]) => {
			calls.push({ kind: "createFollowupMessage", args });
			return fakeMessage;
		},
		sendDM: async (...args: any[]) => {
			calls.push({ kind: "sendDM", args });
			return fakeMessage;
		},
		...(extra.rest as Record<string, unknown> | undefined),
	};
	const client = {
		applicationId: "app-1",
		rest,
		...(extra as Record<string, unknown>),
	};
	(client as any).rest = rest;
	return { client, calls };
}

function hasFlag(flags: number | undefined, flag: number): boolean {
	return ((flags ?? 0) & flag) !== 0;
}

describe("Shared message sanitizer and sendDM (D9/D12.6/D21/D25)", () => {
	it("truncates content, defaults/preserves allowed_mentions, and validates V2 shapes", () => {
		const truncated = sanitizeMessageData({ content: "x".repeat(2050) });
		assert.equal(truncated.content?.length, 2000);
		assert.deepEqual(truncated.allowed_mentions, { parse: [] });

		const preserved = sanitizeMessageData({
			content: "hi",
			allowed_mentions: { parse: ["users"], users: ["123"] },
		});
		assert.deepEqual(preserved.allowed_mentions, {
			parse: ["users"],
			users: ["123"],
		});

		assert.throws(
			() =>
				sanitizeMessageData({
					content: "hi",
					flags: MessageFlags.IsComponentsV2,
					components: [textDisplay("ok")],
				}),
			TypeError,
		);
		assert.throws(
			() =>
				sanitizeMessageData({
					embeds: [],
					flags: MessageFlags.IsComponentsV2,
					components: [textDisplay("ok")],
				}),
			TypeError,
		);
		assert.throws(
			() => sanitizeMessageData({ flags: MessageFlags.IsComponentsV2 }),
			TypeError,
		);
		assert.throws(
			() =>
				sanitizeMessageData({
					flags: MessageFlags.IsComponentsV2,
					components: [],
				}),
			TypeError,
		);

		const cappedComponents = sanitizeMessageData({
			flags: MessageFlags.IsComponentsV2,
			components: Array.from({ length: 50 }, () => textDisplay("x")),
		});
		assert.equal(cappedComponents.components?.length, 40);

		const cappedText = sanitizeMessageData({
			flags: MessageFlags.IsComponentsV2,
			components: Array.from({ length: 40 }, () =>
				textDisplay("y".repeat(4000)),
			),
		});
		const totalText = (cappedText.components ?? []).reduce(
			(total, component) =>
				total +
				(component.type === ComponentType.TextDisplay &&
				typeof component.content === "string"
					? component.content.length
					: 0),
			0,
		);
		assert.ok(totalText > 0);
		assert.ok(totalText <= 4000);
	});

	it("validates legacy row limits, select placement, premium buttons, and unique custom_ids", () => {
		assert.throws(
			() =>
				sanitizeMessageData({
					components: Array.from({ length: 6 }, (_, index) => ({
						type: ComponentType.ActionRow,
						components: [button(`row_${index}`, "B")],
					})) as any,
				}),
			RangeError,
		);

		assert.throws(
			() =>
				sanitizeMessageData({
					components: [
						{
							type: ComponentType.ActionRow,
							components: [button("dup", "A"), button("dup", "B")],
						},
					] as any,
				}),
			RangeError,
		);

		assert.throws(
			() =>
				sanitizeMessageData({
					components: [
						{
							type: ComponentType.ActionRow,
							components: [
								button("mixed", "A"),
								stringSelectMenu("select", [{ label: "A", value: "a" }]),
							],
						},
					] as any,
				}),
			TypeError,
		);

		assert.throws(
			() =>
				sanitizeMessageData({
					components: [
						{
							type: ComponentType.ActionRow,
							components: [
								{
									type: ComponentType.Button,
									style: ButtonStyle.Premium,
									sku_id: "1234567890",
								},
							],
						},
					] as any,
				}),
			TypeError,
		);

		const valid = sanitizeMessageData({
			components: [
				{
					type: ComponentType.ActionRow,
					components: [button("valid", "OK")],
				},
			] as any,
		});
		assert.equal(valid.components?.length, 1);
	});

	it("sendDM sanitizes content and V2 components while preserving caller mentions", async () => {
		const rest = new DiscordREST({ token: "tok" });
		const posted: Array<{ path: string; body: any }> = [];
		(rest as any).createDM = async () => ({ id: "dm-channel" });
		(rest as any).post = async (path: string, body: any) => {
			posted.push({ path, body });
			return fakeMessage;
		};

		try {
			await rest.sendDM("recipient-1", {
				content: "z".repeat(2100),
				allowed_mentions: { parse: ["users"], users: ["42"] },
			});
			assert.equal(posted[0].path, "/channels/dm-channel/messages");
			assert.equal(posted[0].body.content.length, 2000);
			assert.deepEqual(posted[0].body.allowed_mentions, {
				parse: ["users"],
				users: ["42"],
			});

			await rest.sendDM("recipient-1", { content: "hello" });
			assert.deepEqual(posted[1].body.allowed_mentions, { parse: [] });

			await assert.rejects(
				() =>
					rest.sendDM("recipient-1", {
						flags: MessageFlags.IsComponentsV2,
					}),
				TypeError,
			);

			await rest.sendDM("recipient-1", {
				flags: MessageFlags.IsComponentsV2,
				components: Array.from({ length: 50 }, () => textDisplay("v2")),
			});
			const last = posted[posted.length - 1];
			assert.equal(last.body.components.length, 40);
		} finally {
			rest.destroy();
		}
	});
});

describe("Strict builder and deploy validation (D7/D8/D19/D22/U5)", () => {
	it("rejects non-finite numbers, invalid styles, IDs, URLs, and option metadata", () => {
		assert.throws(() => button("b", "B", Number.NaN), TypeError);
		assert.throws(() => button("b", "B", 2.5), TypeError);
		assert.throws(() => button("b", "B", { style: 99 }), TypeError);
		assert.throws(() => container([textDisplay("x")], Number.NaN), TypeError);
		assert.throws(() => container([textDisplay("x")], 1.5), TypeError);

		assert.throws(
			() => textInput("t", 1, { minLength: Number.NaN }),
			TypeError,
		);
		assert.throws(
			() => textInput("t", 1, { maxLength: Number.NaN }),
			TypeError,
		);
		assert.throws(
			() => colorPicker("c", { defaultColor: Number.NaN }),
			TypeError,
		);
		assert.throws(() => fileUpload("f", { minValues: Number.NaN }), TypeError);
		assert.throws(() => fileUpload("f", { maxValues: Number.NaN }), TypeError);
		assert.throws(
			() =>
				checkboxGroup("c", [{ label: "A", value: "a" }], {
					minValues: Number.NaN,
				}),
			TypeError,
		);
		assert.throws(
			() =>
				checkboxGroup("c", [{ label: "A", value: "a" }], {
					maxValues: Number.NaN,
				}),
			TypeError,
		);
		assert.throws(
			() =>
				stringSelectMenu("s", [{ label: "A", value: "a" }], {
					minValues: Number.NaN,
				}),
			TypeError,
		);
		assert.throws(
			() =>
				stringSelectMenu("s", [{ label: "A", value: "a" }], {
					maxValues: Number.NaN,
				}),
			TypeError,
		);
		assert.throws(
			() => userSelectMenu("u", { maxValues: Number.NaN }),
			TypeError,
		);

		assert.throws(() => stringSelectMenu("", []), RangeError);
		assert.throws(
			() => stringSelectMenu("", [{ label: "A", value: "a" }]),
			TypeError,
		);
		assert.throws(
			() => stringSelectMenu("s", [{ label: "", value: "a" }]),
			TypeError,
		);
		assert.throws(() => userSelectMenu(""), TypeError);
		assert.throws(() => textInput(""), TypeError);
		assert.throws(() => checkbox(""), TypeError);
		assert.throws(() => menuActionItem("X", { customId: "" }), TypeError);
		assert.throws(
			() => menuActionItem("X", { style: 99, customId: "x" }),
			TypeError,
		);
		assert.throws(
			() => menuActionItem("X", { style: MenuActionItemStyle.Link }),
			TypeError,
		);
		assert.throws(
			() =>
				modal("", "Title", [{ type: ComponentType.TextDisplay, content: "x" }]),
			TypeError,
		);
		assert.throws(() => thumbnail(""), TypeError);
		assert.throws(() => mediaGallery([{ media: { url: "" } }]), TypeError);
		assert.throws(() => linkButton("not-a-url", "Docs"), TypeError);
		assert.throws(
			() => channelSelectMenu("c", { channelTypes: [999] }),
			RangeError,
		);
		assert.throws(
			() => attachmentOption("a", "d", false, ["bogus"]),
			TypeError,
		);
		assert.throws(() => overflowMenu([]), RangeError);
		assert.throws(() => collapsible([]), RangeError);

		assert.throws(
			() => subcommandGroup("g", "d", [stringOption("x", "y")]),
			Error,
		);
		assert.throws(() => subcommandGroup("g", "d", []), TypeError);
		assert.throws(
			() =>
				numberOption("n", "d", false, {
					minValue: 10,
					maxValue: 1,
				}),
			RangeError,
		);
		assert.throws(
			() =>
				stringOption("s", "d", false, {
					minLength: 10,
					maxLength: 2,
				}),
			RangeError,
		);
		assert.throws(
			() =>
				integerOption("i", "d", false, {
					choices: [{ name: "Bad", value: Number.NaN }],
				}),
			TypeError,
		);
	});

	it("rejects duplicate/invalid option lists, command caps, and grouped metadata conflicts", () => {
		assert.throws(
			() =>
				slashCommand("dup", "d", [
					stringOption("same", "a"),
					integerOption("same", "b"),
				]),
			Error,
		);
		assert.throws(
			() =>
				slashCommand(
					"many",
					"d",
					Array.from({ length: 26 }, (_, index) =>
						stringOption(`o${index}`, "d"),
					),
				),
			Error,
		);
		assert.throws(
			() =>
				slashCommand("mixed", "d", [
					stringOption("plain", "d"),
					subcommand("sub", "d"),
				]),
			Error,
		);

		assert.throws(
			() =>
				buildDeployPayload([
					{
						data: slashCommand("same", "a"),
						execute: async () => {},
					},
					{
						data: slashCommand("same", "b"),
						execute: async () => {},
					},
				]),
			/duplicate command definition/i,
		);

		assert.throws(
			() =>
				buildDeployPayload([
					{
						data: slashCommand(["group", "one"], "a", undefined, {
							contexts: [InteractionContextType.BotDM],
						}),
						execute: async () => {},
					},
					{
						data: slashCommand(["group", "two"], "b", undefined, {
							contexts: [InteractionContextType.Guild],
						}),
						execute: async () => {},
					},
				]),
			/conflicting contexts/i,
		);

		assert.throws(
			() =>
				buildDeployPayload([
					{
						data: slashCommand(["group", "one"], "a", undefined, {
							integrationTypes: [
								ApplicationCommandOptionType.Attachment as any,
							],
						}),
						execute: async () => {},
					},
				]),
			/RangeError|invalid integration type/i,
		);

		assert.throws(
			() =>
				buildDeployPayload([
					{
						data: slashCommand("root", "flat"),
						execute: async () => {},
					},
					{
						data: slashCommand(["root", "sub"], "sub"),
						execute: async () => {},
					},
				]),
			/flat command cannot coexist/i,
		);

		assert.throws(
			() =>
				buildDeployPayload(
					Array.from({ length: 101 }, (_, index) => ({
						data: slashCommand(`cmd${index}`, "d"),
						execute: async () => {},
					})),
				),
			/exceed Discord's limit of 100/i,
		);

		assert.throws(
			() =>
				validateModalData({
					custom_id: "",
					title: "T",
					components: [],
				} as any),
			TypeError,
		);
	});
});

describe("Interaction response state, authorization, and fallbacks (U1–U3/D14/D17/D23/D24)", () => {
	it("prevents double responses and applies permission-safe ephemeral defaults/fallbacks", async () => {
		const { client, calls } = makeFakeClient();
		const interaction = makeInteraction();
		await replyInteraction(interaction, client, { content: "hello" });
		assert.equal(calls.length, 1);
		const sent = calls[0].args[2].data;
		assert.equal(sent.content, "hello");
		assert.deepEqual(sent.allowed_mentions, { parse: [] });
		await assert.rejects(
			() => replyInteraction(interaction, client, { content: "again" }),
			/already acknowledged/i,
		);
		assert.equal(calls.length, 1);

		const guildNoPerms = makeInteraction({
			context: InteractionContextType.Guild,
			app_permissions: "0",
			authorizing_integration_owners: { "0": "guild-1", "1": "user-1" },
		});
		await replyInteraction(guildNoPerms, client, { content: "ephemeral" });
		const guildPayload = calls[calls.length - 1].args[2].data;
		assert.ok(hasFlag(guildPayload.flags, MessageFlags.Ephemeral));

		const deferredGuild = makeInteraction({
			context: InteractionContextType.Guild,
			app_permissions: "0",
			authorizing_integration_owners: { "0": "guild-1", "1": "user-1" },
		});
		await deferReply(deferredGuild, client);
		const deferPayload = calls[calls.length - 1].args[2];
		assert.equal(
			deferPayload.type,
			InteractionResponseType.DeferredChannelMessageWithSource,
		);
		assert.ok(hasFlag(deferPayload.data?.flags, MessageFlags.Ephemeral));

		const retryInteraction = makeInteraction({
			context: InteractionContextType.BotDM,
			app_permissions: String(1 << 11),
		});
		let attempts = 0;
		const retryClient = {
			applicationId: "app-1",
			rest: {
				createInteractionResponse: async (...args: any[]) => {
					attempts += 1;
					retryClient.calls.push(args);
					if (attempts === 1) {
						throw new HTTPError(
							403,
							"POST",
							"/callback",
							"Missing Permissions",
						);
					}
				},
			},
			calls: [] as any[],
		};
		await replyInteraction(
			retryInteraction,
			retryClient as unknown as BotClient,
			{ content: "retry" },
		);
		assert.equal(attempts, 2);
		const retryPayload = retryClient.calls[1][2].data;
		assert.ok(hasFlag(retryPayload.flags, MessageFlags.Ephemeral));
	});

	it("parses installation authorization metadata and enforces command context policy", () => {
		const userOnly = makeInteraction({
			context: InteractionContextType.PrivateChannel,
			app_permissions: String(1 << 11),
			authorizing_integration_owners: { "1": "authorizing-user" },
		});
		const auth = getInteractionAuthorization(userOnly);
		assert.equal(auth.authorizingUserId, "authorizing-user");
		assert.equal(auth.guildOwnerId, null);
		assert.equal(auth.isUserInstallOnly, true);
		assert.equal(auth.canSendNonEphemeral, true);

		const guildNoSend = makeInteraction({
			context: InteractionContextType.Guild,
			app_permissions: "0",
			authorizing_integration_owners: { "0": "guild-owner", "1": "u" },
		});
		const guildAuth = getInteractionAuthorization(guildNoSend);
		assert.equal(guildAuth.guildOwnerId, "guild-owner");
		assert.equal(guildAuth.isUserInstallOnly, false);
		assert.equal(guildAuth.canSendNonEphemeral, false);

		const sentinelOwner = makeInteraction({
			context: InteractionContextType.Guild,
			authorizing_integration_owners: { "0": "0" },
		});
		assert.equal(getInteractionAuthorization(sentinelOwner).guildOwnerId, null);

		const dmOnlyCommand = {
			data: slashCommand("dm", "d", undefined, {
				contexts: [InteractionContextType.BotDM],
			}),
			execute: async () => {},
		};
		assert.equal(
			checkCommandInteractionPolicy(
				makeInteraction({ context: InteractionContextType.Guild }),
				dmOnlyCommand,
			).allowed,
			false,
		);
		assert.equal(
			checkCommandInteractionPolicy(
				makeInteraction({ context: InteractionContextType.BotDM }),
				dmOnlyCommand,
			).allowed,
			true,
		);

		const userOnlyCommand = {
			data: slashCommand("user", "d"),
			execute: async () => {},
		};
		assert.equal(
			checkCommandInteractionPolicy(
				makeInteraction({ authorizing_integration_owners: { "1": "u" } }),
				userOnlyCommand,
			).allowed,
			true,
		);
		assert.equal(
			checkCommandInteractionPolicy(
				makeInteraction({ authorizing_integration_owners: { "0": "g" } }),
				userOnlyCommand,
			).allowed,
			false,
		);

		const dualCommand = {
			data: slashCommand("dual", "d", undefined, {
				integrationTypes: [
					ApplicationCommandOptionType.Attachment === 11
						? (1 as any)
						: (1 as any),
					0 as any,
				],
			}),
			execute: async () => {},
		};
		assert.equal(
			checkCommandInteractionPolicy(
				makeInteraction({ authorizing_integration_owners: { "0": "g" } }),
				dualCommand,
			).allowed,
			true,
		);
	});

	it("caps user-install-only followups at 5, refunds failed sends, and uses ephemeral fallbacks", async () => {
		const { client, calls } = makeFakeClient();
		const interaction = makeInteraction({
			authorizing_integration_owners: { "1": "user-1" },
		});
		for (let index = 0; index < 5; index++) {
			await followUp(interaction, client, { content: `followup ${index}` });
		}
		assert.deepEqual(calls[0].args[2].allowed_mentions, { parse: [] });
		await assert.rejects(
			() => followUp(interaction, client, { content: "sixth" }),
			RangeError,
		);
		assert.equal(calls.length, 5);

		const retryInteraction = makeInteraction({
			authorizing_integration_owners: { "1": "user-2" },
		});
		let failOnce = true;
		const retryClient = makeFakeClient({
			rest: {
				createFollowupMessage: async () => {
					if (failOnce) {
						failOnce = false;
						throw new Error("network error");
					}
					return fakeMessage;
				},
			},
		});
		await assert.rejects(
			() => followUp(retryInteraction, retryClient.client, { content: "fail" }),
			/network error/,
		);
		for (let index = 0; index < 5; index++) {
			await followUp(retryInteraction, retryClient.client, {
				content: `retry ${index}`,
			});
		}
		await assert.rejects(
			() =>
				followUp(retryInteraction, retryClient.client, { content: "sixth" }),
			RangeError,
		);

		const editable = makeInteraction({
			authorizing_integration_owners: { "0": "guild-1", "1": "user-3" },
		});
		for (let index = 0; index < 6; index++) {
			await followUp(editable, client, { content: `dual ${index}` });
		}
		assert.equal(calls.length, 11);
	});

	it("validates modal payloads before sending and records acknowledgement", async () => {
		const { client, calls } = makeFakeClient();
		const interaction = makeInteraction();
		await assert.rejects(
			() =>
				showModal(interaction, client, {
					custom_id: "",
					title: "Bad",
					components: [],
				} as any),
			TypeError,
		);
		assert.equal(calls.length, 0);
		const validModal = modal("modal-id", "Title", [
			{
				type: ComponentType.Label,
				label: "Name",
				component: textInput("name"),
			},
		]);
		await showModal(interaction, client, validModal);
		assert.equal(calls.length, 1);
		assert.equal(calls[0].args[2].type, InteractionResponseType.Modal);
		assert.equal(
			getInteractionResponseState(interaction).initialResponded,
			true,
		);
		const updateInteraction = makeInteraction();
		await replyInteraction(updateInteraction, client, { content: "done" });
		await assert.rejects(
			() => deferUpdate(updateInteraction, client),
			/already acknowledged/i,
		);
	});

	it("never throws for oversized custom IDs and counts cache misses", () => {
		resetCustomIdCacheMisses();
		const action = "a".repeat(150);
		const userId = "u".repeat(120);
		const id = buildCustomId(action, userId, "payload");
		assert.ok(id.length <= 100);
		const parsed = parseCustomId(id);
		assert.deepEqual(parsed, { action, userId, data: "payload" });

		assert.equal(parseCustomId("act:user:~ref:missing-key"), null);
		assert.equal(getCustomIdCacheMissCount(), 1);
		resetCustomIdCacheMisses();
	});

	it("validates autocomplete choices and disables all menu action styles", async () => {
		const { client, calls } = makeFakeClient();
		const stringInteraction = makeInteraction({
			type: InteractionType.ApplicationCommandAutocomplete,
			data: {
				name: "test",
				type: ApplicationCommandType.ChatInput,
				options: [
					{
						name: "query",
						type: ApplicationCommandOptionType.String,
						value: "a",
						focused: true,
					},
				],
			},
		});
		await respondAutocomplete(stringInteraction, client, [
			{ name: " Good ", value: "ok" },
			{ name: "", value: "empty-name" },
			{ name: "Long", value: "y".repeat(101) },
			{ name: "Dup", value: "ok" },
			{ name: "WrongType", value: 42 as any },
			...Array.from({ length: 30 }, (_, index) => ({
				name: `N${index}`,
				value: `v${index}`,
			})),
		]);
		const autocompletePayload = calls[0].args[2];
		assert.equal(
			autocompletePayload.type,
			InteractionResponseType.ApplicationCommandAutocompleteResult,
		);
		const choices = autocompletePayload.data.choices;
		assert.equal(choices.length, 25);
		assert.deepEqual(choices[0], { name: "Good", value: "ok" });
		assert.ok(
			choices.every(
				(choice: any) =>
					typeof choice.name === "string" &&
					choice.name.length >= 1 &&
					choice.name.length <= 100 &&
					typeof choice.value === "string" &&
					choice.value.length >= 1 &&
					choice.value.length <= 100,
			),
		);
		assert.ok(!choices.some((choice: any) => choice.name === "Dup"));
		assert.ok(!choices.some((choice: any) => choice.value === "empty-name"));

		const numericInteraction = makeInteraction({
			type: InteractionType.ApplicationCommandAutocomplete,
			data: {
				name: "test",
				type: ApplicationCommandType.ChatInput,
				options: [
					{
						name: "count",
						type: ApplicationCommandOptionType.Number,
						value: "1",
						focused: true,
					},
				],
			},
		});
		await respondAutocomplete(numericInteraction, client, [
			{ name: "NaN", value: Number.NaN },
			{ name: "Inf", value: Number.POSITIVE_INFINITY },
			{ name: "String", value: "wrong" },
			{ name: "Ok", value: 1.5 },
			{ name: "Dup", value: 1.5 },
			{ name: "Two", value: 2 },
		]);
		const numericChoices = calls[1].args[2].data.choices;
		assert.deepEqual(numericChoices, [
			{ name: "Ok", value: 1.5 },
			{ name: "Two", value: 2 },
		]);

		const components = disableMessageComponents([
			menuActionItem("Default", {
				style: MenuActionItemStyle.Default,
				customId: "default-item",
			}),
			menuActionItem("Danger", {
				style: MenuActionItemStyle.Danger,
				customId: "danger-item",
			}),
			menuActionItem("Link", {
				style: MenuActionItemStyle.Link,
				url: "https://example.com",
			}),
			overflowMenu([
				{
					label: "Group",
					components: [
						menuActionItem("Nested", {
							style: MenuActionItemStyle.Danger,
							customId: "nested-item",
						}),
						menuActionItem("Nested link", {
							style: MenuActionItemStyle.Link,
							url: "https://example.com/nested",
						}),
					],
				},
			]),
		]);
		assert.equal((components[0] as any).disabled, true);
		assert.equal((components[1] as any).disabled, true);
		assert.equal((components[2] as any).disabled, true);
		const nested = (components[3] as any).groups[0].components;
		assert.ok(nested.every((component: any) => component.disabled === true));
	});

	it("sends ephemeral fallback responses for unmatched components, unknown commands, and autocomplete errors", async () => {
		const component = makeInteraction({
			type: InteractionType.MessageComponent,
			data: { custom_id: undefined },
		});
		const missingId = makeFakeClient({
			getInteractionHandler: () => undefined,
			resolveCommand: () => null,
		});
		await interactionCreateEvent.execute(component, missingId.client);
		assert.equal(missingId.calls.length, 1);
		const componentPayload = missingId.calls[0].args[2];
		assert.equal(
			componentPayload.type,
			InteractionResponseType.ChannelMessageWithSource,
		);
		assert.ok(hasFlag(componentPayload.data.flags, MessageFlags.Ephemeral));
		assert.ok(
			hasFlag(componentPayload.data.flags, MessageFlags.IsComponentsV2),
		);

		const unmatched = makeInteraction({
			type: InteractionType.MessageComponent,
			data: { custom_id: "missing_handler:1" },
		});
		const unmatchedClient = makeFakeClient({
			getInteractionHandler: () => undefined,
			resolveCommand: () => null,
		});
		await interactionCreateEvent.execute(unmatched, unmatchedClient.client);
		assert.equal(unmatchedClient.calls.length, 1);

		const unknownCommand = makeInteraction({
			type: InteractionType.ApplicationCommand,
			data: {
				name: "removed",
				type: ApplicationCommandType.ChatInput,
				options: [],
			},
		});
		const unknownClient = makeFakeClient({
			getInteractionHandler: () => undefined,
			resolveCommand: () => null,
		});
		await interactionCreateEvent.execute(unknownCommand, unknownClient.client);
		assert.equal(unknownClient.calls.length, 1);

		const autocomplete = makeInteraction({
			type: InteractionType.ApplicationCommandAutocomplete,
			data: {
				name: "test",
				type: ApplicationCommandType.ChatInput,
				options: [
					{
						name: "query",
						type: ApplicationCommandOptionType.String,
						value: "a",
						focused: true,
					},
				],
			},
		});
		const missingAutocomplete = makeFakeClient({
			resolveCommand: () => ({
				key: "test",
				command: {
					data: slashCommand("test", "d"),
					execute: async () => {},
				},
			}),
		});
		await interactionCreateEvent.execute(
			autocomplete,
			missingAutocomplete.client,
		);
		assert.equal(missingAutocomplete.calls.length, 1);
		const emptyAutocomplete = missingAutocomplete.calls[0].args[2];
		assert.equal(
			emptyAutocomplete.type,
			InteractionResponseType.ApplicationCommandAutocompleteResult,
		);
		assert.deepEqual(emptyAutocomplete.data.choices, []);

		const throwingAutocomplete = makeInteraction({
			type: InteractionType.ApplicationCommandAutocomplete,
			data: autocomplete.data,
		});
		const throwingClient = makeFakeClient({
			resolveCommand: () => ({
				key: "test",
				command: {
					data: slashCommand("test", "d"),
					autocomplete: async () => {
						throw new Error("boom");
					},
					execute: async () => {},
				},
			}),
		});
		await interactionCreateEvent.execute(
			throwingAutocomplete,
			throwingClient.client,
		);
		assert.equal(throwingClient.calls.length, 1);
		assert.equal(
			throwingClient.calls[0].args[2].type,
			InteractionResponseType.ApplicationCommandAutocompleteResult,
		);
	});
});

describe("Cooldown refund, per-client deployment, and registration guards (D11/D14/D16)", () => {
	it("refunds cooldown on failed commands and still enforces successful cooldowns", async () => {
		const previousOwners = process.env.OWNER_IDS;
		process.env.OWNER_IDS = "";
		try {
			const failingUser = {
				...makeInteraction().user,
				id: "cooldown-failing-user",
			};
			let failures = 0;
			const failingCommand = {
				data: slashCommand("cd_fail", "d"),
				cooldown: 5_000,
				execute: async () => {
					failures += 1;
					throw new Error("command exploded");
				},
			};
			const run = async (interaction: any) => {
				const fake = makeFakeClient({
					resolveCommand: () => ({
						command: failingCommand,
						key: "cd_fail",
					}),
				});
				await interactionCreateEvent.execute(interaction, fake.client);
				return fake.calls;
			};

			const first = await run(
				makeInteraction({
					type: InteractionType.ApplicationCommand,
					user: failingUser,
				}),
			);
			let second = await run(
				makeInteraction({
					type: InteractionType.ApplicationCommand,
					user: failingUser,
				}),
			);
			assert.equal(failures, 2);
			await run(
				makeInteraction({
					type: InteractionType.ApplicationCommand,
					user: failingUser,
				}),
			);
			assert.equal(failures, 3);
			assert.ok(
				first.some((call) => call.kind === "editOriginalInteractionResponse"),
			);
			assert.ok(
				second.some((call) => call.kind === "editOriginalInteractionResponse"),
			);

			const successUser = {
				...makeInteraction().user,
				id: "cooldown-success-user",
			};
			let successes = 0;
			const successCommand = {
				data: slashCommand("cd_ok", "d"),
				cooldown: 5_000,
				execute: async () => {
					successes += 1;
				},
			};
			const runSuccess = async (interaction: any) => {
				const fake = makeFakeClient({
					resolveCommand: () => ({
						command: successCommand,
						key: "cd_ok",
					}),
				});
				await interactionCreateEvent.execute(interaction, fake.client);
				return fake.calls;
			};
			const firstSuccess = await runSuccess(
				makeInteraction({
					type: InteractionType.ApplicationCommand,
					user: successUser,
				}),
			);
			assert.equal(successes, 1);
			assert.ok(
				firstSuccess.some(
					(call) =>
						call.kind === "createInteractionResponse" &&
						call.args[2].type ===
							InteractionResponseType.DeferredChannelMessageWithSource,
				),
			);
			const secondSuccess = await runSuccess(
				makeInteraction({
					type: InteractionType.ApplicationCommand,
					user: successUser,
				}),
			);
			assert.equal(successes, 1);
			assert.equal(secondSuccess.length, 1);
			assert.equal(
				secondSuccess[0].args[2].type,
				InteractionResponseType.ChannelMessageWithSource,
			);
			assert.ok(
				hasFlag(secondSuccess[0].args[2].data.flags, MessageFlags.Ephemeral),
			);
		} finally {
			if (previousOwners === undefined) delete process.env.OWNER_IDS;
			else process.env.OWNER_IDS = previousOwners;
		}
	});

	it("defaults commands to USER_INSTALL and supports explicit GUILD_INSTALL opt-in", async () => {
		const previous = process.env.ENABLE_GUILD_INSTALL;
		delete process.env.ENABLE_GUILD_INSTALL;
		try {
			const commands = await loadCommands();
			assert.ok(commands.length > 0);
			for (const command of commands) {
				assert.deepEqual(command.data.integration_types, [
					ApplicationIntegrationType.UserInstall,
				]);
				assert.deepEqual(command.data.contexts, [
					InteractionContextType.Guild,
					InteractionContextType.BotDM,
					InteractionContextType.PrivateChannel,
				]);
			}

			process.env.ENABLE_GUILD_INSTALL = "true";
			const enabled = await loadCommands();
			for (const command of enabled) {
				assert.ok(
					command.data.integration_types.includes(
						ApplicationIntegrationType.GuildInstall,
					),
				);
			}
		} finally {
			if (previous === undefined) delete process.env.ENABLE_GUILD_INSTALL;
			else process.env.ENABLE_GUILD_INSTALL = previous;
		}
	});

	it("verifies and uses proactive DMs in user-install-only mode", async () => {
		const userId = "user-install-reminder-test";
		clearReminders(userId);
		setUserDmEnabled(userId, false);
		try {
			const { client, calls } = makeFakeClient();
			const verifyInteraction = makeInteraction({
				type: InteractionType.MessageComponent,
				user: {
					id: userId,
					username: "User",
					discriminator: "0",
					avatar: null,
				},
				authorizing_integration_owners: { "1": userId },
				data: {
					custom_id: buildCustomId("setup_dm_verify", userId),
					component_type: ComponentType.Button,
				},
			});
			const verify = setupButtons.setup_dm_verify;
			if (typeof verify === "function") {
				await verify(verifyInteraction, client);
			} else {
				await verify.execute(verifyInteraction, client);
			}
			assert.ok(calls.some((call) => call.kind === "sendDM"));
			assert.ok(
				calls.some((call) => call.kind === "editOriginalInteractionResponse"),
			);
			assert.equal(isUserDmEnabled(userId), true);

			const reminderInteraction = makeInteraction({
				user: {
					id: userId,
					username: "User",
					discriminator: "0",
					avatar: null,
				},
				authorizing_integration_owners: { "1": userId },
				data: {
					name: "reminder",
					type: ApplicationCommandType.ChatInput,
					options: [
						{
							name: "set",
							type: ApplicationCommandOptionType.SubCommand,
							options: [
								{
									name: "in",
									type: ApplicationCommandOptionType.String,
									value: "5m",
								},
								{
									name: "message",
									type: ApplicationCommandOptionType.String,
									value: "drink water",
								},
							],
						},
					],
				},
			});
			await reminderCommand.execute(reminderInteraction, client);
			assert.equal(listReminders(userId).length, 1);
		} finally {
			clearReminders(userId);
			setUserDmEnabled(userId, false);
		}
	});

	it("tracks READY deployment state per client instance", async () => {
		const deployCalls: string[] = [];
		const makeReadyClient = () => {
			const { client } = makeFakeClient({
				commandsDeployed: false,
				user: null,
				readyTimestamp: null,
				commandIds: new Map<string, string>(),
				getDeployPayload: () => [],
				setPresence: () => {},
				rest: {
					setApplicationCommands: async (applicationId: string) => {
						deployCalls.push(applicationId);
						return [{ name: "test", id: "cmd-1" }];
					},
					// Keep the reminder scheduler tick away from real data.
					sendDM: async () => {
						throw new Error("reminders disabled in test");
					},
				},
			});
			return client;
		};
		const readyData = {
			v: 10,
			user: { id: "bot-1", username: "Ui", discriminator: "0", avatar: null },
			session_id: "sess",
			application: { id: "app-1", flags: 0 },
		};
		try {
			const first = makeReadyClient();
			const second = makeReadyClient();
			await readyEvent.execute(readyData as any, first);
			await readyEvent.execute(readyData as any, second);
			assert.equal(deployCalls.length, 2);
			assert.equal(first.commandsDeployed, true);
			assert.equal(second.commandsDeployed, true);
			assert.equal(first.commandIds.get("test"), "cmd-1");
			assert.equal(second.commandIds.get("test"), "cmd-1");
			await readyEvent.execute(readyData as any, first);
			assert.equal(deployCalls.length, 2);
		} finally {
			stopReminderScheduler();
		}
	});

	it("rejects duplicate command/handler registrations and duplicate loader entries", async () => {
		const client = new BotClient({ token: "tok", applicationId: "app" });
		try {
			const command = {
				data: slashCommand("unique_test", "d"),
				execute: async () => {},
			};
			client.registerCommand(command);
			assert.throws(
				() => client.registerCommand(command),
				/Duplicate command registration/i,
			);
			const handler = async () => {};
			client.registerInteractionHandler("unique-handler", handler);
			assert.throws(
				() => client.registerInteractionHandler("unique-handler", handler),
				/Duplicate interaction handler registration/i,
			);
		} finally {
			client.close();
		}

		const dir = mkdtempSync(join(tmpdir(), "ui-loader-"));
		try {
			writeFileSync(
				join(dir, "a.mjs"),
				"export default { dup() { return 1; } };\n",
			);
			writeFileSync(
				join(dir, "b.mjs"),
				"export default { dup() { return 2; } };\n",
			);
			const caller = pathToFileURL(join(dir, "index.mjs")).href;
			await assert.rejects(
				() => loadHandlerEntries(caller),
				/Duplicate interaction handler "dup"/i,
			);
		} finally {
			rmSync(dir, { recursive: true, force: true });
		}
	});
});

describe("REST option validation, retries, exemption, and fetchJson limits (D1/D12.5/D15/D20/D26)", () => {
	it("treats only interaction callbacks as globally exempt and validates numeric options", async () => {
		const str = new DiscordREST({ token: "tok" });
		str.destroy();
		const invalidCases: Array<[string, Record<string, unknown>]> = [
			["maxRetries", { maxRetries: Number.NaN }],
			["maxRetries", { maxRetries: Number.POSITIVE_INFINITY }],
			["maxRetries", { maxRetries: -1 }],
			["maxRetries", { maxRetries: 1.5 }],
			["timeoutMs", { timeoutMs: 0 }],
			["timeoutMs", { timeoutMs: Number.NaN }],
			["timeoutMs", { timeoutMs: Number.POSITIVE_INFINITY }],
			["globalRequestsPerSecond", { globalRequestsPerSecond: Number.NaN }],
			["globalRequestsPerSecond", { globalRequestsPerSecond: 0 }],
			["offsetMs", { offsetMs: Number.NaN }],
			["offsetMs", { offsetMs: -1 }],
			["offsetMs", { offsetMs: 1.5 }],
			["maxQueueDepth", { maxQueueDepth: Number.NaN }],
			["maxQueueDepth", { maxQueueDepth: Number.POSITIVE_INFINITY }],
			["maxQueueDepth", { maxQueueDepth: 0 }],
		];
		for (const [, options] of invalidCases) {
			assert.throws(
				() => new DiscordREST({ token: "tok", ...options } as any),
				RangeError,
			);
		}

		const origFetch = globalThis.fetch;
		let fetchCalls = 0;
		globalThis.fetch = (async (input: RequestInfo | URL) => {
			fetchCalls += 1;
			if (String(input).includes("/callback")) {
				return new Response(null, { status: 204 });
			}
			return new Response(JSON.stringify({ ok: true }), {
				status: 200,
				headers: { "Content-Type": "application/json" },
			});
		}) as typeof fetch;
		const rest = new DiscordREST({
			token: "tok",
			globalRequestsPerSecond: 1,
			offsetMs: 0,
		});
		try {
			await rest.post(
				"/webhooks/123456789012345678/webhook-token/messages",
				{},
			);
			assert.equal((rest as any).globalRemaining, 0);
			await rest.createInteractionResponse("123", "token", {
				type: InteractionResponseType.Pong,
			});
			assert.equal((rest as any).globalRemaining, 0);
			assert.equal(fetchCalls, 2);

			await assert.rejects(
				() =>
					rest.get("/users/1", {
						timeoutMs: Number.NaN,
					}),
				RangeError,
			);
			await assert.rejects(
				() =>
					rest.get("/users/1", {
						deadlineMs: -1,
					}),
				RangeError,
			);
		} finally {
			rest.destroy();
			globalThis.fetch = origFetch;
		}
	});

	it("honors maxRetries for 429 responses and records non-JSON bucket backoff", async () => {
		const origFetch = globalThis.fetch;
		let calls = 0;
		globalThis.fetch = (async () => {
			calls += 1;
			return new Response("not json", {
				status: 429,
				headers: {
					"Retry-After": "0",
					"X-RateLimit-Bucket": "bucket-a",
					"X-RateLimit-Limit": "10",
					"X-RateLimit-Remaining": "9",
					"X-RateLimit-Reset-After": "0",
				},
			});
		}) as typeof fetch;
		const rest = new DiscordREST({
			token: "tok",
			maxRetries: 0,
			offsetMs: 0,
		});
		try {
			await assert.rejects(() => rest.get("/channels/123/messages"), HTTPError);
			assert.equal(calls, 1);
			const handlers = [...(rest as any).handlers.values()];
			const handler = handlers.find((entry: any) =>
				String(entry.key).startsWith("bucket-a:"),
			);
			assert.ok(handler);
			assert.equal(handler.remaining, 0);
			assert.ok(handler.resetAt > 0);
		} finally {
			rest.destroy();
			globalThis.fetch = origFetch;
		}

		const origFetch2 = globalThis.fetch;
		let calls2 = 0;
		globalThis.fetch = (async () => {
			calls2 += 1;
			return new Response(JSON.stringify({ retry_after: 0 }), {
				status: 429,
				headers: {
					"Content-Type": "application/json",
					"Retry-After": "0",
					"X-RateLimit-Bucket": "bucket-b",
				},
			});
		}) as typeof fetch;
		const rest2 = new DiscordREST({
			token: "tok",
			maxRetries: 1,
			offsetMs: 0,
		});
		try {
			await assert.rejects(
				() => rest2.get("/channels/456/messages"),
				HTTPError,
			);
			assert.equal(calls2, 2);
		} finally {
			rest2.destroy();
			globalThis.fetch = origFetch2;
		}
	});

	it("validates fetchJson maxBytes and enforces it", async () => {
		for (const invalid of [Number.NaN, Number.POSITIVE_INFINITY, -1, 0, 1.5]) {
			await assert.rejects(
				() => fetchJson("https://example.com", {}, 1000, invalid),
				RangeError,
			);
		}
		const origFetch = globalThis.fetch;
		try {
			globalThis.fetch = (async () =>
				new Response("1234567890", { status: 200 })) as typeof fetch;
			await assert.rejects(
				() => fetchJson("https://example.com", {}, 1000, 5),
				/exceeds 5 bytes/i,
			);
			globalThis.fetch = (async () =>
				new Response(JSON.stringify({ ok: true }), {
					status: 200,
					headers: { "Content-Type": "application/json" },
				})) as typeof fetch;
			const parsed = await fetchJson<{ ok: boolean }>(
				"https://example.com",
				{},
				1000,
				100,
			);
			assert.deepEqual(parsed, { ok: true });
		} finally {
			globalThis.fetch = origFetch;
		}
	});
});
