/**
 * Credits: The OpenUwU Project
 * Author:  @bre4d777 and collaborators
 * Project: Assistant Chawn
 * github.com/openUwU/assistant-chawn
 */

// ---------------------------------------------------------------------------
// GF(256) Arithmetic & Reed-Solomon (primitive polynomial 0x11d)
// ---------------------------------------------------------------------------

const GF_EXP = new Uint8Array(512);
const GF_LOG = new Uint8Array(256);

(() => {
	let x = 1;
	for (let i = 0; i < 255; i++) {
		GF_EXP[i] = x;
		GF_LOG[x] = i;
		x <<= 1;
		if (x & 0x100) {
			x ^= 0x11d;
		}
	}
	for (let i = 255; i < 512; i++) {
		GF_EXP[i] = GF_EXP[i - 255];
	}
})();

function gfMul(a: number, b: number): number {
	if (a === 0 || b === 0) return 0;
	return GF_EXP[GF_LOG[a] + GF_LOG[b]];
}

function gfDiv(a: number, b: number): number {
	if (b === 0) throw new Error("GF(256) division by zero");
	if (a === 0) return 0;
	return GF_EXP[(GF_LOG[a] - GF_LOG[b] + 255) % 255];
}

function gfPolyMul(p: Uint8Array, q: Uint8Array): Uint8Array {
	const out = new Uint8Array(p.length + q.length - 1);
	for (let i = 0; i < p.length; i++) {
		if (p[i] === 0) continue;
		for (let j = 0; j < q.length; j++) {
			out[i + j] ^= gfMul(p[i], q[j]);
		}
	}
	return out;
}

/** Evaluate polynomial `p` (highest-degree term at index 0) at `x`. */
function gfPolyEvalDesc(p: Uint8Array, x: number): number {
	let y = p[0];
	for (let i = 1; i < p.length; i++) {
		y = gfMul(y, x) ^ p[i];
	}
	return y;
}

/** Evaluate polynomial `p` (constant term at index 0) at `x`. */
function gfPolyEvalAsc(p: Uint8Array, x: number): number {
	let y = 0;
	let xp = 1;
	for (let i = 0; i < p.length; i++) {
		if (p[i] !== 0) {
			y ^= gfMul(p[i], xp);
		}
		xp = gfMul(xp, x);
	}
	return y;
}

function rsGeneratorPoly(degree: number): Uint8Array {
	let gen: Uint8Array = new Uint8Array([1]);
	for (let i = 0; i < degree; i++) {
		gen = gfPolyMul(gen, new Uint8Array([1, GF_EXP[i]]));
	}
	return gen;
}

function rsEncode(data: Uint8Array, ecCount: number): Uint8Array {
	const gen = rsGeneratorPoly(ecCount);
	const work = new Uint8Array(data.length + ecCount);
	work.set(data, 0);
	for (let i = 0; i < data.length; i++) {
		const coef = work[i];
		if (coef !== 0) {
			for (let j = 1; j < gen.length; j++) {
				work[i + j] ^= gfMul(gen[j], coef);
			}
		}
	}
	return work.slice(data.length);
}

function rsDecode(codeword: Uint8Array, ecCount: number): Uint8Array | null {
	const n = codeword.length;
	const dataLen = n - ecCount;
	const syndromes = new Uint8Array(ecCount);
	let hasError = false;
	for (let i = 0; i < ecCount; i++) {
		const s = gfPolyEvalDesc(codeword, GF_EXP[i]);
		syndromes[i] = s;
		if (s !== 0) hasError = true;
	}
	if (!hasError) {
		return codeword.slice(0, dataLen);
	}

	// Berlekamp-Massey algorithm to find error locator polynomial sigma(x)
	// sigma(x) has constant term at index 0.
	let sigma = new Uint8Array([1]);
	let prevSigma = new Uint8Array([1]);
	let L = 0;
	let m = 1;
	let b = 1;

	for (let r = 0; r < ecCount; r++) {
		let delta = syndromes[r];
		for (let j = 1; j <= L; j++) {
			if (j < sigma.length && sigma[j] !== 0 && syndromes[r - j] !== 0) {
				delta ^= gfMul(sigma[j], syndromes[r - j]);
			}
		}
		if (delta === 0) {
			m++;
		} else {
			const factor = gfDiv(delta, b);
			const shifted = new Uint8Array(prevSigma.length + m);
			for (let j = 0; j < prevSigma.length; j++) {
				shifted[j + m] = gfMul(factor, prevSigma[j]);
			}
			const newSigma = new Uint8Array(Math.max(sigma.length, shifted.length));
			newSigma.set(sigma);
			for (let j = 0; j < shifted.length; j++) {
				newSigma[j] ^= shifted[j];
			}
			if (2 * L <= r) {
				L = r + 1 - L;
				prevSigma = sigma;
				b = delta;
				m = 1;
			} else {
				m++;
			}
			sigma = newSigma;
		}
	}

	// Trim trailing zeros to get actual degree
	let deg = sigma.length - 1;
	while (deg > 0 && sigma[deg] === 0) deg--;
	if (deg > ecCount >> 1 || deg === 0) {
		return null;
	}
	sigma = sigma.slice(0, deg + 1);

	// Chien search: find positions p in [0, n-1] where sigma(alpha^{-p}) == 0
	// Note: codeword[0] corresponds to x^{n-1}, codeword[n-1] corresponds to x^0.
	const errPos: number[] = [];
	const errXInv: number[] = [];
	for (let p = 0; p < n; p++) {
		const xInv = p === 0 ? 1 : GF_EXP[255 - p];
		if (gfPolyEvalAsc(sigma, xInv) === 0) {
			errPos.push(n - 1 - p);
			errXInv.push(xInv);
		}
	}
	if (errPos.length !== deg) {
		return null;
	}

	// Error evaluator polynomial: omega(x) = (S(x) * sigma(x)) mod x^{ecCount}
	const omega = new Uint8Array(ecCount);
	for (let i = 0; i < ecCount; i++) {
		let acc = 0;
		for (let j = 0; j <= i && j < sigma.length; j++) {
			acc ^= gfMul(syndromes[i - j], sigma[j]);
		}
		omega[i] = acc;
	}

	// Formal derivative sigma'(x) in GF(256)
	const sigmaDeriv = new Uint8Array(Math.max(1, sigma.length - 1));
	for (let i = 1; i < sigma.length; i += 2) {
		sigmaDeriv[i - 1] = sigma[i];
	}

	const corrected = codeword.slice();
	for (let k = 0; k < errPos.length; k++) {
		const xInv = errXInv[k];
		const denom = gfPolyEvalAsc(sigmaDeriv, xInv);
		if (denom === 0) return null;
		const num = gfPolyEvalAsc(omega, xInv);
		const x = xInv === 1 ? 1 : GF_EXP[255 - GF_LOG[xInv]];
		const magnitude = gfMul(x, gfDiv(num, denom));
		corrected[errPos[k]] ^= magnitude;
	}

	// Verify syndromes are now zero
	for (let i = 0; i < ecCount; i++) {
		if (gfPolyEvalDesc(corrected, GF_EXP[i]) !== 0) {
			return null;
		}
	}

	return corrected.slice(0, dataLen);
}

