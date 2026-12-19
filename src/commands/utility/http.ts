/**
 * Credits: The OpenUwU Project
 * Author:  @bre4d777 and collaborators
 * Project: Assistant Chawn
 * github.com/openUwU/assistant-chawn
 */

import { integerOption, slashCommand } from "../../discord/builders.js";
import type { BotClient } from "../../discord/client.js";
import { type APIInteraction, MessageFlags } from "../../discord/types.js";
import { resolveLocale, t } from "../../lib/i18n.js";
import { editReply, getIntegerOption } from "../../lib/interactions.js";
import type { Command } from "../../types/index.js";
import {
	baseContainer,
	errorContainer,
	Separator,
	TextDisplay,
} from "../../utils/components.js";

interface HttpStatusInfo {
	name: string;
	meaning: string;
	causes: string;
}

const HTTP_STATUSES: Record<number, HttpStatusInfo> = {
	100: {
		name: "Continue",
		meaning: "Server received request headers; client should send body.",
		causes: "Large POST/PUT uploads with `Expect: 100-continue`.",
	},
	101: {
		name: "Switching Protocols",
		meaning: "Server agrees to switch protocols as requested.",
		causes: "WebSocket upgrade (`Upgrade: websocket`).",
	},
	200: {
		name: "OK",
		meaning: "Request succeeded.",
		causes: "Standard successful GET, POST, or PUT response.",
	},
	201: {
		name: "Created",
		meaning: "Request succeeded and a new resource was created.",
		causes: "Successful POST creating a record.",
	},
	202: {
		name: "Accepted",
		meaning: "Request accepted for asynchronous processing.",
		causes: "Background jobs, webhooks, or queued tasks.",
	},
	204: {
		name: "No Content",
		meaning: "Request succeeded with no response body.",
		causes: "Successful DELETE or PUT without payload.",
	},
	301: {
		name: "Moved Permanently",
		meaning: "Resource has permanently moved to a new URL.",
		causes: "Domain/HTTPS redirects or renamed routes.",
	},
	302: {
		name: "Found",
		meaning: "Resource temporarily resides at a different URL.",
		causes: "OAuth redirects or temporary route forwarding.",
	},
	304: {
		name: "Not Modified",
		meaning: "Cached version is still valid.",
		causes: "`If-None-Match` (ETag) or `If-Modified-Since` cache hit.",
	},
	307: {
		name: "Temporary Redirect",
		meaning: "Temporary redirect preserving HTTP method and body.",
		causes: "Redirecting POST/PUT without downgrading to GET.",
	},
	308: {
		name: "Permanent Redirect",
		meaning: "Permanent redirect preserving HTTP method and body.",
		causes: "Canonical URL enforcement for APIs.",
	},
	400: {
		name: "Bad Request",
		meaning: "Server rejected malformed syntax or invalid parameters.",
		causes: "Invalid JSON, missing required fields, or failed validation.",
	},
	401: {
		name: "Unauthorized",
		meaning: "Authentication is missing or invalid.",
		causes: "Missing/expired Bearer token, API key, or cookie.",
	},
	403: {
		name: "Forbidden",
		meaning: "Authenticated, but lacks permission for this resource.",
		causes: "Insufficient role/scope, IP block, or WAF rule.",
	},
	404: {
		name: "Not Found",
		meaning: "The requested resource does not exist.",
		causes: "Wrong URL path, deleted item, or hidden private resource.",
	},
	405: {
		name: "Method Not Allowed",
		meaning: "HTTP method is not supported on this endpoint.",
		causes: "Sending GET to a POST-only route.",
	},
	408: {
		name: "Request Timeout",
		meaning:
			"Server closed an idle connection before receiving the full request.",
		causes: "Slow client upload or network drop.",
	},
	409: {
		name: "Conflict",
		meaning: "Request conflicts with current resource state.",
		causes: "Duplicate unique key/username or stale version conflict.",
	},
	410: {
		name: "Gone",
		meaning: "Resource was permanently removed and won't return.",
		causes: "Deprecated API version or deleted endpoint.",
	},
	413: {
		name: "Payload Too Large",
		meaning: "Request body exceeds server limits.",
		causes: "Oversized file upload or JSON payload.",
	},
	415: {
		name: "Unsupported Media Type",
		meaning: "Payload format is not supported.",
		causes:
			"Missing or wrong `Content-Type` header (e.g. not `application/json`).",
	},
	418: {
		name: "I'm a teapot",
		meaning: "RFC 2324 Easter egg: server refuses to brew coffee in a teapot.",
		causes: "Intentional Easter egg or bot-trap response.",
	},
	422: {
		name: "Unprocessable Content",
		meaning: "Syntax is valid, but semantic validation failed.",
		causes: "Invalid field values in JSON schema validation.",
	},
	429: {
		name: "Too Many Requests",
		meaning: "Client exceeded the rate limit.",
		causes: "Bursting API calls without respecting `Retry-After`.",
	},
	500: {
		name: "Internal Server Error",
		meaning: "Unexpected server-side crash or unhandled exception.",
		causes: "Bug in backend code, null pointer, or DB failure.",
	},
	502: {
		name: "Bad Gateway",
		meaning: "Proxy/gateway received an invalid response from upstream.",
		causes: "Upstream app crashed, restarted, or returned malformed HTTP.",
	},
	503: {
		name: "Service Unavailable",
		meaning: "Server is overloaded or down for maintenance.",
		causes: "Deployment restart, crashed workers, or traffic spike.",
	},
	504: {
		name: "Gateway Timeout",
		meaning: "Upstream server didn't respond in time.",
		causes: "Slow database query, hung external API, or low proxy timeout.",
	},
};

function getCategory(code: number): string {
	if (code < 200) return "1xx Informational";
	if (code < 300) return "2xx Success";
	if (code < 400) return "3xx Redirection";
	if (code < 500) return "4xx Client Error";
	return "5xx Server Error";
}

const command: Command = {
	data: slashCommand(
		["utility", "http"],
		"Explain an HTTP status code and its common causes.",
		[
			integerOption("code", "HTTP status code (100-599)", true, {
				minValue: 100,
				maxValue: 599,
			}),
		],
	),
	cooldown: 2_000,

	execute: async (interaction: APIInteraction, client: BotClient) => {
		const locale = resolveLocale(interaction);
		const code = getIntegerOption(interaction, "code");

		if (code === null || code < 100 || code > 599) {
			await editReply(interaction, client, {
				components: [errorContainer(t(locale, "utility.http.invalid"), locale)],
				flags: MessageFlags.IsComponentsV2,
			});
			return;
		}

		const info = HTTP_STATUSES[code];
		const category = getCategory(code);

		if (!info) {
			await editReply(interaction, client, {
				components: [
					baseContainer([
						TextDisplay(`### HTTP ${code}`),
						Separator(),
						TextDisplay(
							`- **${t(locale, "utility.http.category")}:** ${category}\n- ${t(locale, "utility.http.uncommon")}`,
						),
					]),
				],
				flags: MessageFlags.IsComponentsV2,
			});
			return;
		}

		await editReply(interaction, client, {
			components: [
				baseContainer([
					TextDisplay(`### HTTP ${code} · ${info.name}`),
					Separator(),
					TextDisplay(
						`- **${t(locale, "utility.http.category")}:** ${category}\n` +
							`- **${t(locale, "utility.http.meaning")}:** ${info.meaning}\n` +
							`- **${t(locale, "utility.http.causes")}:** ${info.causes}`,
					),
				]),
			],
			flags: MessageFlags.IsComponentsV2,
		});
	},
};

export default command;
