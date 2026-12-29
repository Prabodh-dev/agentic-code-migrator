import { describe, expect, it, vi } from "vitest";
import { RequestError } from "@/lib/apiClient";
import { runRewrites, type RewriteRecord, type RewriteResponse } from "@/lib/rewrite";

const files = [
  { path: "a.js", content: "a" },
  { path: "b.js", content: "b" },
  { path: "c.js", content: "c" },
];

const response = (originalPath: string, path = originalPath): RewriteResponse => ({
  originalPath,
  originalName: originalPath,
  path,
  rewrittenCode: "x",
  provider: "ollama",
  model: "m",
});

async function run(
  rewrite: (path: string, controller: AbortController) => Promise<RewriteResponse>,
  takenPaths = files.map((file) => file.path),
) {
  const controller = new AbortController();
  const records: RewriteRecord[] = [];
  await runRewrites({
    targets: files,
    includeOtherFiles: false,
    takenPaths,
    provider: "ollama",
    signal: controller.signal,
    rewrite: (file) => rewrite(file.path, controller),
    onStart: vi.fn(),
    onRecord: (record) => records.push(record),
  });
  return records;
}

describe("runRewrites", () => {
  it("skips non-code files unless asked", async () => {
    const targets = [...files, { path: "package.json", content: "{}" }];
    const rewrittenWith = async (includeOtherFiles: boolean) => {
      const seen: Array<[string, number]> = [];
      await runRewrites({
        targets,
        includeOtherFiles,
        takenPaths: [],
        provider: "ollama",
        signal: new AbortController().signal,
        rewrite: async (file) => response(file.path),
        onStart: (file, _, total) => seen.push([file.path, total]),
        onRecord: vi.fn(),
      });
      return seen;
    };

    expect(await rewrittenWith(false)).toEqual([["a.js", 3], ["b.js", 3], ["c.js", 3]]);
    expect(await rewrittenWith(true)).toHaveLength(4);
  });

  it("records a failure and carries on", async () => {
    const records = await run(async (path) => {
      if (path === "b.js") throw new RequestError("Output was cut off", 413);
      return response(path);
    });
    expect(records.map((record) => record.status)).toEqual(["done", "failed", "done"]);
    expect(records[1]).toMatchObject({ error: "Output was cut off", rewrittenCode: "" });
  });

  it("stops when cancelled", async () => {
    const records = await run(async (path, controller) => {
      controller.abort();
      throw new Error(path);
    });
    expect(records).toHaveLength(1);
    expect(records[0].error).toContain("Cancelled");
  });

  it("stops at the rate limit", async () => {
    const records = await run(async () => {
      throw new RequestError("Rewrite limit reached.", 429);
    });
    expect(records).toHaveLength(1);
  });

  it("does not give two rewrites the same new name", async () => {
    const records = await run(async (path) => response(path, "same.tsx"));
    expect(records.map((record) => record.path)).toEqual(["same.tsx", "b.js", "c.js"]);
  });

  it("does not rename onto another uploaded file", async () => {
    const records = await run(
      async (path) => response(path, path.replace(".js", ".ts")),
      ["a.js", "a.ts", "b.js", "c.js"],
    );
    expect(records.map((record) => record.path)).toEqual(["a.js", "b.ts", "c.ts"]);
  });
});