// ---------------------------------------------------------------------------
// ISO/IEC 18004 Tables (Versions 1..20, ECC Levels L, M, Q, H)
// ---------------------------------------------------------------------------

// ECC Level indices: 0 = L, 1 = M, 2 = Q, 3 = H
const FORMAT_BITS_FOR_EC_LEVEL = [1, 0, 3, 2] as const; // L->01, M->00, Q->11, H->10

type RsSpec = readonly [
	ecPerBlock: number,
	g1Blocks: number,
	g1Data: number,
	g2Blocks: number,
	g2Data: number,
];

// Indexed by [version - 1][ecLevel] (ecLevel: 0=L, 1=M, 2=Q, 3=H)
const RS_TABLE: readonly (readonly [RsSpec, RsSpec, RsSpec, RsSpec])[] = [
	// V1
	[
		[7, 1, 19, 0, 0],
		[10, 1, 16, 0, 0],
		[13, 1, 13, 0, 0],
		[17, 1, 9, 0, 0],
	],
	// V2
	[
		[10, 1, 34, 0, 0],
		[16, 1, 28, 0, 0],
		[22, 1, 22, 0, 0],
		[28, 1, 16, 0, 0],
	],
	// V3
	[
		[15, 1, 55, 0, 0],
		[26, 1, 44, 0, 0],
		[18, 2, 17, 0, 0],
		[22, 2, 13, 0, 0],
	],
	// V4
	[
		[20, 1, 80, 0, 0],
		[18, 2, 32, 0, 0],
		[26, 2, 24, 0, 0],
		[16, 4, 9, 0, 0],
	],
	// V5
	[
		[26, 1, 108, 0, 0],
		[24, 2, 43, 0, 0],
		[18, 2, 15, 2, 16],
		[22, 2, 11, 2, 12],
	],
	// V6
	[
		[18, 2, 68, 0, 0],
		[16, 4, 27, 0, 0],
		[24, 4, 19, 0, 0],
		[28, 4, 15, 0, 0],
	],
	// V7
	[
		[20, 2, 78, 0, 0],
		[18, 4, 31, 0, 0],
		[18, 2, 14, 4, 15],
		[26, 4, 13, 1, 14],
	],
	// V8
	[
		[24, 2, 97, 0, 0],
		[22, 2, 38, 2, 39],
		[22, 4, 18, 2, 19],
		[26, 4, 14, 2, 15],
	],
	// V9
	[
		[30, 2, 116, 0, 0],
		[22, 3, 36, 2, 37],
		[20, 4, 16, 4, 17],
		[24, 4, 12, 4, 13],
	],
	// V10
	[
		[18, 2, 68, 2, 69],
		[26, 4, 43, 1, 44],
		[24, 6, 19, 2, 20],
		[28, 6, 15, 2, 16],
	],
	// V11
	[
		[20, 4, 81, 0, 0],
		[30, 1, 50, 4, 51],
		[28, 4, 22, 4, 23],
		[24, 3, 12, 8, 13],
	],
	// V12
	[
		[24, 2, 92, 2, 93],
		[22, 6, 36, 2, 37],
		[26, 4, 20, 6, 21],
		[28, 7, 14, 4, 15],
	],
	// V13
	[
		[26, 4, 107, 0, 0],
		[22, 8, 37, 1, 38],
		[24, 8, 20, 4, 21],
		[22, 12, 11, 4, 12],
	],
	// V14
	[
		[30, 3, 115, 1, 116],
		[24, 4, 40, 5, 41],
		[20, 11, 16, 5, 17],
		[24, 11, 12, 5, 13],
	],
	// V15
	[
		[22, 5, 87, 1, 88],
		[24, 5, 41, 5, 42],
		[30, 5, 24, 7, 25],
		[24, 11, 12, 7, 13],
	],
	// V16
	[
		[24, 5, 98, 1, 99],
		[28, 7, 45, 3, 46],
		[24, 15, 19, 2, 20],
		[30, 3, 15, 13, 16],
	],
	// V17
	[
		[28, 1, 107, 5, 108],
		[28, 10, 46, 1, 47],
		[28, 1, 22, 15, 23],
		[28, 2, 14, 17, 15],
	],
	// V18
	[
		[30, 5, 120, 1, 121],
		[26, 9, 43, 4, 44],
		[28, 17, 22, 1, 23],
		[28, 2, 14, 19, 15],
	],
	// V19
	[
		[28, 3, 113, 4, 114],
		[26, 3, 44, 11, 45],
		[26, 17, 21, 4, 22],
		[26, 9, 13, 16, 14],
	],
	// V20
	[
		[28, 3, 107, 5, 108],
		[26, 3, 41, 13, 42],
		[30, 15, 24, 5, 25],
		[28, 15, 15, 10, 16],
	],
];

const ALIGNMENT_POSITIONS: readonly (readonly number[])[] = [
	[], // V1
	[6, 18],
	[6, 22],
	[6, 26],
	[6, 30],
	[6, 34],
	[6, 22, 38],
	[6, 24, 42],
	[6, 26, 46],
	[6, 28, 50],
	[6, 30, 54],
	[6, 32, 58],
	[6, 34, 62],
	[6, 26, 46, 66],
	[6, 26, 48, 70],
	[6, 26, 50, 74],
	[6, 30, 54, 78],
	[6, 30, 56, 82],
	[6, 30, 58, 86],
	[6, 34, 62, 90],
];

const MAX_VERSION = 20;
const ALPHANUMERIC_CHARS = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ $%*+-./:";

function getTotalDataCodewords(spec: RsSpec): number {
	return spec[1] * spec[2] + spec[3] * spec[4];
}

// ---------------------------------------------------------------------------
// BCH Format & Version Info
// ---------------------------------------------------------------------------

function popcount(n: number): number {
	let c = 0;
	let v = n;
	while (v !== 0) {
		v &= v - 1;
		c++;
	}
	return c;
}

function encodeFormatInfo(ecLevel: number, mask: number): number {
	const data = (FORMAT_BITS_FOR_EC_LEVEL[ecLevel] << 3) | mask;
	let rem = data << 10;
	const gen = 0x537;
	for (let i = 14; i >= 10; i--) {
		if (rem & (1 << i)) {
			rem ^= gen << (i - 10);
		}
	}
	return ((data << 10) | rem) ^ 0x5412;
}

const VALID_FORMAT_TABLE: readonly {
	bits: number;
	ecLevel: number;
	mask: number;
}[] = (() => {
	const list: { bits: number; ecLevel: number; mask: number }[] = [];
	for (let ec = 0; ec < 4; ec++) {
		for (let m = 0; m < 8; m++) {
			list.push({ bits: encodeFormatInfo(ec, m), ecLevel: ec, mask: m });
		}
	}
	return list;
})();

function decodeFormatInfo(
	raw15: number,
): { ecLevel: number; mask: number } | null {
	let bestDist = 4;
	let best: { ecLevel: number; mask: number } | null = null;
	for (const entry of VALID_FORMAT_TABLE) {
		const dist = popcount(raw15 ^ entry.bits);
		if (dist < bestDist) {
			bestDist = dist;
			best = { ecLevel: entry.ecLevel, mask: entry.mask };
			if (dist === 0) break;
		}
	}
	return best;
}

