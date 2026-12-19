/**
 * Credits: The OpenUwU Project
 * Author:  @bre4d777 and collaborators
 * Project: Assistant Chawn
 * github.com/openUwU/assistant-chawn
 */

import type { SupportedLocale } from "../../db/users.js";
import { slashCommand, stringOption } from "../../discord/builders.js";
import type { Command } from "../../discord/client.js";
import { MessageFlags } from "../../discord/types.js";
import { resolveLocale, t } from "../../lib/i18n.js";
import { editReply, getStringOption } from "../../lib/interactions.js";
import { errorContainer } from "../../utils/components.js";

type Token =
	| { type: "number"; value: number }
	| { type: "ident"; value: string }
	| { type: "op"; value: "+" | "-" | "*" | "/" | "%" | "^" }
	| { type: "lparen" }
	| { type: "rparen" }
	| { type: "comma" };

const CONSTANTS: Record<string, number> = {
	pi: Math.PI,
	e: Math.E,
	tau: Math.PI * 2,
};

const FUNCTIONS: Record<string, { minArgs: number; maxArgs: number }> = {
	sqrt: { minArgs: 1, maxArgs: 1 },
	abs: { minArgs: 1, maxArgs: 1 },
	sin: { minArgs: 1, maxArgs: 1 },
	cos: { minArgs: 1, maxArgs: 1 },
	tan: { minArgs: 1, maxArgs: 1 },
	log: { minArgs: 1, maxArgs: 1 },
	ln: { minArgs: 1, maxArgs: 1 },
	floor: { minArgs: 1, maxArgs: 1 },
	ceil: { minArgs: 1, maxArgs: 1 },
	round: { minArgs: 1, maxArgs: 1 },
	min: { minArgs: 1, maxArgs: Infinity },
	max: { minArgs: 1, maxArgs: Infinity },
	pow: { minArgs: 2, maxArgs: 2 },
};

function isDigit(ch: string): boolean {
	return ch >= "0" && ch <= "9";
}

function isIdentStart(ch: string): boolean {
	return (ch >= "a" && ch <= "z") || (ch >= "A" && ch <= "Z") || ch === "_";
}

function isIdentPart(ch: string): boolean {
	return isIdentStart(ch) || isDigit(ch);
}

function tokenize(input: string, locale: SupportedLocale = "en"): Token[] {
	const tokens: Token[] = [];
	let i = 0;

	while (i < input.length) {
		const ch = input[i]!;

		if (ch === " " || ch === "\t" || ch === "\n" || ch === "\r") {
			i++;
			continue;
		}

		if (
			isDigit(ch) ||
			(ch === "." && i + 1 < input.length && isDigit(input[i + 1]!))
		) {
			const start = i;
			let hasDot = false;

			while (i < input.length) {
				const c = input[i]!;
				if (isDigit(c)) {
					i++;
				} else if (c === "." && !hasDot) {
					hasDot = true;
					i++;
				} else {
					break;
				}
			}

			// Optional scientific notation only if followed by digits (so `2e` stays `2 * e`)
			if (i < input.length && (input[i] === "e" || input[i] === "E")) {
				let expIdx = i + 1;
				if (
					expIdx < input.length &&
					(input[expIdx] === "+" || input[expIdx] === "-")
				) {
					expIdx++;
				}
				if (expIdx < input.length && isDigit(input[expIdx]!)) {
					i = expIdx;
					while (i < input.length && isDigit(input[i]!)) {
						i++;
					}
				}
			}

			const raw = input.slice(start, i);
			const num = Number(raw);
			if (!Number.isFinite(num)) {
				throw new Error(
					t(locale, "utility.calc.errors.invalidNumber", { raw }),
				);
			}
			tokens.push({ type: "number", value: num });
			continue;
		}

		if (isIdentStart(ch)) {
			const start = i;
			i++;
			while (i < input.length && isIdentPart(input[i]!)) {
				i++;
			}
			tokens.push({
				type: "ident",
				value: input.slice(start, i).toLowerCase(),
			});
			continue;
		}

		if (
			ch === "+" ||
			ch === "-" ||
			ch === "*" ||
			ch === "/" ||
			ch === "%" ||
			ch === "^"
		) {
			tokens.push({ type: "op", value: ch });
			i++;
			continue;
		}

		if (ch === "(") {
			tokens.push({ type: "lparen" });
			i++;
			continue;
		}

		if (ch === ")") {
			tokens.push({ type: "rparen" });
			i++;
			continue;
		}

		if (ch === ",") {
			tokens.push({ type: "comma" });
			i++;
			continue;
		}

		throw new Error(
			t(locale, "utility.calc.errors.unexpectedChar", { ch, pos: i + 1 }),
		);
	}

	return tokens;
}

