/**
 * Source-first imports and re-exports.
 *
 *   from "lib" import { x, type Y }          ->  import { x, type Y } from "lib"
 *   from "lib" import type { Y }             ->  import type { Y } from "lib"
 *   from "lib" import * as lib               ->  import * as lib from "lib"
 *   from "lib" import default as Lib         ->  import Lib from "lib"
 *   from "lib" import default as Lib, { x }  ->  import Lib, { x } from "lib"
 *   from "lib" export { x, type Y }          ->  export { x, type Y } from "lib"
 *   from "lib" export type { Y }             ->  export type { Y } from "lib"
 *   from "lib" export *                      ->  export * from "lib"
 *   from "lib" export * as lib               ->  export * as lib from "lib"
 *
 * Standard TypeScript `import ... from "x"` / `export ... from "x"` still work
 * and pass through untouched.
 */

import type { Token } from "../lexer.js";
import type { TransformContext } from "./types.js";

export function transformImports(ctx: TransformContext): void {
  const { tokens } = ctx;
  /**
   * True while inside a standard TS `import ...` / `export {...} from` clause,
   * whose `from "x"` belongs to it and must not be read as TS+ syntax.
   */
  let inStandardClause = false;

  for (let i = 0; i < tokens.length; i++) {
    const tok = tokens[i];
    const prev = tokens[i - 1];
    const next = tokens[i + 1];

    if (inStandardClause) {
      if (isPunct(tok, ";") || isPunct(tok, "=")) {
        // `;` ends the statement; `=` is a TS `import x = require(...)`.
        inStandardClause = false;
      } else if (tok.kind === "string" && (isIdent(prev, "from") || isIdent(prev, "import"))) {
        inStandardClause = false;
      }
      continue;
    }

    if (isStandardImport(tok, prev, next) || isStandardReexport(tok, prev, next, tokens[i + 2])) {
      inStandardClause = true;
      continue;
    }

    if (isIdent(tok, "from") && atStatementStart(tok, prev) && next?.kind === "string") {
      const keyword = tokens[i + 2];
      if (isIdent(keyword, "import") || isIdent(keyword, "export")) {
        i = rewrite(ctx, i, keyword.value as "import" | "export");
      }
    }
  }
}

/**
 * Rewrites the TS+ statement whose `from` token is at `fromIndex`.
 * Returns the index of the last token of the statement.
 */
function rewrite(ctx: TransformContext, fromIndex: number, kind: "import" | "export"): number {
  const { tokens, s } = ctx;
  const fromTok = tokens[fromIndex];
  const sourceTok = tokens[fromIndex + 1];
  const keywordTok = tokens[fromIndex + 2];
  let j = fromIndex + 3;

  const fail = (message: string, at: Token | undefined = tokens[j]): never => {
    throw ctx.error(message, at?.start ?? keywordTok.end);
  };

  const parseNamedList = () => {
    if (!isPunct(tokens[j], "{")) fail(`expected "{"`);
    j = matchingBrace(tokens, j) ?? fail(`unclosed "{"`, tokens[j]);
    j++;
  };

  const parseNamespace = (allowBare: boolean) => {
    j++; // `*`
    if (isIdent(tokens[j], "as")) {
      j++;
      if (tokens[j]?.kind !== "ident") fail("expected a namespace name after \"as\"");
      j++;
    } else if (!allowBare) {
      fail(`expected "as" after "*" (e.g. \`import * as name\`)`);
    }
  };

  const first = tokens[j];
  if (isIdent(first, "type") && isPunct(tokens[j + 1], "{")) {
    j++;
    parseNamedList();
  } else if (isPunct(first, "{")) {
    parseNamedList();
  } else if (isPunct(first, "*")) {
    parseNamespace(kind === "export");
  } else if (kind === "import" && isIdent(first, "default")) {
    if (!isIdent(tokens[j + 1], "as") || tokens[j + 2]?.kind !== "ident") {
      fail(`expected \`default as Name\``);
    }
    // Drop `default as ` so `default as Lib` becomes `Lib`.
    s.remove(first.start, tokens[j + 2].start);
    j += 3;
    if (isPunct(tokens[j], ",")) {
      j++;
      if (isPunct(tokens[j], "{")) parseNamedList();
      else if (isPunct(tokens[j], "*")) parseNamespace(false);
      else fail(`expected "{" or "*" after ","`);
    }
  } else if (kind === "import" && first?.kind === "ident") {
    fail(
      `bare names are not allowed: use \`import { ${first.value} }\` for a named import ` +
        `or \`import default as ${first.value}\` for the default export`,
    );
  } else {
    fail(`expected an ${kind} clause after "${kind}"`, first ?? keywordTok);
  }

  const clauseEnd = tokens[j - 1].end;
  const after = tokens[j];
  if (after && !isPunct(after, ";") && !after.newlineBefore) {
    fail(`unexpected "${after.value}" after ${kind} clause`, after);
  }

  // `from "lib" import { x }`  ->  `import { x } from "lib"`
  s.remove(fromTok.start, keywordTok.start);
  s.appendLeft(clauseEnd, ` from ${sourceTok.value}`);

  return j - 1;
}

function isStandardImport(tok: Token, prev: Token | undefined, next: Token | undefined): boolean {
  // Excludes dynamic `import(...)`, `import.meta` and property access `x.import`.
  return isIdent(tok, "import") && !isPunct(prev, ".") && !isPunct(next, "(") && !isPunct(next, ".");
}

function isStandardReexport(
  tok: Token,
  prev: Token | undefined,
  next: Token | undefined,
  afterNext: Token | undefined,
): boolean {
  if (!isIdent(tok, "export") || isPunct(prev, ".")) return false;
  if (isPunct(next, "{") || isPunct(next, "*")) return true;
  return isIdent(next, "type") && (isPunct(afterNext, "{") || isPunct(afterNext, "*"));
}

function atStatementStart(tok: Token, prev: Token | undefined): boolean {
  if (!prev) return true;
  if (isPunct(prev, ".")) return false;
  return tok.newlineBefore || isPunct(prev, ";") || isPunct(prev, "}") || isPunct(prev, "{");
}

/** Index of the `}` matching the `{` at `openIndex`, or undefined if unclosed. */
function matchingBrace(tokens: Token[], openIndex: number): number | undefined {
  let depth = 0;
  for (let k = openIndex; k < tokens.length; k++) {
    if (isPunct(tokens[k], "{")) depth++;
    else if (isPunct(tokens[k], "}") && --depth === 0) return k;
  }
  return undefined;
}

const isIdent = (t: Token | undefined, value: string) => t?.kind === "ident" && t.value === value;
const isPunct = (t: Token | undefined, value: string) => t?.kind === "punct" && t.value === value;