function encodeVersionInfo(version: number): number {
	let rem = version << 12;
	const gen = 0x1f25;
	for (let i = 17; i >= 12; i--) {
		if (rem & (1 << i)) {
			rem ^= gen << (i - 12);
		}
	}
	return (version << 12) | rem;
}

const VALID_VERSION_TABLE: readonly { version: number; bits: number }[] =
	(() => {
		const list: { version: number; bits: number }[] = [];
		for (let v = 7; v <= MAX_VERSION; v++) {
			list.push({ version: v, bits: encodeVersionInfo(v) });
		}
		return list;
	})();

function decodeVersionInfo(raw18: number): number | null {
	let bestDist = 4;
	let bestVersion: number | null = null;
	for (const entry of VALID_VERSION_TABLE) {
		const dist = popcount(raw18 ^ entry.bits);
		if (dist < bestDist) {
			bestDist = dist;
			bestVersion = entry.version;
			if (dist === 0) break;
		}
	}
	return bestVersion;
}

// ---------------------------------------------------------------------------
// Masking & Function Pattern Layout
// ---------------------------------------------------------------------------

function maskBit(mask: number, r: number, c: number): boolean {
	switch (mask) {
		case 0:
			return (r + c) % 2 === 0;
		case 1:
			return r % 2 === 0;
		case 2:
			return c % 3 === 0;
		case 3:
			return (r + c) % 3 === 0;
		case 4:
			return ((r >> 1) + Math.floor(c / 3)) % 2 === 0;
		case 5:
			return ((r * c) % 2) + ((r * c) % 3) === 0;
		case 6:
			return (((r * c) % 2) + ((r * c) % 3)) % 2 === 0;
		case 7:
			return (((r + c) % 2) + ((r * c) % 3)) % 2 === 0;
		default:
			return false;
	}
}

function buildFunctionMask(version: number): {
	size: number;
	isFunction: Uint8Array;
	modules: Uint8Array;
} {
	const size = version * 4 + 17;
	const isFunction = new Uint8Array(size * size);
	const modules = new Uint8Array(size * size);

	const setFunc = (r: number, c: number, val: boolean): void => {
		if (r < 0 || r >= size || c < 0 || c >= size) return;
		const idx = r * size + c;
		isFunction[idx] = 1;
		modules[idx] = val ? 1 : 0;
	};

	const drawFinder = (top: number, left: number): void => {
		for (let dr = -1; dr <= 7; dr++) {
			for (let dc = -1; dc <= 7; dc++) {
				const r = top + dr;
				const c = left + dc;
				if (r < 0 || r >= size || c < 0 || c >= size) continue;
				const inOuter = dr >= 0 && dr <= 6 && dc >= 0 && dc <= 6;
				const onBorder =
					inOuter && (dr === 0 || dr === 6 || dc === 0 || dc === 6);
				const inInner = dr >= 2 && dr <= 4 && dc >= 2 && dc <= 4;
				setFunc(r, c, onBorder || inInner);
			}
		}
	};

	// Finder patterns + separators
	drawFinder(0, 0);
	drawFinder(0, size - 7);
	drawFinder(size - 7, 0);

	// Timing patterns
	for (let i = 8; i < size - 8; i++) {
		const dark = i % 2 === 0;
		setFunc(6, i, dark);
		setFunc(i, 6, dark);
	}

	// Dark module
	setFunc(4 * version + 9, 8, true);

	// Alignment patterns
	const coords = ALIGNMENT_POSITIONS[version - 1];
	for (const cr of coords) {
		for (const cc of coords) {
			if (
				(cr <= 8 && cc <= 8) ||
				(cr <= 8 && cc >= size - 8) ||
				(cr >= size - 8 && cc <= 8)
			) {
				continue;
			}
			for (let dr = -2; dr <= 2; dr++) {
				for (let dc = -2; dc <= 2; dc++) {
					const dark =
						Math.abs(dr) === 2 || Math.abs(dc) === 2 || (dr === 0 && dc === 0);
					setFunc(cr + dr, cc + dc, dark);
				}
			}
		}
	}

	// Reserve format info areas
	for (let i = 0; i <= 8; i++) {
		if (i !== 6) {
			setFunc(8, i, false);
			setFunc(i, 8, false);
		}
	}
	for (let i = 0; i < 8; i++) {
		setFunc(8, size - 1 - i, false);
	}
	for (let i = 0; i < 7; i++) {
		setFunc(size - 1 - i, 8, false);
	}

	// Reserve version info areas (version >= 7)
	if (version >= 7) {
		for (let i = 0; i < 6; i++) {
			for (let j = 0; j < 3; j++) {
				setFunc(i, size - 11 + j, false);
				setFunc(size - 11 + j, i, false);
			}
		}
	}

	return { size, isFunction, modules };
}

function writeFormatInfo(
	modules: Uint8Array,
	size: number,
	ecLevel: number,
	mask: number,
): void {
	const bits = encodeFormatInfo(ecLevel, mask);
	for (let i = 0; i < 15; i++) {
		const mod = (bits >> i) & 1;
		// Primary copy around top-left finder
		if (i < 6) {
			modules[i * size + 8] = mod;
		} else if (i < 8) {
			modules[(i + 1) * size + 8] = mod;
		} else {
			modules[8 * size + (14 - i)] = mod;
		}
		// Secondary copy around bottom-left and top-right finders
		if (i < 8) {
			modules[8 * size + (size - 1 - i)] = mod;
		} else {
			modules[(size - 15 + i) * size + 8] = mod;
		}
	}
}

function writeVersionInfo(
	modules: Uint8Array,
	size: number,
	version: number,
): void {
	if (version < 7) return;
	const bits = encodeVersionInfo(version);
	for (let i = 0; i < 18; i++) {
		const mod = (bits >> i) & 1;
		const a = Math.floor(i / 3);
		const b = i % 3;
		modules[a * size + (size - 11 + b)] = mod;
		modules[(size - 11 + b) * size + a] = mod;
	}
}

