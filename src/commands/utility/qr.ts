/**
 * Credits: The OpenUwU Project
 * Author:  @bre4d777 and collaborators
 * Project: Assistant Chawn
 * github.com/openUwU/assistant-chawn
 */

import { decodeQrRgba, encodeQrMatrix } from "../../lib/qr.js";
import {
	attachmentOption,
	mediaGallery,
	slashCommand,
	stringOption,
	subcommand,
} from "../../discord/builders.js";
import type { BotClient } from "../../discord/client.js";
import {
	type APIInteraction,
	type AttachmentFile,
	MessageFlags,
} from "../../discord/types.js";
import { matrixToGif } from "../../lib/gif.js";
import { resolveLocale, t } from "../../lib/i18n.js";
import {
	editReply,
	getAttachmentOption,
	getStringOption,
	getSubcommand,
} from "../../lib/interactions.js";
import { decodePng } from "../../lib/png.js";
import type { Command } from "../../types/index.js";
import {
	baseContainer,
	errorContainer,
	Separator,
	TextDisplay,
} from "../../utils/components.js";
import { logger } from "../../utils/logger.js";

const MAX_QR_IMAGE_BYTES = 10 * 1024 * 1024;

function buildQrBuffer(text: string): Buffer {
	const matrix = encodeQrMatrix(text);
	return matrixToGif(matrix, 8);
}

function scanQrFromBuffer(buffer: Buffer): string | null {
	try {
		const { width, height, data } = decodePng(buffer);
		return decodeQrRgba(data, width, height);
	} catch {
		return null;
	}
}

function trimText(text: string, max: number): string {
	return text.length > max ? `${text.slice(0, max - 1)}…` : text;
}

function isValidUrl(url: string): boolean {
	try {
		const parsed = new URL(url);
		return parsed.protocol === "http:" || parsed.protocol === "https:";
	} catch {
		return false;
	}
}

const command: Command = {
	data: slashCommand(["utility", "qr"], "QR code tools.", [
		subcommand("scan", "Scan a QR code from an image.", [
			attachmentOption("image", "Image containing a QR code", true),
		]),
		subcommand("url", "Generate a QR code for a URL.", [
			stringOption("url", "URL to encode", true),
		]),
		subcommand("text", "Generate a QR code for any text.", [
			stringOption("text", "Text to encode (max 500 chars)", true, {
				maxLength: 500,
			}),
		]),
	]),
	cooldown: 10_000,

	execute: async (interaction: APIInteraction, client: BotClient) => {
		const locale = resolveLocale(interaction);
		const sub = getSubcommand(interaction);

		if (sub === "scan") {
			const attachment = getAttachmentOption(interaction, "image");

			if (
				!attachment?.content_type?.startsWith("image/") ||
				attachment.size > MAX_QR_IMAGE_BYTES
			) {
				await editReply(interaction, client, {
					components: [
						errorContainer(t(locale, "utility.qr.invalidImage"), locale),
					],
					flags: MessageFlags.IsComponentsV2,
				});
				return;
			}

			let imageUrl = attachment.url;
			if (attachment.proxy_url) {
				try {
					const u = new URL(attachment.proxy_url);
					u.searchParams.set("format", "png");
					imageUrl = u.toString();
				} catch {
					imageUrl = attachment.proxy_url;
				}
			}

			let buffer: Buffer;
			try {
				const res = await fetch(imageUrl, {
					signal: AbortSignal.timeout(10_000),
				});
				if (!res.ok) {
					await res.body?.cancel().catch(() => {});
					await editReply(interaction, client, {
						components: [
							errorContainer(t(locale, "utility.qr.downloadError"), locale),
						],
						flags: MessageFlags.IsComponentsV2,
					});
					return;
				}
				buffer = Buffer.from(await res.arrayBuffer());
			} catch (err) {
				logger.error(`QR scan download error: ${err}`);
				await editReply(interaction, client, {
					components: [
						errorContainer(t(locale, "utility.qr.downloadError"), locale),
					],
					flags: MessageFlags.IsComponentsV2,
				});
				return;
			}

			const result = scanQrFromBuffer(buffer);

			if (!result) {
				await editReply(interaction, client, {
					components: [
						errorContainer(t(locale, "utility.qr.notFound"), locale),
					],
					flags: MessageFlags.IsComponentsV2,
				});
				return;
			}

			const safeResult = trimText(
				result.replace(/`{3,}/g, (match) => match.split("").join("\u200b")),
				1900,
			);
			await editReply(interaction, client, {
				components: [
					baseContainer([
						TextDisplay(`### ${t(locale, "utility.qr.scanTitle")}`),
						Separator(),
						TextDisplay(`\`\`\`\n${safeResult}\n\`\`\``),
					]),
				],
				flags: MessageFlags.IsComponentsV2,
			});
			return;
		}

		if (sub === "url") {
			const url = getStringOption(interaction, "url") ?? "";

			if (!isValidUrl(url)) {
				await editReply(interaction, client, {
					components: [
						errorContainer(t(locale, "utility.qr.invalidUrl"), locale),
					],
					flags: MessageFlags.IsComponentsV2,
				});
				return;
			}

			try {
				const buffer = buildQrBuffer(url);
				const file: AttachmentFile = {
					name: "qr.gif",
					data: buffer,
					contentType: "image/gif",
				};

				await editReply(
					interaction,
					client,
					{
						components: [
							mediaGallery([{ media: { url: "attachment://qr.gif" } }]),
						],
						flags: MessageFlags.IsComponentsV2,
					},
					[file],
				);
			} catch (err) {
				logger.error(`QR url error: ${err}`);
				await editReply(interaction, client, {
					components: [
						errorContainer(t(locale, "utility.qr.generateError"), locale),
					],
					flags: MessageFlags.IsComponentsV2,
				});
			}
			return;
		}

		if (sub === "text") {
			const text = getStringOption(interaction, "text") ?? "";

			try {
				const buffer = buildQrBuffer(text);
				const file: AttachmentFile = {
					name: "qr.gif",
					data: buffer,
					contentType: "image/gif",
				};

				await editReply(
					interaction,
					client,
					{
						components: [
							mediaGallery([{ media: { url: "attachment://qr.gif" } }]),
						],
						flags: MessageFlags.IsComponentsV2,
					},
					[file],
				);
			} catch (err) {
				logger.error(`QR text error: ${err}`);
				await editReply(interaction, client, {
					components: [
						errorContainer(t(locale, "utility.qr.generateError"), locale),
					],
					flags: MessageFlags.IsComponentsV2,
				});
			}
		}
	},
};

export default command;