function applyFunction(
	name: string,
	args: number[],
	locale: SupportedLocale = "en",
): number {
	switch (name) {
		case "sqrt":
			return Math.sqrt(args[0]!);
		case "abs":
			return Math.abs(args[0]!);
		case "sin":
			return Math.sin(args[0]!);
		case "cos":
			return Math.cos(args[0]!);
		case "tan":
			return Math.tan(args[0]!);
		case "log":
			return Math.log10(args[0]!);
		case "ln":
			return Math.log(args[0]!);
		case "floor":
			return Math.floor(args[0]!);
		case "ceil":
			return Math.ceil(args[0]!);
		case "round":
			return Math.round(args[0]!);
		case "min":
			return Math.min(...args);
		case "max":
			return Math.max(...args);
		case "pow":
			return Math.pow(args[0]!, args[1]!);
		default:
			throw new Error(
				t(locale, "utility.calc.errors.unknownFunction", { name }),
			);
	}
}

const MAX_PARSE_DEPTH = 64;

class Parser {
	private pos = 0;
	private depth = 0;

	constructor(
		private readonly tokens: Token[],
		private readonly locale: SupportedLocale = "en",
	) {}

	private enterDepth(): void {
		if (++this.depth > MAX_PARSE_DEPTH) {
			throw new Error(t(this.locale, "utility.calc.errors.tooDeep"));
		}
	}

	private exitDepth(): void {
		this.depth--;
	}

	private peek(): Token | undefined {
		return this.tokens[this.pos];
	}

	private consume(): Token | undefined {
		const tok = this.tokens[this.pos];
		if (tok) this.pos++;
		return tok;
	}

	parse(): number {
		if (this.tokens.length === 0) {
			throw new Error(t(this.locale, "utility.calc.errors.emptyExpression"));
		}
		const result = this.parseExpr();
		if (this.pos < this.tokens.length) {
			throw new Error(t(this.locale, "utility.calc.errors.unexpectedToken"));
		}
		if (!Number.isFinite(result)) {
			throw new Error(t(this.locale, "utility.calc.errors.notFinite"));
		}
		return Object.is(result, -0) ? 0 : result;
	}

	private parseExpr(): number {
		let left = this.parseTerm();
		while (true) {
			const tok = this.peek();
			if (tok?.type === "op" && (tok.value === "+" || tok.value === "-")) {
				this.consume();
				const right = this.parseTerm();
				left = tok.value === "+" ? left + right : left - right;
			} else {
				break;
			}
		}
		return left;
	}

	private parseTerm(): number {
		let left = this.parseUnary();
		while (true) {
			const tok = this.peek();
			if (
				tok?.type === "op" &&
				(tok.value === "*" || tok.value === "/" || tok.value === "%")
			) {
				this.consume();
				const right = this.parseUnary();
				if (tok.value === "*") {
					left = left * right;
				} else if (tok.value === "/") {
					if (right === 0) {
						throw new Error(
							t(this.locale, "utility.calc.errors.divisionByZero"),
						);
					}
					left = left / right;
				} else {
					if (right === 0) {
						throw new Error(t(this.locale, "utility.calc.errors.moduloByZero"));
					}
					left = left % right;
				}
			} else if (tok?.type === "lparen" || tok?.type === "ident") {
				// Implicit multiplication: e.g. 2(3+4), 2pi, (1+2)(3+4)
				const right = this.parseUnary();
				left = left * right;
			} else {
				break;
			}
		}
		return left;
	}

	private parseUnary(): number {
		const tok = this.peek();
		if (tok?.type === "op" && (tok.value === "+" || tok.value === "-")) {
			this.consume();
			this.enterDepth();
			try {
				const val = this.parseUnary();
				return tok.value === "-" ? -val : val;
			} finally {
				this.exitDepth();
			}
		}
		return this.parsePower();
	}

	private parsePower(): number {
		const base = this.parsePrimary();
		const tok = this.peek();
		if (tok?.type === "op" && tok.value === "^") {
			this.consume();
			this.enterDepth();
			try {
				const exp = this.parseUnary();
				return Math.pow(base, exp);
			} finally {
				this.exitDepth();
			}
		}
		return base;
	}

