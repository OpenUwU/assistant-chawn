import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
	ApplicationCommandType,
	ButtonStyle,
	ComponentType,
	DiscordAPIError,
	DiscordClient,
	DiscordREST,
	GatewayOpcode,
	HTTPError,
	TypedEventEmitter,
	WebSocketShard,
	actionRow,
	buildDeployPayload,
	button,
	checkboxGroup,
	collapsible,
	container,
	file,
	integerOption,
	labelComponent,
	linkButton,
	mediaGallery,
	modal,
	overflowMenu,
	menuActionItem,
	parseRoute,
	radioGroup,
	redactPath,
	section,
	separator,
	slashCommand,
	stringOption,
	stringSelectMenu,
	textDisplay,
	textInput,
	thumbnail,
} from "../src/discord/index.js";
import { MemoryCache } from "../src/lib/cache.js";
import { buildCustomId, parseCustomId } from "../src/lib/interactions.js";

describe("TypedEventEmitter", () => {
	it("iterates snapshot safely and isolates listener exceptions", () => {
		const ee = new TypedEventEmitter<{ ping: number; error: unknown }>();
		const calls: number[] = [];
		const errors: unknown[] = [];
		ee.on("error", (err) => errors.push(err));
		ee.on("ping", (n) => {
			calls.push(n);
			throw new Error("boom");
		});
		ee.on("ping", (n) => calls.push(n + 1));

		(ee as unknown as { emit: (e: string, p: unknown) => void }).emit(
			"ping",
			1,
		);
		assert.deepEqual(calls, [1, 2]);
		assert.equal(errors.length, 1);
	});
});

describe("REST routes, token redaction & rate limits", () => {
	it("redacts webhook and interaction tokens in routes and errors", () => {
		const webhookPath =
			"/webhooks/123456789012345678/super_secret_token_value_12345/messages/@original";
		const parsed = parseRoute("PATCH", webhookPath);
		assert.equal(
			parsed.routeKey,
			"PATCH:/webhooks/123456789012345678/:token/messages/@original",
		);
		assert.equal(parsed.isInteractionEndpoint, false);
		assert.ok(!parsed.majorParameter.includes("super_secret"));
		assert.equal(
			redactPath(webhookPath),
			"/webhooks/123456789012345678/[REDACTED]/messages/@original",
		);

		const err = new HTTPError(400, "PATCH", webhookPath);
		assert.ok(!err.message.includes("super_secret"));
		assert.ok(err.path.includes("[REDACTED]"));

		const apiErr = new DiscordAPIError(
			400,
			"POST",
			webhookPath,
			50035,
			"Invalid Form Body",
		);
		assert.equal(apiErr.code, 50035);
		assert.ok(!apiErr.message.includes("super_secret"));
	});

	it("does not retry non-idempotent POST on 5xx, but retries GET on 5xx", async () => {
		const origFetch = globalThis.fetch;
		let postCalls = 0;
		let getCalls = 0;

		globalThis.fetch = (async (
			input: RequestInfo | URL,
			init?: RequestInit,
		) => {
			const url = String(input);
			if (url.endsWith("/post-test") && init?.method === "POST") {
				postCalls++;
				return new Response("err", { status: 502 });
			}
			if (url.endsWith("/get-test") && init?.method === "GET") {
				getCalls++;
				if (getCalls === 1) return new Response("err", { status: 502 });
				return new Response(JSON.stringify({ ok: true }), {
					status: 200,
					headers: { "Content-Type": "application/json" },
				});
			}
			return new Response("not found", { status: 404 });
		}) as typeof fetch;

		const rest = new DiscordREST({ token: "tok", maxRetries: 2 });
		try {
			await assert.rejects(() => rest.post("/post-test", { a: 1 }), HTTPError);
			assert.equal(postCalls, 1);

			const res = await rest.get<{ ok: boolean }>("/get-test");
			assert.equal(res.ok, true);
			assert.equal(getCalls, 2);
		} finally {
			rest.destroy();
			globalThis.fetch = origFetch;
		}
	});
});

