/**
 * Credits: The OpenUwU Project
 * Author:  @bre4d777 and collaborators
 * Project: Assistant Chawn
 * github.com/openUwU/assistant-chawn
 */

import { inflateSync } from "node:zlib";

const PNG_SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a] as const;
const MAX_PNG_DIMENSION = 16384;
const MAX_PNG_PIXELS = 67_108_864;

export interface DecodedPng {
	width: number;
	height: number;
	data: Uint8Array;
}

interface Ihdr {
	width: number;
	height: number;
	bitDepth: number;
	colorType: number;
	compression: number;
	filter: number;
	interlace: number;
}

function paethPredictor(a: number, b: number, c: number): number {
	const p = a + b - c;
	const pa = Math.abs(p - a);
	const pb = Math.abs(p - b);
	const pc = Math.abs(p - c);
	if (pa <= pb && pa <= pc) return a;
	if (pb <= pc) return b;
	return c;
}

function getChannels(colorType: number): number {
	switch (colorType) {
		case 0: // Grayscale
		case 3: // Indexed-color (palette)
			return 1;
		case 2: // Truecolor (RGB)
			return 3;
		case 4: // Grayscale + Alpha
			return 2;
		case 6: // Truecolor + Alpha (RGBA)
			return 4;
		default:
			throw new Error(`Unsupported PNG color type: ${colorType}`);
	}
}

function unfilterScanlines(
	raw: Buffer,
	width: number,
	height: number,
	bpp: number,
): Uint8Array {
	const stride = width * bpp;
	const expectedLength = height * (1 + stride);
	if (raw.length < expectedLength) {
		throw new Error(
			`Truncated PNG image data: expected ${expectedLength} bytes, got ${raw.length}`,
		);
	}

	const unfiltered = new Uint8Array(height * stride);

	for (let y = 0; y < height; y++) {
		const scanlineStart = y * (stride + 1);
		const filterType = raw[scanlineStart];
		const dataStart = scanlineStart + 1;
		const outOffset = y * stride;
		const prevOffset = (y - 1) * stride;

		switch (filterType) {
			case 0: // None
				for (let x = 0; x < stride; x++) {
					unfiltered[outOffset + x] = raw[dataStart + x];
				}
				break;
			case 1: // Sub
				for (let x = 0; x < stride; x++) {
					const a = x >= bpp ? unfiltered[outOffset + x - bpp] : 0;
					unfiltered[outOffset + x] = (raw[dataStart + x] + a) & 0xff;
				}
				break;
			case 2: // Up
				for (let x = 0; x < stride; x++) {
					const b = y > 0 ? unfiltered[prevOffset + x] : 0;
					unfiltered[outOffset + x] = (raw[dataStart + x] + b) & 0xff;
				}
				break;
			case 3: // Average
				for (let x = 0; x < stride; x++) {
					const a = x >= bpp ? unfiltered[outOffset + x - bpp] : 0;
					const b = y > 0 ? unfiltered[prevOffset + x] : 0;
					unfiltered[outOffset + x] =
						(raw[dataStart + x] + ((a + b) >> 1)) & 0xff;
				}
				break;
			case 4: // Paeth
				for (let x = 0; x < stride; x++) {
					const a = x >= bpp ? unfiltered[outOffset + x - bpp] : 0;
					const b = y > 0 ? unfiltered[prevOffset + x] : 0;
					const c = x >= bpp && y > 0 ? unfiltered[prevOffset + x - bpp] : 0;
					unfiltered[outOffset + x] =
						(raw[dataStart + x] + paethPredictor(a, b, c)) & 0xff;
				}
				break;
			default:
				throw new Error(`Unsupported PNG filter type: ${filterType}`);
		}
	}

	return unfiltered;
}

