import { describe, expect, it } from "vitest";
import { selectForRewrite } from "@/lib/selection";

const code = ["a.ts", "a.tsx", "a.js", "a.jsx", "a.mjs", "a.cjs", "a.mts", "a.cts", "B.JS"];
const other = ["package.json", "a.css", "README.md"];
const files = [...code, ...other].map((path) => ({ path, content: "x" }));
const paths = (list: { path: string }[]) => list.map((file) => file.path);

describe("selectForRewrite", () => {
  it("leaves JSON, CSS and Markdown alone by default", () => {
    const { selected, unchanged } = selectForRewrite(files, false);
    expect(paths(selected)).toEqual(code);
    expect(paths(unchanged)).toEqual(other);
  });

  it("takes every file when asked", () => {
    const { selected, unchanged } = selectForRewrite(files, true);
    expect(paths(selected)).toEqual([...code, ...other]);
    expect(unchanged).toEqual([]);
  });
});