describe("Gateway WebSocketShard state machine", () => {
	it("handles malformed non-object JSON safely and updates READY state", () => {
		const client = new DiscordClient({ token: "tok", applicationId: "app1" });
		const shard = client.gateway as unknown as {
			handleMessage: (raw: string) => void;
			handleClose: (code: number, reason: string) => void;
			sessionId: string | null;
			sequence: number | null;
		};

		// Must not throw on JSON null
		shard.handleMessage("null");
		shard.handleMessage("[]");

		shard.handleMessage(
			JSON.stringify({
				op: GatewayOpcode.Dispatch,
				s: 42,
				t: "READY",
				d: {
					v: 10,
					user: { id: "u1", username: "Ui", discriminator: "0", avatar: null },
					session_id: "sess_1",
					resume_gateway_url: "wss://gateway-us-east1.discord.gg",
					application: { id: "app2", flags: 0 },
				},
			}),
		);

		assert.equal(client.user?.username, "Ui");
		assert.equal(client.applicationId, "app2");
		assert.equal(shard.sessionId, "sess_1");
		assert.equal(shard.sequence, 42);

		// Close code 1000 invalidates session
		client.close();
		assert.equal(shard.sessionId, null);
		assert.equal(shard.sequence, null);
	});

	it("checks payload size before consuming outbound rate limit", () => {
		const shard = new WebSocketShard("tok", 0, {
			getGateway: async () => ({ url: "wss://gateway.discord.gg" }),
		}) as unknown as {
			ws: { readyState: number; send: (d: string) => void };
			send: (p: { op: number; d?: unknown }) => boolean;
			outboundTimestamps: number[];
		};
		shard.ws = { readyState: 1, send: () => {} };
		const oversized = shard.send({ op: 8, d: { data: "x".repeat(5000) } });
		assert.equal(oversized, false);
		assert.equal(shard.outboundTimestamps.length, 0);
	});
});

describe("Builders & CommandTree validation", () => {
	it("preserves button/linkButton argument order and enforces non-empty custom_id", () => {
		const b = button("act:1:2", "Overview", { style: ButtonStyle.Primary });
		assert.equal(b.custom_id, "act:1:2");
		assert.equal(b.label, "Overview");

		const lb = linkButton("https://example.com", "Docs");
		assert.equal(lb.url, "https://example.com");
		assert.equal(lb.label, "Docs");

		assert.throws(() => button("", "Empty"), TypeError);
	});

	it("enforces V2, Select, Modal, and Command constraints", () => {
		assert.throws(() => container([]), TypeError);
		assert.throws(() => mediaGallery([]), RangeError);
		assert.throws(() => file("https://example.com/a.png"), TypeError);
		assert.equal(file("attachment://a.png").type, ComponentType.File);

		const s = section(
			[textDisplay("hello")],
			thumbnail("https://example.com/a.png"),
		);
		assert.equal(s.type, ComponentType.Section);
		assert.throws(
			() => section([textDisplay("hello")], file("attachment://a.png")),
			TypeError,
		);

		const om = overflowMenu([
			{
				label: "G1",
				components: Array.from({ length: 4 }, (_, i) =>
					menuActionItem(`A${i}`, { customId: `a${i}` }),
				),
			},
			{
				label: "G2",
				components: Array.from({ length: 4 }, (_, i) =>
					menuActionItem(`B${i}`, { customId: `b${i}` }),
				),
			},
		]);
		assert.equal(
			om.groups!.reduce((n, g) => n + g.components.length, 0),
			8,
		);
		assert.throws(
			() =>
				overflowMenu([
					{
						label: "G1",
						components: Array.from({ length: 5 }, (_, i) =>
							menuActionItem(`A${i}`, { customId: `a${i}` }),
						),
					},
					{
						label: "G2",
						components: Array.from({ length: 5 }, (_, i) =>
							menuActionItem(`B${i}`, { customId: `b${i}` }),
						),
					},
				]),
			RangeError,
		);

		assert.throws(
			() =>
				collapsible([
					{
						label: "Bad",
						components: [
							collapsible([{ label: "Inner", components: [textDisplay("x")] }]),
						],
					},
				]),
			TypeError,
		);
		const col = collapsible([
			{ label: "Good", components: [textDisplay("ok")] },
			{ label: "Also good", components: [separator()] },
		]);
		assert.equal(col.items!.length, 2);

		assert.throws(
			() =>
				stringSelectMenu("s", [
					{ label: "A", value: "a" },
					{ label: "B", value: "a" },
				]),
			RangeError,
		);
		const sel = stringSelectMenu(
			"s",
			[
				{ label: "A", value: "a" },
				{ label: "B", value: "b" },
			],
			{
				required: false,
				minValues: 0,
			},
		);
		assert.equal(sel.min_values, 0);
		assert.notEqual(sel.options![0].value, sel.options![1].value);

		assert.throws(() => actionRow([]), RangeError);
		assert.throws(
			() => radioGroup("r", [{ label: "OnlyOne", value: "1" }]),
			RangeError,
		);
		assert.throws(() => checkboxGroup("c", []), RangeError);
		assert.throws(() => modal("m", "Title", []), RangeError);
		assert.throws(() => labelComponent("L", button("x", "y")), TypeError);
		const m = modal("m", "Title", [labelComponent("Name", textInput("name"))]);
		assert.equal(m.components.length, 1);

		assert.throws(
			() =>
				integerOption("n", "num", false, {
					minValue: Number.NaN,
					maxValue: 10,
				}),
			TypeError,
		);
		const intOpt = integerOption("n", "num", false, {
			minValue: 1,
			maxValue: 10,
		});
		assert.equal(intOpt.min_value, 1);
		assert.equal(intOpt.max_value, 10);

		assert.throws(
			() =>
				stringOption("c", "choice", false, {
					choices: [
						{ name: "A", value: "a" },
						{ name: "Dup", value: "a" },
					],
				}),
			RangeError,
		);
		const choicesOpt = stringOption("c", "choice", false, {
			choices: [
				{ name: "A", value: "a" },
				{ name: "B", value: "b" },
			],
		});
		assert.equal(choicesOpt.choices!.length, 2);

		const payload = buildDeployPayload([
			{ data: slashCommand("ping", "Ping"), execute: async () => {} },
			{
				data: slashCommand("ping", "User Ping", undefined, {
					type: ApplicationCommandType.User,
				}),
				execute: async () => {},
			},
		]);
		assert.equal(payload.length, 2);
	});
});