function evaluatePenalty(modules: Uint8Array, size: number): number {
	let penalty = 0;

	// Rule 1: 5+ consecutive same-color modules in row or col
	for (let r = 0; r < size; r++) {
		let runColor = modules[r * size];
		let runLen = 1;
		for (let c = 1; c < size; c++) {
			const val = modules[r * size + c];
			if (val === runColor) {
				runLen++;
			} else {
				if (runLen >= 5) penalty += 3 + (runLen - 5);
				runColor = val;
				runLen = 1;
			}
		}
		if (runLen >= 5) penalty += 3 + (runLen - 5);
	}
	for (let c = 0; c < size; c++) {
		let runColor = modules[c];
		let runLen = 1;
		for (let r = 1; r < size; r++) {
			const val = modules[r * size + c];
			if (val === runColor) {
				runLen++;
			} else {
				if (runLen >= 5) penalty += 3 + (runLen - 5);
				runColor = val;
				runLen = 1;
			}
		}
		if (runLen >= 5) penalty += 3 + (runLen - 5);
	}

	// Rule 2: 2x2 blocks of same color
	for (let r = 0; r < size - 1; r++) {
		for (let c = 0; c < size - 1; c++) {
			const v = modules[r * size + c];
			if (
				v === modules[r * size + c + 1] &&
				v === modules[(r + 1) * size + c] &&
				v === modules[(r + 1) * size + c + 1]
			) {
				penalty += 3;
			}
		}
	}

	// Rule 3: 1:1:3:1:1 patterns (0x5d or 0x5d0 in 11 bits)
	for (let r = 0; r < size; r++) {
		let bits = 0;
		for (let c = 0; c < size; c++) {
			bits = ((bits << 1) | modules[r * size + c]) & 0x7ff;
			if (c >= 10 && (bits === 0x5d || bits === 0x5d0)) {
				penalty += 40;
			}
		}
	}
	for (let c = 0; c < size; c++) {
		let bits = 0;
		for (let r = 0; r < size; r++) {
			bits = ((bits << 1) | modules[r * size + c]) & 0x7ff;
			if (r >= 10 && (bits === 0x5d || bits === 0x5d0)) {
				penalty += 40;
			}
		}
	}

	// Rule 4: dark module ratio deviation from 50%
	let darkCount = 0;
	const total = size * size;
	for (let i = 0; i < total; i++) {
		darkCount += modules[i];
	}
	const percent = (darkCount * 100) / total;
	const prev5 = Math.floor(percent / 5) * 5;
	const next5 = prev5 + 5;
	penalty += Math.min(Math.abs(prev5 - 50) / 5, Math.abs(next5 - 50) / 5) * 10;

	return penalty;
}

// ---------------------------------------------------------------------------
// QR Encoder
// ---------------------------------------------------------------------------

/**
 * Encode a UTF-8 string into a QR code boolean matrix (`true` = dark module)
 * with a 2-module white quiet zone border. Supports Versions 1..20 (ECC Level L).
 */
export function encodeQrMatrix(text: string): boolean[][] {
	const bytes = Buffer.from(text, "utf8");
	const ecLevel = 0; // ECC Level L

	let version = -1;
	let spec: RsSpec | null = null;
	for (let v = 1; v <= MAX_VERSION; v++) {
		const candidate = RS_TABLE[v - 1][ecLevel];
		const capacityBytes = getTotalDataCodewords(candidate);
		const headerBits = 4 + (v <= 9 ? 8 : 16);
		if (headerBits + bytes.length * 8 <= capacityBytes * 8) {
			version = v;
			spec = candidate;
			break;
		}
	}
	if (version === -1 || spec === null) {
		throw new Error(
			`QR input too long (${bytes.length} UTF-8 bytes; max ${getTotalDataCodewords(RS_TABLE[MAX_VERSION - 1][0]) - 3})`,
		);
	}

	const totalDataBytes = getTotalDataCodewords(spec);
	const totalDataBits = totalDataBytes * 8;
	const bits: number[] = [];

	const pushBits = (val: number, len: number): void => {
		for (let i = len - 1; i >= 0; i--) {
			bits.push((val >> i) & 1);
		}
	};

	// Mode 0100 (Byte)
	pushBits(0b0100, 4);
	// Character count
	pushBits(bytes.length, version <= 9 ? 8 : 16);
	// Payload bytes
	for (let i = 0; i < bytes.length; i++) {
		pushBits(bytes[i], 8);
	}
	// Terminator (up to 4 zero bits)
	const termLen = Math.min(4, totalDataBits - bits.length);
	for (let i = 0; i < termLen; i++) bits.push(0);
	// Pad to byte boundary
	while (bits.length % 8 !== 0) bits.push(0);
	// Pad codewords 0xEC, 0x11
	let padToggle = 0;
	while (bits.length < totalDataBits) {
		pushBits(padToggle === 0 ? 0xec : 0x11, 8);
		padToggle ^= 1;
	}

	const dataBytes = new Uint8Array(totalDataBytes);
	for (let i = 0; i < totalDataBytes; i++) {
		let b = 0;
		for (let k = 0; k < 8; k++) {
			b = (b << 1) | bits[i * 8 + k];
		}
		dataBytes[i] = b;
	}

	// Split into RS blocks & compute EC codewords
	const [ecPerBlock, g1Blocks, g1Data, g2Blocks, g2Data] = spec;
	const dataBlocks: Uint8Array[] = [];
	const ecBlocks: Uint8Array[] = [];
	let offset = 0;
	for (let i = 0; i < g1Blocks; i++) {
		const block = dataBytes.slice(offset, offset + g1Data);
		dataBlocks.push(block);
		ecBlocks.push(rsEncode(block, ecPerBlock));
		offset += g1Data;
	}
	for (let i = 0; i < g2Blocks; i++) {
		const block = dataBytes.slice(offset, offset + g2Data);
		dataBlocks.push(block);
		ecBlocks.push(rsEncode(block, ecPerBlock));
		offset += g2Data;
	}

	// Interleave data codewords, then EC codewords
	const interleaved: number[] = [];
	const maxDataLen = Math.max(g1Data, g2Data);
	for (let col = 0; col < maxDataLen; col++) {
		for (const block of dataBlocks) {
			if (col < block.length) interleaved.push(block[col]);
		}
	}
	for (let col = 0; col < ecPerBlock; col++) {
		for (const ec of ecBlocks) {
			interleaved.push(ec[col]);
		}
	}

	// Build matrix & place data bits
	const { size, isFunction, modules: baseModules } = buildFunctionMask(version);
	writeVersionInfo(baseModules, size, version);

	let bitIdx = 0;
	const totalCodewordBits = interleaved.length * 8;
	let upward = true;
	for (let right = size - 1; right >= 1; right -= 2) {
		if (right === 6) right = 5;
		for (let step = 0; step < size; step++) {
			const r = upward ? size - 1 - step : step;
			for (let dx = 0; dx < 2; dx++) {
				const c = right - dx;
				const idx = r * size + c;
				if (isFunction[idx]) continue;
				let bit = 0;
				if (bitIdx < totalCodewordBits) {
					bit = (interleaved[bitIdx >> 3] >> (7 - (bitIdx & 7))) & 1;
					bitIdx++;
				}
				baseModules[idx] = bit;
			}
		}
		upward = !upward;
	}

	// Evaluate all 8 mask patterns and choose lowest penalty
	let bestPenalty = Infinity;
	let bestModules = baseModules;

	for (let mask = 0; mask < 8; mask++) {
		const candidate = baseModules.slice();
		for (let r = 0; r < size; r++) {
			for (let c = 0; c < size; c++) {
				const idx = r * size + c;
				if (!isFunction[idx] && maskBit(mask, r, c)) {
					candidate[idx] ^= 1;
				}
			}
		}
		writeFormatInfo(candidate, size, ecLevel, mask);
		const penalty = evaluatePenalty(candidate, size);
		if (penalty < bestPenalty) {
			bestPenalty = penalty;
			bestModules = candidate;
		}
	}

	// Wrap with 2-module white quiet zone
	const quiet = 2;
	const outSize = size + quiet * 2;
	const matrix: boolean[][] = Array.from({ length: outSize }, () =>
		new Array<boolean>(outSize).fill(false),
	);
	for (let r = 0; r < size; r++) {
		for (let c = 0; c < size; c++) {
			matrix[r + quiet][c + quiet] = bestModules[r * size + c] === 1;
		}
	}
	return matrix;
}

