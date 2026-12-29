import { describe, expect, it } from "vitest";
import { findLeftovers } from "@/lib/validation/leftovers";
import { scoreFile } from "@/lib/validation/score";
import { checkSyntax } from "@/lib/validation/syntax";

describe("checkSyntax", () => {
  it.each([
    ["a.ts", "const a: number = 1;\nexport enum E { A }"],
    ["a.tsx", "export const A = (p: { n: string }) => <div>{p.n}</div>;"],
    ["a.js", "const fs = require('fs');\nmodule.exports = { fs };"],
    ["a.jsx", "export default () => <p>hi</p>;"],
    ["a.mts", "import x from './x.mjs';\nexport const y: typeof x = x;"],
    ["a.cjs", "module.exports = 1;"],
    ["a.json", '{"url": "http://example.com"}'],
  ])("accepts valid %s", (path, content) => {
    expect(checkSyntax(path, content)).toEqual({ checked: true, errors: [] });
  });

  it.each([
    ["a.ts", "const a: = ;"],
    ["a.tsx", "const A = () => <div>;"],
    ["a.js", "function ( {"],
    ["a.js", "const a: number = 1;"],
    ["a.json", "{ a: 1, }"],
  ])("rejects broken %s: %s", (path, content) => {
    const result = checkSyntax(path, content);
    expect(result.checked).toBe(true);
    expect(result.errors.length).toBeGreaterThan(0);
  });

  it("does not claim to check css", () => {
    expect(checkSyntax("a.css", "{{{")).toEqual({ checked: false, errors: [] });
  });
});

describe("findLeftovers", () => {
  it("reports old patterns once, ignoring comments and strings", () => {
    const goal = "Convert CommonJS require() to ES module imports";
    expect(findLeftovers("a.js", "const a = require('a'); const b = require('b');", goal)).toEqual([
      "require() call is still present",
    ]);
    expect(findLeftovers("a.js", "// require('a')\nconst s = 'module.exports';", goal)).toEqual([]);
  });

  it("follows the direction of the goal", () => {
    const code = "const a = require('a');";
    expect(findLeftovers("a.js", code, "Convert ES module imports to CommonJS require()")).toEqual([]);
  });

  it("flags class components for a hooks goal", () => {
    const code = "class A extends React.Component { f() { this.setState({}); } }";
    const goal = "Convert React class components to functional components with hooks";
    expect(findLeftovers("a.jsx", code, goal)).toHaveLength(2);
  });
});

describe("scoreFile", () => {
  const clean = { empty: false, syntaxErrors: 0, leftovers: 0, modelNotes: 0 };

  it.each([
    [{}, 100, true],
    [{ syntaxErrors: 1 }, 70, false],
    [{ syntaxErrors: 5 }, 0, false],
    [{ leftovers: 2 }, 80, true],
    [{ leftovers: 9 }, 70, true],
    [{ modelNotes: 1 }, 95, true],
    [{ modelNotes: 20 }, 90, true],
    [{ empty: true }, 0, false],
  ])("%j gives %i", (change, score, passed) => {
    expect(scoreFile({ ...clean, ...change })).toEqual({ score, passed });
  });
});