describe("MemoryCache LRU & buildCustomId bounds", () => {
	it("evicts least-recently-used key after get()", () => {
		const cache = new MemoryCache<number>(0, 2);
		cache.set("a", 1);
		cache.set("b", 2);
		assert.equal(cache.get("a"), 1);
		cache.set("c", 3);
		assert.equal(cache.get("b"), undefined);
		assert.equal(cache.get("a"), 1);
		assert.equal(cache.get("c"), 3);
		cache.destroy();
	});

	it("keeps buildCustomId <= 100 chars and resolves cached payload", () => {
		const id = buildCustomId("act", "123456789012345678", "z".repeat(200));
		assert.ok(id.length <= 100);
		const parsed = parseCustomId(id);
		assert.equal(parsed?.data.length, 200);
	});
});

describe("Observability metrics & 401 circuit breaker", () => {
	it("trips 401 circuit breaker on authenticated requests and tracks metrics", async () => {
		const origFetch = globalThis.fetch;
		let fetchCount = 0;
		globalThis.fetch = (async () => {
			fetchCount++;
			return new Response("Unauthorized", { status: 401 });
		}) as typeof fetch;

		const rest = new DiscordREST({ token: "bad-token", maxRetries: 1 });
		try {
			await assert.rejects(() => rest.get("/users/@me"), HTTPError);
			assert.equal(fetchCount, 1);
			assert.equal(rest.getMetrics().tokenInvalidated, true);

			// Second authenticated request fails fast without hitting fetch
			await assert.rejects(() => rest.get("/users/@me"), HTTPError);
			assert.equal(fetchCount, 1);
			assert.equal(rest.getMetrics().requests, 1);
		} finally {
			rest.destroy();
			globalThis.fetch = origFetch;
		}
	});

	it("tracks Gateway metrics including outboundDrops", () => {
		const shard = new WebSocketShard("tok", 0, {
			getGateway: async () => ({ url: "wss://gateway.discord.gg" }),
		}) as unknown as {
			ws: { readyState: number; send: (d: string) => void };
			send: (p: { op: number; d?: unknown }) => boolean;
			getMetrics: () => {
				outboundDrops: number;
				reconnects: number;
				fatalCloses: number;
			};
		};
		shard.ws = { readyState: 1, send: () => {} };
		for (let i = 0; i < 116; i++) {
			shard.send({ op: 8, d: { i } });
		}
		assert.equal(shard.getMetrics().outboundDrops, 1);
	});
});
