import { describe, expect, it } from "vitest";
import { collectDropped } from "@/lib/dropped";

const fileEntry = (fullPath: string) => ({
  isFile: true,
  name: fullPath.split("/").pop(),
  fullPath,
  file: (resolve: (file: unknown) => void) =>
    resolve({ name: "x", size: 1, text: async () => "x" }),
});

// readEntries hands out one batch per call and finishes with an empty one.
const folder = (fullPath: string, ...batches: unknown[][]) => ({
  isFile: false,
  name: fullPath.split("/").pop(),
  fullPath,
  createReader: () => {
    const queue = [...batches, []];
    return { readEntries: (resolve: (entries: unknown[]) => void) => resolve(queue.shift()!) };
  },
});

describe("collectDropped", () => {
  it("walks folders in batches, keeps paths and skips node_modules", async () => {
    const root = folder(
      "/app",
      [fileEntry("/app/a.js"), folder("/app/node_modules", [fileEntry("/app/node_modules/x.js")])],
      [folder("/app/src", [fileEntry("/app/src/a.js")])],
    );
    const data = { items: [{ webkitGetAsEntry: () => root }], files: [] };
    const found = await collectDropped(data as unknown as DataTransfer);
    expect(found.map((file) => file.path)).toEqual(["app/a.js", "app/src/a.js"]);
  });
});