// ---------------------------------------------------------------------------
// QR Decoder
// ---------------------------------------------------------------------------

interface FinderCandidate {
	x: number;
	y: number;
	moduleSize: number;
	count: number;
}

interface Point2D {
	x: number;
	y: number;
}

function rgbaToGrayscale(
	data: Uint8Array,
	width: number,
	height: number,
): Uint8Array {
	const gray = new Uint8Array(width * height);
	for (let i = 0; i < width * height; i++) {
		const p = i * 4;
		const a = data[p + 3];
		if (a < 128) {
			gray[i] = 255;
		} else {
			gray[i] = Math.round(
				0.299 * data[p] + 0.587 * data[p + 1] + 0.114 * data[p + 2],
			);
		}
	}
	return gray;
}

function otsuBinarize(gray: Uint8Array): Uint8Array {
	const hist = new Uint32Array(256);
	for (let i = 0; i < gray.length; i++) {
		hist[gray[i]]++;
	}
	const total = gray.length;
	let sum = 0;
	for (let t = 0; t < 256; t++) sum += t * hist[t];

	let sumB = 0;
	let wB = 0;
	let maxVar = -1;
	let threshold = 127;

	for (let t = 0; t < 256; t++) {
		wB += hist[t];
		if (wB === 0) continue;
		const wF = total - wB;
		if (wF === 0) break;
		sumB += t * hist[t];
		const mB = sumB / wB;
		const mF = (sum - sumB) / wF;
		const between = wB * wF * (mB - mF) * (mB - mF);
		if (between > maxVar) {
			maxVar = between;
			threshold = t;
		}
	}

	const bin = new Uint8Array(gray.length);
	for (let i = 0; i < gray.length; i++) {
		bin[i] = gray[i] <= threshold ? 1 : 0;
	}
	return bin;
}

function adaptiveBinarize(
	gray: Uint8Array,
	width: number,
	height: number,
): Uint8Array {
	const integral = new Float64Array((width + 1) * (height + 1));
	for (let y = 0; y < height; y++) {
		let rowSum = 0;
		for (let x = 0; x < width; x++) {
			rowSum += gray[y * width + x];
			integral[(y + 1) * (width + 1) + (x + 1)] =
				integral[y * (width + 1) + (x + 1)] + rowSum;
		}
	}

	const radius = Math.max(8, Math.floor(Math.min(width, height) / 16));
	const bin = new Uint8Array(width * height);
	for (let y = 0; y < height; y++) {
		const y0 = Math.max(0, y - radius);
		const y1 = Math.min(height - 1, y + radius);
		for (let x = 0; x < width; x++) {
			const x0 = Math.max(0, x - radius);
			const x1 = Math.min(width - 1, x + radius);
			const area = (y1 - y0 + 1) * (x1 - x0 + 1);
			const sum =
				integral[(y1 + 1) * (width + 1) + (x1 + 1)] -
				integral[y0 * (width + 1) + (x1 + 1)] -
				integral[(y1 + 1) * (width + 1) + x0] +
				integral[y0 * (width + 1) + x0];
			const mean = sum / area;
			bin[y * width + x] = gray[y * width + x] < mean - 6 ? 1 : 0;
		}
	}
	return bin;
}

function checkFinderRatio(counts: readonly number[]): boolean {
	const total = counts[0] + counts[1] + counts[2] + counts[3] + counts[4];
	if (total < 7) return false;
	const mod = total / 7;
	const maxVar = mod * 0.55;
	return (
		Math.abs(counts[0] - mod) < maxVar &&
		Math.abs(counts[1] - mod) < maxVar &&
		Math.abs(counts[2] - 3 * mod) < 3 * maxVar &&
		Math.abs(counts[3] - mod) < maxVar &&
		Math.abs(counts[4] - mod) < maxVar
	);
}

function crossCheckVertical(
	bin: Uint8Array,
	width: number,
	height: number,
	cx: number,
	startY: number,
	maxCount: number,
	expectedTotal: number,
): number | null {
	const counts = [0, 0, 0, 0, 0];
	let y = startY;
	while (y >= 0 && bin[y * width + cx] === 1) {
		counts[2]++;
		y--;
	}
	if (y < 0) return null;
	while (y >= 0 && bin[y * width + cx] === 0 && counts[1] <= maxCount) {
		counts[1]++;
		y--;
	}
	if (y < 0 || counts[1] > maxCount) return null;
	while (y >= 0 && bin[y * width + cx] === 1 && counts[0] <= maxCount) {
		counts[0]++;
		y--;
	}
	if (counts[0] > maxCount) return null;

	y = startY + 1;
	while (y < height && bin[y * width + cx] === 1) {
		counts[2]++;
		y++;
	}
	if (y >= height) return null;
	while (y < height && bin[y * width + cx] === 0 && counts[3] <= maxCount) {
		counts[3]++;
		y++;
	}
	if (y >= height || counts[3] > maxCount) return null;
	while (y < height && bin[y * width + cx] === 1 && counts[4] <= maxCount) {
		counts[4]++;
		y++;
	}
	if (counts[4] > maxCount) return null;

	const total = counts[0] + counts[1] + counts[2] + counts[3] + counts[4];
	if (5 * Math.abs(total - expectedTotal) >= 2 * expectedTotal) return null;
	if (!checkFinderRatio(counts)) return null;
	return y - counts[4] - counts[3] - counts[2] / 2;
}

function crossCheckHorizontal(
	bin: Uint8Array,
	width: number,
	cx: number,
	cy: number,
	maxCount: number,
	expectedTotal: number,
): number | null {
	const counts = [0, 0, 0, 0, 0];
	let x = cx;
	while (x >= 0 && bin[cy * width + x] === 1) {
		counts[2]++;
		x--;
	}
	if (x < 0) return null;
	while (x >= 0 && bin[cy * width + x] === 0 && counts[1] <= maxCount) {
		counts[1]++;
		x--;
	}
	if (x < 0 || counts[1] > maxCount) return null;
	while (x >= 0 && bin[cy * width + x] === 1 && counts[0] <= maxCount) {
		counts[0]++;
		x--;
	}
	if (counts[0] > maxCount) return null;

	x = cx + 1;
	while (x < width && bin[cy * width + x] === 1) {
		counts[2]++;
		x++;
	}
	if (x >= width) return null;
	while (x < width && bin[cy * width + x] === 0 && counts[3] <= maxCount) {
		counts[3]++;
		x++;
	}
	if (x >= width || counts[3] > maxCount) return null;
	while (x < width && bin[cy * width + x] === 1 && counts[4] <= maxCount) {
		counts[4]++;
		x++;
	}
	if (counts[4] > maxCount) return null;

	const total = counts[0] + counts[1] + counts[2] + counts[3] + counts[4];
	if (5 * Math.abs(total - expectedTotal) >= 2 * expectedTotal) return null;
	if (!checkFinderRatio(counts)) return null;
	return x - counts[4] - counts[3] - counts[2] / 2;
}

