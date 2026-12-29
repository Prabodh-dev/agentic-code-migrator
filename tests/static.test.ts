import { describe, expect, it } from "vitest";
import { analyzeFile, countLines, estimateEffort, overallComplexity } from "@/lib/analysis/static";
import { headAndTail, OMITTED, planExcerpts } from "@/lib/excerpt";

describe("analyzeFile", () => {
  it("counts lines, imports and patterns", () => {
    const result = analyzeFile({
      path: "src/a.jsx",
      content:
        'import React from "react";\nconst x = require("x");\nclass A extends React.Component {\n  render() { return <div>hi</div>; }\n}\n',
    });
    expect(result).toMatchObject({ language: "javascript", lines: 5, imports: 2, complexity: "low" });
    expect(result.keyPatterns).toEqual(
      expect.arrayContaining(["class-components", "commonjs", "es-modules", "jsx"]),
    );
  });

  it.each([
    ["a.ts", "typescript"],
    ["a.mjs", "javascript"],
    ["a.json", "json"],
    ["a.css", "css"],
    ["a.md", "markdown"],
  ])("detects the language of %s", (path, language) => {
    expect(analyzeFile({ path, content: "x" }).language).toBe(language);
  });

  it("grades by size and derives effort", () => {
    const big = analyzeFile({ path: "big.ts", content: "let a = 1;\n".repeat(400) });
    const small = analyzeFile({ path: "small.ts", content: "let a = 1;\n" });
    expect(big.complexity).toBe("high");
    expect(overallComplexity([small])).toBe("low");
    expect(overallComplexity([small, big])).toBe("high");
    expect(estimateEffort([small])).toBe("about 5 minutes");
    expect(estimateEffort([big])).toBe("about 2 hours");
    expect(countLines("")).toBe(0);
  });
});

describe("excerpts", () => {
  it("keeps head and tail of long text", () => {
    const text = `${"a".repeat(500)}${"z".repeat(500)}`;
    const cut = headAndTail(text, 100);
    expect(cut).toContain(OMITTED);
    expect(cut.startsWith("aaa") && cut.endsWith("zzz")).toBe(true);
    expect(headAndTail("short", 100)).toBe("short");
  });

  it("shares the budget and keeps late imports", () => {
    const files = [
      { path: "small.js", content: "x" },
      { path: "a.js", content: "a".repeat(5000) },
      { path: "b.js", content: `${"\n".repeat(50)}import late from "late";` },
      { path: "c.js", content: "c".repeat(5000) },
    ];
    const excerpts = planExcerpts(files, 1000);
    expect(excerpts.map((e) => e.path)).toEqual(files.map((f) => f.path));
    expect(excerpts.reduce((sum, e) => sum + e.text.length, 0)).toBeLessThanOrEqual(1000);
    expect(excerpts[2].text).toContain("late");
    expect(excerpts[1].text.length).toBeGreaterThan(300);
  });
});
