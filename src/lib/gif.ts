/**
 * Credits: The OpenUwU Project
 * Author:  @bre4d777 and collaborators
 * Project: Assistant Chawn
 * github.com/openUwU/assistant-chawn
 */

const LZW_MIN_CODE_SIZE = 2;
const CLEAR_CODE = 1 << LZW_MIN_CODE_SIZE;
const EOI_CODE = CLEAR_CODE + 1;
const CODE_BITS = LZW_MIN_CODE_SIZE + 1; // 3 bits (dictionary stays < 8 via periodic clear codes)

/**
 * Encode a 2D boolean QR matrix into an uncompressed GIF89a buffer.
 * `true` = black module (color index 1), `false` = white module (color index 0).
 */
export function matrixToGif(matrix: boolean[][], scale = 8): Buffer {
	const rows = matrix.length;
	const cols = rows > 0 ? matrix[0].length : 0;
	if (rows === 0 || cols === 0) {
		throw new Error("QR matrix must not be empty");
	}
	if (scale < 1 || !Number.isInteger(scale)) {
		throw new Error(`Invalid scale factor: ${scale}`);
	}

	const width = cols * scale;
	const height = rows * scale;
	if (width > 0xffff || height > 0xffff) {
		throw new Error(`GIF dimensions exceed 65535px: ${width}x${height}`);
	}

	const totalPixels = width * height;
	const totalCodes = 2 + totalPixels + Math.floor((totalPixels - 1) / 2);
	const lzwBytes = new Uint8Array(Math.ceil((totalCodes * CODE_BITS) / 8));
	let lzwLen = 0;
	let bitBuffer = 0;
	let bitCount = 0;

	const writeCode = (code: number): void => {
		bitBuffer |= code << bitCount;
		bitCount += CODE_BITS;
		while (bitCount >= 8) {
			lzwBytes[lzwLen++] = bitBuffer & 0xff;
			bitBuffer >>= 8;
			bitCount -= 8;
		}
	};

	// Emit a clear code before every 2 pixels so the decoder's nextCode never reaches 8
	// and codeSize remains fixed at 3 bits throughout the stream.
	let pairCount = 0;
	writeCode(CLEAR_CODE);

	for (let r = 0; r < rows; r++) {
		const row = matrix[r];
		for (let sy = 0; sy < scale; sy++) {
			for (let c = 0; c < cols; c++) {
				const pixel = row[c] ? 1 : 0;
				for (let sx = 0; sx < scale; sx++) {
					if (pairCount === 2) {
						writeCode(CLEAR_CODE);
						pairCount = 0;
					}
					writeCode(pixel);
					pairCount++;
				}
			}
		}
	}

	writeCode(EOI_CODE);
	if (bitCount > 0) {
		lzwBytes[lzwLen++] = bitBuffer & 0xff;
	}

	const numSubBlocks = Math.ceil(lzwLen / 255);
	const out = Buffer.allocUnsafe(38 + numSubBlocks + lzwLen + 2);
	let pos = 0;

	// 1. Header: "GIF89a"
	out[pos++] = 0x47;
	out[pos++] = 0x49;
	out[pos++] = 0x46;
	out[pos++] = 0x38;
	out[pos++] = 0x39;
	out[pos++] = 0x61;

	// 2. Logical Screen Descriptor (7 bytes)
	out[pos++] = width & 0xff;
	out[pos++] = (width >> 8) & 0xff;
	out[pos++] = height & 0xff;
	out[pos++] = (height >> 8) & 0xff;
	out[pos++] = 0x80; // Global Color Table present, 1-bit color resolution, unsorted, 2 colors
	out[pos++] = 0x00; // Background color index 0 (white)
	out[pos++] = 0x00; // Pixel aspect ratio

	// 3. Global Color Table (2 entries * 3 bytes)
	out[pos++] = 255;
	out[pos++] = 255;
	out[pos++] = 255; // Index 0: white
	out[pos++] = 0;
	out[pos++] = 0;
	out[pos++] = 0; // Index 1: black

	// 4. Graphics Control Extension (8 bytes)
	out[pos++] = 0x21;
	out[pos++] = 0xf9;
	out[pos++] = 0x04; // GCE introducer, label, block size
	out[pos++] = 0x00; // Disposal 0, no transparency
	out[pos++] = 0x00;
	out[pos++] = 0x00; // Delay time 0
	out[pos++] = 0x00; // Transparent color index
	out[pos++] = 0x00; // Block terminator

	// 5. Image Descriptor (10 bytes)
	out[pos++] = 0x2c; // Image separator
	out[pos++] = 0x00;
	out[pos++] = 0x00; // Left = 0
	out[pos++] = 0x00;
	out[pos++] = 0x00; // Top = 0
	out[pos++] = width & 0xff;
	out[pos++] = (width >> 8) & 0xff;
	out[pos++] = height & 0xff;
	out[pos++] = (height >> 8) & 0xff;
	out[pos++] = 0x00; // No local color table, non-interlaced

	// 6. Uncompressed LZW Image Data
	out[pos++] = LZW_MIN_CODE_SIZE;

	// Emit LZW data in sub-blocks of at most 255 bytes
	for (let i = 0; i < lzwLen; i += 255) {
		const end = Math.min(i + 255, lzwLen);
		out[pos++] = end - i;
		out.set(lzwBytes.subarray(i, end), pos);
		pos += end - i;
	}

	// Block terminator for Image Data
	out[pos++] = 0x00;

	// 7. GIF Trailer
	out[pos] = 0x3b;

	return out;
}