function findFinderPatterns(
	bin: Uint8Array,
	width: number,
	height: number,
): FinderCandidate[] {
	const candidates: FinderCandidate[] = [];
	const rowStep = Math.max(1, Math.floor(height / 200));

	for (let y = 0; y < height; y += rowStep) {
		const counts = [0, 0, 0, 0, 0];
		let state = 0;

		for (let x = 0; x < width; x++) {
			const black = bin[y * width + x] === 1;
			if (black) {
				if ((state & 1) === 1) state++;
				counts[state]++;
			} else {
				if (state === 0 && counts[0] === 0) {
					continue;
				}
				if ((state & 1) === 0) {
					if (state === 4) {
						if (checkFinderRatio(counts)) {
							const total =
								counts[0] + counts[1] + counts[2] + counts[3] + counts[4];
							const mod = total / 7;
							const cx = Math.round(x - counts[4] - counts[3] - counts[2] / 2);
							const cy = crossCheckVertical(
								bin,
								width,
								height,
								cx,
								y,
								counts[2],
								total,
							);
							if (cy !== null) {
								const refinedX = crossCheckHorizontal(
									bin,
									width,
									cx,
									Math.round(cy),
									counts[2],
									total,
								);
								if (refinedX !== null) {
									let merged = false;
									for (const cand of candidates) {
										if (
											Math.abs(cand.x - refinedX) < mod * 2 &&
											Math.abs(cand.y - cy) < mod * 2 &&
											Math.abs(cand.moduleSize - mod) <= Math.max(1, mod * 0.5)
										) {
											cand.x =
												(cand.x * cand.count + refinedX) / (cand.count + 1);
											cand.y = (cand.y * cand.count + cy) / (cand.count + 1);
											cand.moduleSize =
												(cand.moduleSize * cand.count + mod) / (cand.count + 1);
											cand.count++;
											merged = true;
											break;
										}
									}
									if (!merged) {
										candidates.push({
											x: refinedX,
											y: cy,
											moduleSize: mod,
											count: 1,
										});
									}
								}
							}
							counts[0] = counts[2];
							counts[1] = counts[3];
							counts[2] = counts[4];
							counts[3] = 1;
							counts[4] = 0;
							state = 3;
						} else {
							counts[0] = counts[2];
							counts[1] = counts[3];
							counts[2] = counts[4];
							counts[3] = 1;
							counts[4] = 0;
							state = 3;
						}
					} else {
						state++;
						counts[state]++;
					}
				} else {
					counts[state]++;
				}
			}
		}
	}

	candidates.sort((a, b) => b.count - a.count);
	return candidates;
}

function orderFinderPatterns(
	a: FinderCandidate,
	b: FinderCandidate,
	c: FinderCandidate,
): { tl: FinderCandidate; tr: FinderCandidate; bl: FinderCandidate } {
	const dist = (p: Point2D, q: Point2D): number =>
		Math.hypot(p.x - q.x, p.y - q.y);
	const dAB = dist(a, b);
	const dAC = dist(a, c);
	const dBC = dist(b, c);

	let tl: FinderCandidate;
	let p1: FinderCandidate;
	let p2: FinderCandidate;
	if (dBC >= dAB && dBC >= dAC) {
		tl = a;
		p1 = b;
		p2 = c;
	} else if (dAC >= dAB && dAC >= dBC) {
		tl = b;
		p1 = a;
		p2 = c;
	} else {
		tl = c;
		p1 = a;
		p2 = b;
	}

	// Cross product (p1 - tl) x (p2 - tl): positive means p1=TR, p2=BL
	const cross = (p1.x - tl.x) * (p2.y - tl.y) - (p1.y - tl.y) * (p2.x - tl.x);
	if (cross < 0) {
		return { tl, tr: p2, bl: p1 };
	}
	return { tl, tr: p1, bl: p2 };
}

function findAlignmentPattern(
	bin: Uint8Array,
	width: number,
	height: number,
	estX: number,
	estY: number,
	modSize: number,
): Point2D | null {
	const radius = Math.max(4, Math.round(modSize * 5));
	const x0 = Math.max(0, Math.round(estX - radius));
	const x1 = Math.min(width - 1, Math.round(estX + radius));
	const y0 = Math.max(0, Math.round(estY - radius));
	const y1 = Math.min(height - 1, Math.round(estY + radius));

	const check111 = (c0: number, c1: number, c2: number): boolean => {
		const tot = c0 + c1 + c2;
		if (tot < 3) return false;
		const m = tot / 3;
		return (
			Math.abs(c0 - m) < m * 0.6 &&
			Math.abs(c1 - m) < m * 0.6 &&
			Math.abs(c2 - m) < m * 0.6
		);
	};

	for (let y = y0; y <= y1; y++) {
		const counts = [0, 0, 0];
		let state = 0;
		for (let x = x0; x <= x1; x++) {
			const black = bin[y * width + x] === 1;
			if (!black) {
				if (state === 1) {
					state = 2;
					counts[2] = 1;
				} else {
					counts[state]++;
				}
			} else {
				if (state === 0) {
					if (counts[0] > 0) {
						state = 1;
						counts[1] = 1;
					}
				} else if (state === 1) {
					counts[1]++;
				} else {
					if (
						check111(counts[0], counts[1], counts[2]) &&
						Math.abs(counts[1] - modSize) < Math.max(1.5, modSize * 0.65)
					) {
						const cx = Math.round(x - counts[2] - counts[1] / 2);
						let v0 = 0;
						let v1 = 0;
						let v2 = 0;
						let yy = y;
						while (yy >= y0 && bin[yy * width + cx] === 1) {
							v1++;
							yy--;
						}
						while (yy >= y0 && bin[yy * width + cx] === 0) {
							v0++;
							yy--;
						}
						yy = y + 1;
						while (yy <= y1 && bin[yy * width + cx] === 1) {
							v1++;
							yy++;
						}
						while (yy <= y1 && bin[yy * width + cx] === 0) {
							v2++;
							yy++;
						}
						if (
							check111(v0, v1, v2) &&
							Math.abs(v1 - modSize) < Math.max(1.5, modSize * 0.65)
						) {
							const cy = yy - v2 - v1 / 2;
							return { x: cx, y: cy };
						}
					}
					counts[0] = counts[2];
					counts[1] = 1;
					counts[2] = 0;
					state = 1;
				}
			}
		}
	}
	return null;
}