	private parsePrimary(): number {
		const tok = this.peek();
		if (!tok) {
			throw new Error(t(this.locale, "utility.calc.errors.unexpectedEnd"));
		}

		if (tok.type === "number") {
			this.consume();
			return tok.value;
		}

		if (tok.type === "ident") {
			this.consume();
			const name = tok.value;

			if (this.peek()?.type === "lparen") {
				const spec = FUNCTIONS[name];
				if (!spec) {
					throw new Error(
						t(this.locale, "utility.calc.errors.unknownFunction", { name }),
					);
				}
				this.consume();
				const args: number[] = [];
				if (this.peek()?.type === "rparen") {
					throw new Error(
						t(this.locale, "utility.calc.errors.minOneArg", { name }),
					);
				}
				while (true) {
					this.enterDepth();
					try {
						args.push(this.parseExpr());
					} finally {
						this.exitDepth();
					}
					if (this.peek()?.type === "comma") {
						this.consume();
						continue;
					}
					break;
				}
				if (this.peek()?.type !== "rparen") {
					throw new Error(
						t(this.locale, "utility.calc.errors.expectedParen", { name }),
					);
				}
				this.consume();

				if (args.length < spec.minArgs || args.length > spec.maxArgs) {
					const expected =
						spec.minArgs === spec.maxArgs
							? `${spec.minArgs}`
							: `${spec.minArgs}+`;
					throw new Error(
						t(this.locale, "utility.calc.errors.argCount", {
							name,
							expected,
							got: args.length,
						}),
					);
				}

				const result = applyFunction(name, args, this.locale);
				if (!Number.isFinite(result)) {
					throw new Error(
						t(this.locale, "utility.calc.errors.nonFiniteFunc", { name }),
					);
				}
				return result;
			}

			if (Object.prototype.hasOwnProperty.call(CONSTANTS, name)) {
				return CONSTANTS[name]!;
			}

			if (Object.prototype.hasOwnProperty.call(FUNCTIONS, name)) {
				throw new Error(
					t(this.locale, "utility.calc.errors.missingParens", { name }),
				);
			}

			throw new Error(
				t(this.locale, "utility.calc.errors.unknownIdent", { name }),
			);
		}

		if (tok.type === "lparen") {
			this.consume();
			if (this.peek()?.type === "rparen") {
				throw new Error(t(this.locale, "utility.calc.errors.emptyParens"));
			}
			this.enterDepth();
			let val: number;
			try {
				val = this.parseExpr();
			} finally {
				this.exitDepth();
			}
			if (this.peek()?.type !== "rparen") {
				throw new Error(
					t(this.locale, "utility.calc.errors.missingClosingParen"),
				);
			}
			this.consume();
			return val;
		}

		throw new Error(t(this.locale, "utility.calc.errors.invalidSyntax"));
	}
}

export function evaluateExpression(
	expression: string,
	locale: SupportedLocale = "en",
): number {
	const tokens = tokenize(expression, locale);
	return new Parser(tokens, locale).parse();
}

function formatResult(value: number): string {
	const normalized = Number(value.toPrecision(15));
	return String(Object.is(normalized, -0) ? 0 : normalized);
}

const command: Command = {
	data: slashCommand(["utility", "calc"], "Evaluate a math expression.", [
		stringOption("expression", "Math expression (e.g. (2 + 3) * 4^2)", true),
	]),

	execute: async (interaction, client) => {
		const locale = resolveLocale(interaction);
		const expression = getStringOption(interaction, "expression");
		if (expression === null) {
			return;
		}

		const trimmed = expression.trim();
		if (!trimmed) {
			await editReply(interaction, client, {
				components: [errorContainer(t(locale, "utility.calc.empty"), locale)],
				flags: MessageFlags.IsComponentsV2,
			});
			return;
		}

		try {
			const result = evaluateExpression(trimmed, locale);
			const formatted = formatResult(result);
			const safeExpr = trimmed.replace(/`/g, "");
			const displayExpr =
				safeExpr.length > 1500 ? `${safeExpr.slice(0, 1497)}...` : safeExpr;

			await editReply(interaction, client, {
				content: `\`${displayExpr}\` = **${formatted}**`,
			});
		} catch (error) {
			const message =
				error instanceof Error
					? error.message
					: t(locale, "utility.calc.evalError");
			await editReply(interaction, client, {
				components: [errorContainer(message, locale)],
				flags: MessageFlags.IsComponentsV2,
			});
		}
	},
};

export default command;
