import { describe, expect, it } from "vitest";
import { findLimitViolation, MAX_FILE_BYTES, MAX_FILES } from "@/lib/limits";
import { intakeFiles } from "@/lib/upload";

const incoming = (path: string, content = "x") => ({
  path,
  size: content.length,
  read: async () => content,
});

const big = "x".repeat(MAX_FILE_BYTES + 1);

describe("intakeFiles", () => {
  it("keeps equal names in different folders and explains skips", async () => {
    const result = await intakeFiles(
      [],
      [
        incoming("a/index.js"),
        incoming("b/index.js"),
        incoming("a/index.js"),
        incoming("logo.png"),
        incoming("empty.js", "  \n"),
        incoming("big.js", big),
        incoming("node_modules/x/index.js"),
      ],
    );
    expect(result.files.map((file) => file.path)).toEqual(["a/index.js", "b/index.js"]);
    expect(result.skipped.map((entry) => entry.reason)).toEqual([
      "duplicate path",
      "unsupported extension",
      "empty file",
      "larger than 200 KB",
      "inside node_modules or .git",
    ]);
  });

  it("stops at the file count and total size limits", async () => {
    const many = Array.from({ length: MAX_FILES + 1 }, (_, i) => incoming(`f${i}.js`));
    const counted = await intakeFiles([], many);
    expect(counted.files).toHaveLength(MAX_FILES);
    expect(counted.skipped[0].reason).toContain("50 files");

    const chunk = "x".repeat(MAX_FILE_BYTES);
    const heavy = Array.from({ length: 6 }, (_, i) => incoming(`g${i}.js`, chunk));
    const sized = await intakeFiles([], heavy);
    expect(sized.files).toHaveLength(5);
    expect(sized.skipped[0].reason).toContain("1 MB");
  });
});

describe("findLimitViolation", () => {
  const file = (path: string, content = "x") => ({ path, content });

  it.each([
    [[], 400],
    [Array.from({ length: 51 }, (_, i) => file(`f${i}.js`)), 400],
    [[file("a.js", big)], 413],
    [Array.from({ length: 6 }, (_, i) => file(`f${i}.js`, "x".repeat(MAX_FILE_BYTES))), 413],
    [[file("../a.js")], 400],
    [[file("a.exe")], 400],
    [[file("a.js"), file("a.js")], 400],
  ])("rejects case %#", (files, status) => {
    expect(findLimitViolation(files)?.status).toBe(status);
  });

  it("accepts a normal set", () => {
    expect(findLimitViolation([file("src/a.js")])).toBeNull();
  });
});
