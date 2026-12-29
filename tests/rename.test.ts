import { describe, expect, it } from "vitest";
import { MIGRATION_PRESETS } from "@/lib/presets";
import { avoidCollision, renamedPath, targetsTypeScript } from "@/lib/rename";

describe("targetsTypeScript", () => {
  it("matches only the preset that moves to TypeScript", () => {
    expect(MIGRATION_PRESETS.filter(targetsTypeScript)).toEqual([
      "Migrate from JavaScript to TypeScript",
    ]);
  });

  it.each(["Convert to TypeScript", "turn this into TS", "convert to ts", "Move to strict TypeScript"])(
    "accepts %s",
    (goal) => expect(targetsTypeScript(goal)).toBe(true),
  );

  it.each([
    "Migrate from TypeScript to JavaScript",
    "Convert TS into JS",
    "Remove the TypeScript types",
    "Convert ES module imports to CommonJS require()",
    "Convert functional components to class components",
  ])("rejects %s", (goal) => expect(targetsTypeScript(goal)).toBe(false));
});

describe("renamedPath", () => {
  const goal = "Migrate from JavaScript to TypeScript";

  it.each([
    ["src/a.js", "src/a.ts"],
    ["src/b.jsx", "src/b.tsx"],
    ["c.mjs", "c.mts"],
    ["d.cjs", "d.cts"],
    ["package.json", "package.json"],
    ["e.ts", "e.ts"],
  ])("renames %s to %s", (from, to) => expect(renamedPath(from, goal)).toBe(to));

  it("leaves names alone for other goals", () => {
    expect(renamedPath("a.js", "Migrate from TypeScript to JavaScript")).toBe("a.js");
    expect(renamedPath("a.js", "Upgrade from React Router v5 to v6")).toBe("a.js");
  });

  it("keeps the old name when the new one is taken", () => {
    expect(avoidCollision("a.js", "a.ts", ["a.js", "a.ts"])).toBe("a.js");
    expect(avoidCollision("a.js", "a.ts", ["a.js", "b.ts"])).toBe("a.ts");
  });
});