/** Solve 8x8 linear system Ax = b via Gaussian elimination for homography. */
function computeHomography(
	src: readonly [Point2D, Point2D, Point2D, Point2D],
	dst: readonly [Point2D, Point2D, Point2D, Point2D],
): number[] | null {
	const A: number[][] = [];
	const B: number[] = [];
	for (let i = 0; i < 4; i++) {
		const { x, y } = src[i];
		const { x: u, y: v } = dst[i];
		A.push([x, y, 1, 0, 0, 0, -u * x, -u * y]);
		B.push(u);
		A.push([0, 0, 0, x, y, 1, -v * x, -v * y]);
		B.push(v);
	}

	for (let col = 0; col < 8; col++) {
		let maxRow = col;
		for (let row = col + 1; row < 8; row++) {
			if (Math.abs(A[row][col]) > Math.abs(A[maxRow][col])) {
				maxRow = row;
			}
		}
		if (Math.abs(A[maxRow][col]) < 1e-9) return null;
		[A[col], A[maxRow]] = [A[maxRow], A[col]];
		[B[col], B[maxRow]] = [B[maxRow], B[col]];

		const pivot = A[col][col];
		for (let j = col; j < 8; j++) A[col][j] /= pivot;
		B[col] /= pivot;

		for (let row = 0; row < 8; row++) {
			if (row === col) continue;
			const factor = A[row][col];
			for (let j = col; j < 8; j++) A[row][j] -= factor * A[col][j];
			B[row] -= factor * B[col];
		}
	}

	return [...B, 1];
}

function sampleGrid(
	bin: Uint8Array,
	width: number,
	height: number,
	dimension: number,
	tl: Point2D,
	tr: Point2D,
	bl: Point2D,
	brAlign: Point2D | null,
): Uint8Array | null {
	const grid = new Uint8Array(dimension * dimension);
	const span = dimension - 7;

	let h: number[] | null = null;
	if (brAlign !== null && dimension >= 25) {
		const alignCoord = dimension - 6.5;
		h = computeHomography(
			[
				{ x: 3.5, y: 3.5 },
				{ x: dimension - 3.5, y: 3.5 },
				{ x: 3.5, y: dimension - 3.5 },
				{ x: alignCoord, y: alignCoord },
			],
			[tl, tr, bl, brAlign],
		);
	}

	if (h !== null) {
		const h0 = h[0];
		const h1 = h[1];
		const h2 = h[2];
		const h3 = h[3];
		const h4 = h[4];
		const h5 = h[5];
		const h6 = h[6];
		const h7 = h[7];
		const h8 = h[8];
		for (let r = 0; r < dimension; r++) {
			const my = r + 0.5;
			for (let c = 0; c < dimension; c++) {
				const mx = c + 0.5;
				const d = h6 * mx + h7 * my + h8;
				if (Math.abs(d) < 1e-9) {
					return null;
				}
				const ix = Math.round((h0 * mx + h1 * my + h2) / d);
				const iy = Math.round((h3 * mx + h4 * my + h5) / d);
				if (
					!Number.isFinite(ix) ||
					!Number.isFinite(iy) ||
					ix < 0 ||
					ix >= width ||
					iy < 0 ||
					iy >= height
				) {
					return null;
				}
				grid[r * dimension + c] = bin[iy * width + ix];
			}
		}
		return grid;
	}

	const dxU = tr.x - tl.x;
	const dyU = tr.y - tl.y;
	const dxV = bl.x - tl.x;
	const dyV = bl.y - tl.y;
	for (let r = 0; r < dimension; r++) {
		const v = (r + 0.5 - 3.5) / span;
		const baseX = tl.x + v * dxV;
		const baseY = tl.y + v * dyV;
		for (let c = 0; c < dimension; c++) {
			const u = (c + 0.5 - 3.5) / span;
			const ix = Math.round(baseX + u * dxU);
			const iy = Math.round(baseY + u * dyU);
			if (
				!Number.isFinite(ix) ||
				!Number.isFinite(iy) ||
				ix < 0 ||
				ix >= width ||
				iy < 0 ||
				iy >= height
			) {
				return null;
			}
			grid[r * dimension + c] = bin[iy * width + ix];
		}
	}
	return grid;
}

function decodeSegments(dataBytes: Uint8Array, version: number): string | null {
	let bitPos = 0;
	const totalBits = dataBytes.length * 8;

	const readBits = (n: number): number | null => {
		if (bitPos + n > totalBits) return null;
		let val = 0;
		for (let i = 0; i < n; i++) {
			const byteIdx = bitPos >> 3;
			const bitIdx = 7 - (bitPos & 7);
			val = (val << 1) | ((dataBytes[byteIdx] >> bitIdx) & 1);
			bitPos++;
		}
		return val;
	};

	const charCountBits = (mode: number): number => {
		if (mode === 1) return version <= 9 ? 10 : 12; // Numeric
		if (mode === 2) return version <= 9 ? 9 : 11; // Alphanumeric
		if (mode === 4) return version <= 9 ? 8 : 16; // Byte
		return 0;
	};

	const chunks: string[] = [];
	const byteAccum: number[] = [];
	const flushBytes = (): void => {
		if (byteAccum.length > 0) {
			chunks.push(Buffer.from(byteAccum).toString("utf8"));
			byteAccum.length = 0;
		}
	};

	while (bitPos + 4 <= totalBits) {
		const mode = readBits(4);
		if (mode === null || mode === 0) break;

		if (mode === 7) {
			// ECI mode
			const first = readBits(8);
			if (first === null) return null;
			if ((first & 0x80) === 0) {
				// 1-byte ECI
			} else if ((first & 0xc0) === 0x80) {
				if (readBits(8) === null) return null;
			} else {
				if (readBits(16) === null) return null;
			}
			continue;
		}

		const countLen = charCountBits(mode);
		if (countLen === 0) return null;
		const count = readBits(countLen);
		if (count === null) return null;

		if (mode === 1) {
			flushBytes();
			let rem = count;
			while (rem >= 3) {
				const v = readBits(10);
				if (v === null || v >= 1000) return null;
				chunks.push(v.toString().padStart(3, "0"));
				rem -= 3;
			}
			if (rem === 2) {
				const v = readBits(7);
				if (v === null || v >= 100) return null;
				chunks.push(v.toString().padStart(2, "0"));
			} else if (rem === 1) {
				const v = readBits(4);
				if (v === null || v >= 10) return null;
				chunks.push(v.toString());
			}
		} else if (mode === 2) {
			flushBytes();
			let rem = count;
			while (rem >= 2) {
				const v = readBits(11);
				if (v === null) return null;
				const c1 = Math.floor(v / 45);
				const c2 = v % 45;
				if (c1 >= ALPHANUMERIC_CHARS.length) return null;
				chunks.push(ALPHANUMERIC_CHARS[c1] + ALPHANUMERIC_CHARS[c2]);
				rem -= 2;
			}
			if (rem === 1) {
				const v = readBits(6);
				if (v === null || v >= ALPHANUMERIC_CHARS.length) return null;
				chunks.push(ALPHANUMERIC_CHARS[v]);
			}
		} else if (mode === 4) {
			for (let i = 0; i < count; i++) {
				const b = readBits(8);
				if (b === null) return null;
				byteAccum.push(b);
			}
		}
	}

	flushBytes();
	return chunks.join("");
}

