import { describe, expect, it } from "vitest";
import { transformWithOxc } from "vite";
import { transpile, TsPlusError } from "../src/index.js";

const tp = (src: string) => transpile(src).code;

describe("source-first imports", () => {
  it.each([
    [`from "lib" import { x }`, `import { x } from "lib"`],
    [`from "lib" import { x, type Y }`, `import { x, type Y } from "lib"`],
    [`from "lib" import { x as y, z }`, `import { x as y, z } from "lib"`],
    [`from "lib" import type { Y }`, `import type { Y } from "lib"`],
    [`from "lib" import * as lib`, `import * as lib from "lib"`],
    [`from "react" import default as React`, `import React from "react"`],
    [`from "react" import default as React, { useState }`, `import React, { useState } from "react"`],
    [`from "lib" import default as L, * as ns`, `import L, * as ns from "lib"`],
    [`from 'single' import { x }`, `import { x } from 'single'`],
    [`from "lib" import { x };`, `import { x } from "lib";`],
  ])("%s", (input, expected) => {
    expect(tp(input)).toBe(expected);
  });

  it("supports multi-line named lists and keeps comments inside them", () => {
    const input = `from "lib" import {\n  a, // first\n  type B,\n}`;
    expect(tp(input)).toBe(`import {\n  a, // first\n  type B,\n} from "lib"`);
  });

  it("rewrites several statements and leaves other code alone", () => {
    const input = [
      `from "react" import { useState }`,
      `from "./api" import { fetchUser, type User }`,
      ``,
      `const from = 1; // \`from\` is still a valid identifier`,
      `export const user: User = fetchUser(from)`,
    ].join("\n");
    expect(tp(input)).toBe(
      [
        `import { useState } from "react"`,
        `import { fetchUser, type User } from "./api"`,
        ``,
        `const from = 1; // \`from\` is still a valid identifier`,
        `export const user: User = fetchUser(from)`,
      ].join("\n"),
    );
  });

  it("works after a semicolon on the same line", () => {
    expect(tp(`from "a" import { a }; from "b" import { b }`)).toBe(
      `import { a } from "a"; import { b } from "b"`,
    );
  });
});

describe("source-first re-exports", () => {
  it.each([
    [`from "lib" export { x, type Y }`, `export { x, type Y } from "lib"`],
    [`from "lib" export type { Y }`, `export type { Y } from "lib"`],
    [`from "lib" export *`, `export * from "lib"`],
    [`from "lib" export * as lib`, `export * as lib from "lib"`],
  ])("%s", (input, expected) => {
    expect(tp(input)).toBe(expected);
  });
});

describe("standard TypeScript passes through unchanged", () => {
  it.each([
    `import { x } from "lib"`,
    `import x from "lib"\nimport y from "other"`,
    `import {\n  a,\n}\nfrom "a"\nimport b from "b"`,
    `import "./side-effect.css"`,
    `import fs = require("fs")\nconst x = 1`,
    `export { a } from "a"\nexport * from "b"\nexport type { C } from "c"`,
    `const m = await import("./lazy")`,
    `console.log(import.meta.url)`,
  ])("%s", (input) => {
    expect(tp(input)).toBe(input);
  });

  it("ignores TS+ syntax inside strings, templates, comments and regexes", () => {
    const input = [
      `const a = 'from "x" import { y }'`,
      `const b = \`\${1}\nfrom "x" import { y }\``,
      `// from "x" import { y }`,
      `/* from "x" import { y } */`,
      `const r = /from "x" import/`,
    ].join("\n");
    expect(tp(input)).toBe(input);
  });

  it("ignores `from` used as a property", () => {
    const input = `Array\n.from "x" import`;
    expect(tp(input)).toBe(input);
  });
});

describe("errors", () => {
  const error = (src: string) => {
    try {
      transpile(src, { filename: "app.tsplus" });
    } catch (e) {
      if (e instanceof TsPlusError) return e;
      throw e;
    }
    throw new Error("expected a TsPlusError");
  };

  it("rejects bare names with a helpful message", () => {
    const e = error(`from "react" import React`);
    expect(e.message).toBe(
      "app.tsplus:1:21: bare names are not allowed: use `import { React }` for a named import " +
        "or `import default as React` for the default export",
    );
  });

  it("reports line and column", () => {
    const e = error(`const a = 1\nfrom "lib" import * lib`);
    expect([e.line, e.column]).toEqual([2, 21]);
    expect(e.message).toContain(`expected "as" after "*"`);
  });

  it.each([
    [`from "lib" import { x`, `unclosed "{"`],
    [`from "lib" import default React`, "expected `default as Name`"],
    [`from "lib" import { x } y`, `unexpected "y" after import clause`],
    [`from "lib" import`, `expected an import clause`],
    [`from "lib" export default as X`, `expected an export clause`],
  ])("%s", (input, message) => {
    expect(error(input).message).toContain(message);
  });
});

describe("output", () => {
  it("is valid TypeScript", async () => {
    const { code } = transpile(
      `from "react" import default as React, { useState, type FC }\nfrom "./x" export * as x\n` +
        `export const App: FC = () => React.createElement("p", null, useState(0)[0])`,
    );
    // transformWithOxc throws on syntax errors; type-only imports are erased.
    const js = await transformWithOxc(code, "out.ts", { lang: "ts" });
    expect(js.code).toContain(`import React, { useState } from "react"`);
    expect(js.code).toContain(`export * as x from "./x"`);
  });

  it("produces a source map pointing back to the .tsplus file", () => {
    const { map } = transpile(`from "lib" import { x }`, { filename: "a.tsplus" });
    expect(map.sources).toEqual(["a.tsplus"]);
    expect(map.mappings).not.toBe("");
  });
});
