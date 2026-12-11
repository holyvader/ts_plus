/**
 * A lightweight, lossless-by-offset tokenizer for TypeScript+ source.
 *
 * It does not build an AST. Its job is to know reliably what is code and what
 * is a string, template literal, comment or regex, so that transforms only
 * ever look at real code tokens. Whitespace and comments are skipped; every
 * token records its source offsets and whether a line break preceded it
 * (needed for ASI-style statement boundaries).
 */

export type TokenKind = "ident" | "string" | "template" | "number" | "regex" | "punct";

export interface Token {
  kind: TokenKind;
  /** Source text of the token. */
  value: string;
  /** Offset of the first character (inclusive). */
  start: number;
  /** Offset after the last character (exclusive). */
  end: number;
  /** True when at least one line break separates this token from the previous one. */
  newlineBefore: boolean;
}

/** Keywords after which a `/` starts a regex rather than a division. */
const REGEX_AFTER_KEYWORD = new Set([
  "return", "typeof", "instanceof", "in", "of", "new", "delete", "void",
  "throw", "case", "do", "else", "yield", "await",
]);

const isIdentStart = (c: string) => /[A-Za-z_$#]/.test(c) || c.charCodeAt(0) > 0x7f;
const isIdentPart = (c: string) => /[A-Za-z0-9_$]/.test(c) || c.charCodeAt(0) > 0x7f;
const isDigit = (c: string) => c >= "0" && c <= "9";

export function tokenize(src: string): Token[] {
  const tokens: Token[] = [];
  /** Tracks `{` nesting; a "template" entry means the brace closes a `${`. */
  const braceStack: Array<"brace" | "template"> = [];
  let i = 0;
  let newlineBefore = false;

  const push = (kind: TokenKind, start: number, end: number) => {
    tokens.push({ kind, value: src.slice(start, end), start, end, newlineBefore });
    newlineBefore = false;
  };

  /** Scans a template chunk starting just after a backtick or a closing `}` of `${`. */
  const scanTemplateChunk = (start: number) => {
    let j = i;
    while (j < src.length) {
      const c = src[j];
      if (c === "\\") { j += 2; continue; }
      if (c === "`") { j++; push("template", start, j); i = j; return; }
      if (c === "$" && src[j + 1] === "{") {
        j += 2;
        push("template", start, j);
        braceStack.push("template");
        i = j;
        return;
      }
      j++;
    }
    // Unterminated template: consume to end of input.
    push("template", start, src.length);
    i = src.length;
  };

  const regexAllowed = (): boolean => {
    const prev = tokens[tokens.length - 1];
    if (!prev) return true;
    if (prev.kind === "ident") return REGEX_AFTER_KEYWORD.has(prev.value);
    if (prev.kind === "punct") return !(prev.value === ")" || prev.value === "]" || prev.value === "}");
    return false;
  };

  while (i < src.length) {
    const c = src[i];
    const start = i;

    // Whitespace
    if (c === "\n" || c === "\r" || c === " " || c === " ") { newlineBefore = true; i++; continue; }
    if (c === " " || c === "\t" || c === "\f" || c === "\v" || c === "﻿" || c === " ") { i++; continue; }

    // Comments
    if (c === "/" && src[i + 1] === "/") {
      while (i < src.length && src[i] !== "\n") i++;
      continue;
    }
    if (c === "/" && src[i + 1] === "*") {
      const close = src.indexOf("*/", i + 2);
      const end = close === -1 ? src.length : close + 2;
      if (src.slice(i, end).includes("\n")) newlineBefore = true;
      i = end;
      continue;
    }

    // Strings (a string cannot span an unescaped line break)
    if (c === '"' || c === "'") {
      i++;
      while (i < src.length && src[i] !== c && src[i] !== "\n") {
        i += src[i] === "\\" ? 2 : 1;
      }
      if (src[i] === c) i++;
      push("string", start, i);
      continue;
    }

    // Template literals
    if (c === "`") { i++; scanTemplateChunk(start); continue; }

    // Braces (tracked so `}` can resume a template literal)
    if (c === "{") { braceStack.push("brace"); i++; push("punct", start, i); continue; }
    if (c === "}") {
      if (braceStack.pop() === "template") { i++; scanTemplateChunk(start); continue; }
      i++;
      push("punct", start, i);
      continue;
    }

    // Numbers (including .5, 0xff, 1_000, 1e-5, 10n)
    if (isDigit(c) || (c === "." && isDigit(src[i + 1] ?? ""))) {
      i++;
      while (i < src.length) {
        const d = src[i];
        if ((d === "+" || d === "-") && /[eE]/.test(src[i - 1]) && !/^0[xX]/.test(src.slice(start, i))) { i++; continue; }
        if (isIdentPart(d) || d === ".") { i++; continue; }
        break;
      }
      push("number", start, i);
      continue;
    }

    // Identifiers and keywords (and #private names)
    if (isIdentStart(c)) {
      i++;
      while (i < src.length && isIdentPart(src[i])) i++;
      push("ident", start, i);
      continue;
    }

    // Regex literals
    if (c === "/" && regexAllowed()) {
      i++;
      let inClass = false;
      while (i < src.length && src[i] !== "\n") {
        const d = src[i];
        if (d === "\\") { i += 2; continue; }
        if (d === "[") inClass = true;
        else if (d === "]") inClass = false;
        else if (d === "/" && !inClass) break;
        i++;
      }
      if (src[i] === "/") i++;
      while (i < src.length && isIdentPart(src[i])) i++; // flags
      push("regex", start, i);
      continue;
    }

    // Everything else: single-character punctuation. Transforms only need to
    // recognise single characters, so operators like `=>` are two tokens.
    i++;
    push("punct", start, i);
  }

  return tokens;
}