function decodeSampledGrid(grid: Uint8Array, version: number): string | null {
	const size = version * 4 + 17;

	// Read primary format info (around TL finder)
	let rawFmt1 = 0;
	for (let i = 0; i < 15; i++) {
		let bit: number;
		if (i < 6) bit = grid[i * size + 8];
		else if (i < 8) bit = grid[(i + 1) * size + 8];
		else bit = grid[8 * size + (14 - i)];
		rawFmt1 |= bit << i;
	}

	// Read secondary format info (around TR and BL finders)
	let rawFmt2 = 0;
	for (let i = 0; i < 15; i++) {
		let bit: number;
		if (i < 8) bit = grid[8 * size + (size - 1 - i)];
		else bit = grid[(size - 15 + i) * size + 8];
		rawFmt2 |= bit << i;
	}

	const fmt = decodeFormatInfo(rawFmt1) ?? decodeFormatInfo(rawFmt2);
	if (fmt === null) return null;

	// If version >= 7, verify version from version info if readable
	let actualVersion = version;
	if (version >= 7) {
		let rawVer1 = 0;
		let rawVer2 = 0;
		for (let i = 0; i < 18; i++) {
			const a = Math.floor(i / 3);
			const b = i % 3;
			rawVer1 |= grid[a * size + (size - 11 + b)] << i;
			rawVer2 |= grid[(size - 11 + b) * size + a] << i;
		}
		const vDecoded = decodeVersionInfo(rawVer1) ?? decodeVersionInfo(rawVer2);
		if (vDecoded !== null && vDecoded !== version) {
			return null;
		}
		if (vDecoded !== null) actualVersion = vDecoded;
	}

	const { isFunction } = buildFunctionMask(actualVersion);

	// Unmask & read codewords in zig-zag order
	const codewords: number[] = [];
	let currentByte = 0;
	let bitCount = 0;
	let upward = true;

	for (let right = size - 1; right >= 1; right -= 2) {
		if (right === 6) right = 5;
		for (let step = 0; step < size; step++) {
			const r = upward ? size - 1 - step : step;
			for (let dx = 0; dx < 2; dx++) {
				const c = right - dx;
				const idx = r * size + c;
				if (isFunction[idx]) continue;
				const bit = grid[idx] ^ (maskBit(fmt.mask, r, c) ? 1 : 0);
				currentByte = (currentByte << 1) | bit;
				bitCount++;
				if (bitCount === 8) {
					codewords.push(currentByte);
					currentByte = 0;
					bitCount = 0;
				}
			}
		}
		upward = !upward;
	}

	const spec = RS_TABLE[actualVersion - 1][fmt.ecLevel];
	const [ecPerBlock, g1Blocks, g1Data, g2Blocks, g2Data] = spec;
	const totalDataBytes = getTotalDataCodewords(spec);
	const totalBlocks = g1Blocks + g2Blocks;
	const expectedTotalCodewords = totalDataBytes + totalBlocks * ecPerBlock;
	if (codewords.length < expectedTotalCodewords) return null;

	// De-interleave into blocks
	const blocks: Uint8Array[] = [];
	for (let i = 0; i < g1Blocks; i++) {
		blocks.push(new Uint8Array(g1Data + ecPerBlock));
	}
	for (let i = 0; i < g2Blocks; i++) {
		blocks.push(new Uint8Array(g2Data + ecPerBlock));
	}

	let cwIdx = 0;
	const maxDataLen = Math.max(g1Data, g2Data);
	for (let col = 0; col < maxDataLen; col++) {
		for (let b = 0; b < totalBlocks; b++) {
			const dataLen = b < g1Blocks ? g1Data : g2Data;
			if (col < dataLen) {
				blocks[b][col] = codewords[cwIdx++];
			}
		}
	}
	for (let col = 0; col < ecPerBlock; col++) {
		for (let b = 0; b < totalBlocks; b++) {
			const dataLen = b < g1Blocks ? g1Data : g2Data;
			blocks[b][dataLen + col] = codewords[cwIdx++];
		}
	}

	// Reed-Solomon error correction per block
	const decodedData = new Uint8Array(totalDataBytes);
	let outOffset = 0;
	for (const block of blocks) {
		const corrected = rsDecode(block, ecPerBlock);
		if (corrected === null) return null;
		decodedData.set(corrected, outOffset);
		outOffset += corrected.length;
	}

	return decodeSegments(decodedData, actualVersion);
}

function tryDecodeWithBinary(
	bin: Uint8Array,
	width: number,
	height: number,
): string | null {
	const finders = findFinderPatterns(bin, width, height);
	if (finders.length < 3) return null;

	const limit = Math.min(finders.length, 6);
	for (let i = 0; i < limit; i++) {
		for (let j = i + 1; j < limit; j++) {
			for (let k = j + 1; k < limit; k++) {
				const { tl, tr, bl } = orderFinderPatterns(
					finders[i],
					finders[j],
					finders[k],
				);
				const modSize = (tl.moduleSize + tr.moduleSize + bl.moduleSize) / 3;
				if (modSize <= 0) continue;

				const dTop = Math.hypot(tr.x - tl.x, tr.y - tl.y);
				const dLeft = Math.hypot(bl.x - tl.x, bl.y - tl.y);
				const estDim = Math.round((dTop + dLeft) / 2 / modSize) + 7;
				const baseVersion = Math.round((estDim - 17) / 4);

				for (const dv of [0, -1, 1]) {
					const version = baseVersion + dv;
					if (version < 1 || version > MAX_VERSION) continue;
					const dimension = version * 4 + 17;

					let brAlign: Point2D | null = null;
					if (version >= 2) {
						const ratio = (dimension - 6.5 - 3.5) / (dimension - 7);
						const estAx = tl.x + ratio * (tr.x - tl.x + bl.x - tl.x);
						const estAy = tl.y + ratio * (tr.y - tl.y + bl.y - tl.y);
						brAlign = findAlignmentPattern(
							bin,
							width,
							height,
							estAx,
							estAy,
							modSize,
						);
					}

					const grid = sampleGrid(
						bin,
						width,
						height,
						dimension,
						tl,
						tr,
						bl,
						brAlign,
					);
					if (grid !== null) {
						const result = decodeSampledGrid(grid, version);
						if (result !== null) return result;
					}
					if (brAlign !== null) {
						const affineGrid = sampleGrid(
							bin,
							width,
							height,
							dimension,
							tl,
							tr,
							bl,
							null,
						);
						if (affineGrid !== null) {
							const result = decodeSampledGrid(affineGrid, version);
							if (result !== null) return result;
						}
					}
				}
			}
		}
	}

	return null;
}

/**
 * Decode a QR code from an RGBA pixel buffer.
 * Returns the decoded UTF-8 string, or `null` if no valid QR code is found.
 */
export function decodeQrRgba(
	data: Uint8Array,
	width: number,
	height: number,
): string | null {
	if (width < 21 || height < 21 || data.length < width * height * 4) {
		return null;
	}

	const gray = rgbaToGrayscale(data, width, height);

	// 1. Try Otsu global threshold
	const otsu = otsuBinarize(gray);
	const resOtsu = tryDecodeWithBinary(otsu, width, height);
	if (resOtsu !== null) return resOtsu;

	// 2. Fallback to adaptive local threshold
	const adaptive = adaptiveBinarize(gray, width, height);
	return tryDecodeWithBinary(adaptive, width, height);
}
