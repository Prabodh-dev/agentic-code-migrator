import { describe, expect, it } from "vitest";
import { containsJsx } from "@/lib/jsx";
import { avoidCollision, renamedPath } from "@/lib/rename";
import { checkSyntax } from "@/lib/validation/syntax";

const goal = "Migrate from JavaScript to TypeScript";

describe("containsJsx", () => {
  it.each([
    "export const A = () => <div>hi</div>;",
    "export const A = () => <br />;",
    "export const A = () => <>x</>;",
    "export const A = (p: { n: string }): JSX.Element => <p>{p.n}</p>;",
  ])("finds JSX in %s", (code) => expect(containsJsx(code)).toBe(true));

  it.each([
    "export const a: number = 1;",
    "export const id = <T>(value: T): T => value;",
    "const n = <number>window.length;",
    'const html = "<div></div>"; // <br />',
    "const = ;",
  ])("finds none in %s", (code) => expect(containsJsx(code)).toBe(false));
});

describe("renaming by output", () => {
  const name = (path: string, code: string, target = goal) =>
    renamedPath(path, target, containsJsx(code));
  const jsx = "export const A = () => <div />;";
  const plain = "export const a = 1;";

  it("picks .tsx only when a .js rewrite has JSX", () => {
    expect(name("src/a.js", jsx)).toBe("src/a.tsx");
    expect(name("src/a.js", plain)).toBe("src/a.ts");
    expect(name("src/a.jsx", jsx)).toBe("src/a.tsx");
    expect(name("src/a.jsx", plain)).toBe("src/a.tsx");
  });

  it("renames nothing for other goals", () => {
    expect(name("src/a.js", jsx, "Convert class components to hooks")).toBe("src/a.js");
  });

  it("keeps the old name on a collision", () => {
    expect(avoidCollision("a.js", name("a.js", jsx), ["a.js", "a.tsx"])).toBe("a.js");
  });

  it("is checked as TSX under the new name", () => {
    expect(checkSyntax(name("a.js", jsx), jsx).errors).toEqual([]);
    expect(checkSyntax("a.ts", jsx).errors).not.toEqual([]);
  });
});
