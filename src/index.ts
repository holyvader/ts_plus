import MagicString, { type SourceMap } from "magic-string";
import { TsPlusError } from "./errors.js";
import { tokenize } from "./lexer.js";
import { transformImports } from "./transforms/imports.js";
import type { Transform, TransformContext } from "./transforms/types.js";

export { TsPlusError } from "./errors.js";
export { tokenize, type Token, type TokenKind } from "./lexer.js";

/** File extension of TypeScript+ source files. */
export const EXTENSION = ".tsplus";

/** Transforms run in order over the original source. Add new language features here. */
const TRANSFORMS: Transform[] = [transformImports];

export interface TranspileOptions {
  /** Used in error messages and as the source map's source name. */
  filename?: string;
}

export interface TranspileResult {
  /** Plain TypeScript. */
  code: string;
  /** Source map from the generated TypeScript back to the TypeScript+ source. */
  map: SourceMap;
}

/** Transpiles TypeScript+ source to TypeScript. Throws `TsPlusError` on invalid syntax. */
export function transpile(source: string, options: TranspileOptions = {}): TranspileResult {
  const { filename } = options;
  const s = new MagicString(source);
  const ctx: TransformContext = {
    source,
    tokens: tokenize(source),
    s,
    filename,
    error: (message, offset) => new TsPlusError(message, source, offset, filename),
  };

  for (const transform of TRANSFORMS) transform(ctx);

  return {
    code: s.toString(),
    map: s.generateMap({ source: filename, includeContent: true, hires: "boundary" }),
  };
}
