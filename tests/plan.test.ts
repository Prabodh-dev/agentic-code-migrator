import { describe, expect, it } from "vitest";
import { normalizeAffectedFiles } from "@/lib/plan";

const paths = ["app/src/Index.js", "app/src/util.js", "app/lib/util.js"];

describe("normalizeAffectedFiles", () => {
  it("matches full paths ignoring case", () => {
    expect(normalizeAffectedFiles(["APP/SRC/UTIL.JS"], paths)).toEqual(["app/src/util.js"]);
  });

  it("matches a file name only when it is unambiguous", () => {
    expect(normalizeAffectedFiles(["index.js", "util.js"], paths)).toEqual(["app/src/Index.js"]);
  });

  it("falls back to every file", () => {
    expect(normalizeAffectedFiles(["made-up.js"], paths)).toEqual(paths);
    expect(normalizeAffectedFiles([], paths)).toEqual(paths);
  });
});
