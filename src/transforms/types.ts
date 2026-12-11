import type MagicString from "magic-string";
import type { TsPlusError } from "../errors.js";
import type { Token } from "../lexer.js";

/** Shared state handed to every transform. Transforms edit `s` in place. */
export interface TransformContext {
  /** Original TypeScript+ source. */
  source: string;
  /** Tokens of the original source. */
  tokens: Token[];
  /** Output being built; edits are tracked for source maps. */
  s: MagicString;
  filename: string | undefined;
  /** Builds a positioned error for the given source offset. */
  error(message: string, offset: number): TsPlusError;
}

export type Transform = (ctx: TransformContext) => void;
