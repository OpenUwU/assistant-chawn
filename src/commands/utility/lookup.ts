/**
 * Credits: The OpenUwU Project
 * Author:  @bre4d777 and collaborators
 * Project: Assistant Chawn
 * github.com/openUwU/assistant-chawn
 */

import {
	slashCommand,
	stringOption,
	subcommand,
} from "../../discord/builders.js";
import { MessageFlags } from "../../discord/types.js";
import { resolveLocale, t } from "../../lib/i18n.js";
import {
	editReply,
	getStringOption,
	getSubcommand,
} from "../../lib/interactions.js";
import type { Command } from "../../types/index.js";
import {
	baseContainer,
	errorContainer,
	Separator,
	TextDisplay,
} from "../../utils/components.js";
import { fetchJson } from "../../utils/http.js";

const command: Command = {
	data: slashCommand(["utility", "lookup"], "lookup related commands", [
		subcommand("domain", "look up DNS records for a domain", [
			stringOption("domain", "the domain", true),
			stringOption("type", "record type", false, {
				choices: [
					{ name: "A", value: "A" },
					{ name: "AAAA", value: "AAAA" },
					{ name: "MX", value: "MX" },
					{ name: "TXT", value: "TXT" },
					{ name: "NS", value: "NS" },
					{ name: "CNAME", value: "CNAME" },
				],
			}),
		]),
		subcommand("ip", "look up an IP address", [
			stringOption("ip", "the IP address", true),
		]),
	]),
	cooldown: 8_000,
	execute: async (interaction, client) => {
		const locale = resolveLocale(interaction);
		const subcommandName = getSubcommand(interaction);

		if (subcommandName === "domain") {
			let domain = (getStringOption(interaction, "domain") ?? "").trim();
			const type = getStringOption(interaction, "type") ?? "A";

			const domainPattern =
				/^(https?:\/\/)?(?!-)[A-Za-z0-9-]{1,63}(?<!-)(\.(?!-)[A-Za-z0-9-]{1,63}(?<!-))+$/;
			if (domain.length > 253 || !domainPattern.test(domain)) {
				await editReply(interaction, client, {
					components: [
						errorContainer(t(locale, "utility.lookup.invalidDomain"), locale),
					],
					flags: MessageFlags.IsComponentsV2,
				});
				return;
			}

			try {
				if (domain.startsWith("https://")) {
					domain = domain.slice(8);
				}
				if (domain.startsWith("http://")) {
					domain = domain.slice(7);
				}
				const data = await fetchJson<{
					Status: number;
					Answer?: {
						name: string;
						type: number;
						TTL: number;
						data: string;
					}[];
				}>(
					`https://dns.google/resolve?name=${encodeURIComponent(domain)}&type=${encodeURIComponent(type)}`,
					{},
					10_000,
				);

				if (data.Status !== 0 || !data.Answer || data.Answer.length === 0) {
					await editReply(interaction, client, {
						components: [
							errorContainer(
								t(locale, "utility.lookup.noRecords", { type, domain }),
								locale,
							),
						],
						flags: MessageFlags.IsComponentsV2,
					});
					return;
				}

				const records = data.Answer.map(
					(r) => `\`${r.data}\` (TTL: ${r.TTL}s)`,
				).join("\n");

				const container = baseContainer([
					TextDisplay(
						`### ${t(locale, "utility.lookup.dnsTitle", { domain })}`,
					),
					Separator(),
					TextDisplay(
						`**${t(locale, "utility.lookup.recordsHeader", { type })}**`,
					),
					TextDisplay(`>>> ${records.slice(0, 1024)}`),
				]);

				await editReply(interaction, client, {
					components: [container],
					flags: MessageFlags.IsComponentsV2,
				});
			} catch {
				await editReply(interaction, client, {
					components: [
						errorContainer(t(locale, "utility.lookup.dnsError"), locale),
					],
					flags: MessageFlags.IsComponentsV2,
				});
			}
		}

		if (subcommandName === "ip") {
			const ip = (getStringOption(interaction, "ip") ?? "").trim();
			const ipPattern =
				/^(25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)(\.(25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)){3}$/;

			if (!ipPattern.test(ip)) {
				await editReply(interaction, client, {
					components: [
						errorContainer(t(locale, "utility.lookup.invalidIp"), locale),
					],
					flags: MessageFlags.IsComponentsV2,
				});
				return;
			}

			try {
				const data = await fetchJson<{
					status: string;
					message?: string;
					country?: string;
					regionName?: string;
					city?: string;
					zip?: string;
					lat?: number;
					lon?: number;
					timezone?: string;
					isp?: string;
					org?: string;
					as?: string;
					query: string;
				}>(
					`http://ip-api.com/json/${ip}?fields=status,message,country,regionName,city,zip,lat,lon,timezone,isp,org,as,query`,
					{},
					10_000,
				);

				if (data.status !== "success") {
					await editReply(interaction, client, {
						components: [
							errorContainer(
								(
									data.message || t(locale, "utility.lookup.ipResolveError")
								).slice(0, 1000),
								locale,
							),
						],
						flags: MessageFlags.IsComponentsV2,
					});
					return;
				}

				const unknown = t(locale, "utility.lookup.unknown");
				const field = (val?: string) => (val || unknown).slice(0, 500);
				const container = baseContainer([
					TextDisplay(
						`### ${t(locale, "utility.lookup.ipTitle", { ip: (data.query || ip).slice(0, 64) })}`,
					),
					Separator(),
					TextDisplay(`**${t(locale, "utility.lookup.ipInfo")}**`),
					TextDisplay(
						`>>> **${t(locale, "utility.lookup.country")}:** ${field(data.country)}`,
					),
					TextDisplay(
						`>>> **${t(locale, "utility.lookup.region")}:** ${field(data.regionName)}`,
					),
					TextDisplay(
						`>>> **${t(locale, "utility.lookup.city")}:** ${field(data.city)}`,
					),
					TextDisplay(
						`>>> **${t(locale, "utility.lookup.timezone")}:** ${field(data.timezone)}`,
					),
					TextDisplay(
						`>>> **${t(locale, "utility.lookup.isp")}:** ${field(data.isp)}`,
					),
					TextDisplay(
						`>>> **${t(locale, "utility.lookup.asn")}:** ${field(data.as)}`,
					),
				]);

				await editReply(interaction, client, {
					components: [container],
					flags: MessageFlags.IsComponentsV2,
				});
			} catch {
				await editReply(interaction, client, {
					components: [
						errorContainer(t(locale, "utility.lookup.ipError"), locale),
					],
					flags: MessageFlags.IsComponentsV2,
				});
			}
		}
	},
};

export default command;