function toRgba(
	unfiltered: Uint8Array,
	width: number,
	height: number,
	colorType: number,
	palette: Buffer | null,
	trns: Buffer | null,
): Uint8Array {
	const pixelCount = width * height;
	if (colorType === 6) {
		return unfiltered;
	}

	const rgba = new Uint8Array(pixelCount * 4);

	switch (colorType) {
		case 0: {
			for (let i = 0; i < pixelCount; i++) {
				const g = unfiltered[i];
				const o = i * 4;
				rgba[o] = g;
				rgba[o + 1] = g;
				rgba[o + 2] = g;
				rgba[o + 3] = 255;
			}
			break;
		}
		case 2: {
			for (let i = 0; i < pixelCount; i++) {
				const s = i * 3;
				const o = i * 4;
				rgba[o] = unfiltered[s];
				rgba[o + 1] = unfiltered[s + 1];
				rgba[o + 2] = unfiltered[s + 2];
				rgba[o + 3] = 255;
			}
			break;
		}
		case 3: {
			if (!palette) {
				throw new Error("Indexed PNG is missing required PLTE chunk");
			}
			const paletteEntries = Math.floor(palette.length / 3);
			for (let i = 0; i < pixelCount; i++) {
				const idx = unfiltered[i];
				if (idx >= paletteEntries) {
					throw new Error(`Palette index ${idx} out of bounds`);
				}
				const p = idx * 3;
				const o = i * 4;
				rgba[o] = palette[p];
				rgba[o + 1] = palette[p + 1];
				rgba[o + 2] = palette[p + 2];
				rgba[o + 3] = trns && idx < trns.length ? trns[idx] : 255;
			}
			break;
		}
		case 4: {
			for (let i = 0; i < pixelCount; i++) {
				const s = i * 2;
				const o = i * 4;
				const g = unfiltered[s];
				rgba[o] = g;
				rgba[o + 1] = g;
				rgba[o + 2] = g;
				rgba[o + 3] = unfiltered[s + 1];
			}
			break;
		}
		default:
			throw new Error(`Unsupported PNG color type: ${colorType}`);
	}

	return rgba;
}

/**
 * Decode an 8-bit non-interlaced PNG buffer into raw RGBA pixels.
 */
export function decodePng(buffer: Buffer): DecodedPng {
	if (buffer.length < 8) {
		throw new Error("Invalid PNG: buffer too short for signature");
	}

	for (let i = 0; i < PNG_SIGNATURE.length; i++) {
		if (buffer[i] !== PNG_SIGNATURE[i]) {
			throw new Error("Invalid PNG: bad file signature");
		}
	}

	let offset = 8;
	let ihdr: Ihdr | null = null;
	let palette: Buffer | null = null;
	let trns: Buffer | null = null;
	const idatChunks: Buffer[] = [];

	while (offset + 12 <= buffer.length) {
		const length = buffer.readUInt32BE(offset);
		const type = buffer.toString("ascii", offset + 4, offset + 8);
		const dataStart = offset + 8;
		const dataEnd = dataStart + length;

		if (dataEnd + 4 > buffer.length) {
			throw new Error(`Truncated PNG chunk: ${type}`);
		}

		const chunkData = buffer.subarray(dataStart, dataEnd);

		if (type === "IHDR") {
			if (length !== 13) {
				throw new Error(`Invalid IHDR chunk length: ${length}`);
			}
			ihdr = {
				width: chunkData.readUInt32BE(0),
				height: chunkData.readUInt32BE(4),
				bitDepth: chunkData[8],
				colorType: chunkData[9],
				compression: chunkData[10],
				filter: chunkData[11],
				interlace: chunkData[12],
			};
		} else if (type === "PLTE") {
			palette = chunkData;
		} else if (type === "tRNS") {
			trns = chunkData;
		} else if (type === "IDAT") {
			idatChunks.push(chunkData);
		} else if (type === "IEND") {
			break;
		}

		offset = dataEnd + 4;
	}

	if (!ihdr) {
		throw new Error("Invalid PNG: missing IHDR chunk");
	}
	if (
		ihdr.width === 0 ||
		ihdr.height === 0 ||
		ihdr.width > MAX_PNG_DIMENSION ||
		ihdr.height > MAX_PNG_DIMENSION ||
		ihdr.width * ihdr.height > MAX_PNG_PIXELS
	) {
		throw new Error(`Invalid PNG dimensions: ${ihdr.width}x${ihdr.height}`);
	}
	if (ihdr.compression !== 0) {
		throw new Error(`Unsupported PNG compression method: ${ihdr.compression}`);
	}
	if (ihdr.filter !== 0) {
		throw new Error(`Unsupported PNG filter method: ${ihdr.filter}`);
	}
	if (ihdr.interlace !== 0) {
		throw new Error("Interlaced PNGs are not supported");
	}
	if (ihdr.bitDepth !== 8) {
		throw new Error(
			`Unsupported PNG bit depth: ${ihdr.bitDepth} (only 8-bit is supported)`,
		);
	}
	if (idatChunks.length === 0) {
		throw new Error("Invalid PNG: missing IDAT chunks");
	}

	const bpp = getChannels(ihdr.colorType);
	const expectedRawLength = ihdr.height * (1 + ihdr.width * bpp);
	const compressed =
		idatChunks.length === 1 ? idatChunks[0] : Buffer.concat(idatChunks);
	const raw = inflateSync(compressed, { maxOutputLength: expectedRawLength });
	const unfiltered = unfilterScanlines(raw, ihdr.width, ihdr.height, bpp);
	const data = toRgba(
		unfiltered,
		ihdr.width,
		ihdr.height,
		ihdr.colorType,
		palette,
		trns,
	);

	return {
		width: ihdr.width,
		height: ihdr.height,
		data,
	};
}
