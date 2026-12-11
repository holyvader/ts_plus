import { describe, expect, it } from "vitest";
import { tokenize } from "../src/lexer.js";

const kinds = (src: string) => tokenize(src).map((t) => `${t.kind}:${t.value}`);

describe("tokenize", () => {
  it("splits identifiers, strings, numbers and punctuation", () => {
    expect(kinds(`let x = "a" + 1.5e-3`)).toEqual([
      "ident:let", "ident:x", "punct:=", "string:\"a\"", "punct:+", "number:1.5e-3",
    ]);
  });

  it("skips comments and records line breaks", () => {
    const tokens = tokenize(`a /* c\n */ b // d\nc`);
    expect(tokens.map((t) => [t.value, t.newlineBefore])).toEqual([
      ["a", false], ["b", true], ["c", true],
    ]);
  });

  it("handles template literals with nested expressions and braces", () => {
    expect(kinds("`a${ {b: `c${d}`}.b }e` f")).toEqual([
      "template:`a${", "punct:{", "ident:b", "punct::", "template:`c${", "ident:d", "template:}`",
      "punct:}", "punct:.", "ident:b", "template:}e`", "ident:f",
    ]);
  });

  it("tells regex literals from division", () => {
    expect(kinds(`x = /a\\/[/]b/g`)).toEqual(["ident:x", "punct:=", "regex:/a\\/[/]b/g"]);
    expect(kinds(`a / b / c`)).toEqual(["ident:a", "punct:/", "ident:b", "punct:/", "ident:c"]);
    expect(kinds(`return /x/`)).toEqual(["ident:return", "regex:/x/"]);
  });

  it("handles escaped quotes in strings", () => {
    expect(kinds(`'it\\'s' "q\\"q"`)).toEqual([`string:'it\\'s'`, `string:"q\\"q"`]);
  });

  it("records exact source offsets", () => {
    const src = `  foo  "bar"`;
    for (const t of tokenize(src)) expect(src.slice(t.start, t.end)).toBe(t.value);
  });
});
