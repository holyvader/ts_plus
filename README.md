# TypeScript+

TypeScript with the best bits of Python and a few fixes of its own.
TypeScript+ files (`.tsplus`) transpile to plain TypeScript, so `tsc` still
does all the type checking and every existing TS tool keeps working.

> Status: early scaffold. Source-first imports are the first feature; the
> rest is on the [roadmap](#roadmap).

## Source-first imports

Put the module first, so your editor knows where names come from before you
type them:

```ts
from "react" import default as React, { useState, type FC }
from "./api" import { fetchUser, type User }
from "node:path" import * as path
from "./models" import type { Order }

from "./internal" export { helper, type Options }
from "./utils" export *
```

| TypeScript+ | TypeScript |
|---|---|
| `from "lib" import { x, type Y }` | `import { x, type Y } from "lib"` |
| `from "lib" import type { Y }` | `import type { Y } from "lib"` |
| `from "lib" import * as lib` | `import * as lib from "lib"` |
| `from "lib" import default as Lib` | `import Lib from "lib"` |
| `from "lib" import default as Lib, { x }` | `import Lib, { x } from "lib"` |
| `from "lib" export { x }` | `export { x } from "lib"` |
| `from "lib" export * as lib` | `export * as lib from "lib"` |

A default import is always written `default as Name`. A bare
`from "lib" import Name` is an error, because Python readers would take it as
a named import and TS readers as a default one.

Standard TypeScript import/export syntax still works and passes through
untouched, so you can convert files gradually.

## Usage

### Vite

```ts
// vite.config.ts
import { defineConfig } from "vite";
import tsPlus from "ts-plus/vite";

export default defineConfig({ plugins: [tsPlus()] });
```

`.tsplus` is added to `resolve.extensions`, so `from "./greet" import { greet }`
finds `greet.tsplus`. See [`examples/basic`](examples/basic) (`npm run example`).

### CLI

```sh
tsplus src/app.tsplus                      # print the generated TypeScript
tsplus build src --outDir generated        # write .ts + .ts.map for every .tsplus file
```

### API

```ts
import { transpile, TsPlusError } from "ts-plus";

const { code, map } = transpile(source, { filename: "app.tsplus" });
```

Syntax errors throw `TsPlusError` with `line`, `column` and a
`file:line:col: message` text.

## How it works

```
.tsplus ──lexer──▶ tokens ──transforms──▶ edits (magic-string) ──▶ .ts + source map ──▶ tsc / Vite
```

- `src/lexer.ts` is a small tokenizer. It knows what is code and what is a
  string, template literal, comment or regex, so transforms never touch text
  inside those.
- `src/transforms/*` holds one file per language feature. Each one reads the
  tokens and records edits on a `MagicString`, which keeps source maps exact.
  Register new transforms in `TRANSFORMS` in `src/index.ts`.

## Roadmap

- [x] Source-first imports and re-exports
- [ ] `fn`, immutable `let` / mutable `var`
- [ ] `in` operator, chained comparisons (`0 <= i < n`), ranges (`0..10`)
- [ ] Data classes with structural equality
- [ ] `match` with exhaustiveness checks
- [ ] `Result<T, E>` and the `?` operator
- [ ] `validate<T>()`: runtime validation generated from types
- [ ] Editor support through a Volar.js language server
- [ ] JSX in `.tsplus` files

## Development

```sh
npm install
npm test           # vitest
npm run typecheck
npm run build      # emits dist/
```

## Known limitations

- JSX is not supported yet. Text such as `<p>it's</p>` confuses the lexer.
- `export { a }` followed on the next line by `from "x" import { b }` is
  ambiguous, because `export { a }⏎from "x"` is a valid multi-line TS
  re-export. Standard TS wins, so end the export with `;` in that case.
