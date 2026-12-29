import { errorMessage, RequestError } from "./apiClient";
import { baseName, type SourceFile } from "./files";
import type { ProviderId } from "./llm/types";
import { avoidCollision } from "./rename";

export type RewriteRecord = {
  originalPath: string;
  originalName: string;
  /** Where the rewritten file belongs. Differs from originalPath after a rename. */
  path: string;
  status: "done" | "failed";
  rewrittenCode: string;
  error?: string;
  provider: ProviderId;
  model: string;
};

export type RewriteResponse = Omit<RewriteRecord, "status" | "error">;

type RunOptions = {
  targets: SourceFile[];
  allPaths: string[];
  provider: ProviderId;
  signal: AbortSignal;
  rewrite: (file: SourceFile, signal: AbortSignal) => Promise<RewriteResponse>;
  onStart: (file: SourceFile, index: number) => void;
  onRecord: (record: RewriteRecord) => void;
};

/**
 * Rewrites files one after another. A failure is recorded and the loop goes
 * on; cancelling or hitting the rate limit stops it.
 */
export async function runRewrites(options: RunOptions): Promise<void> {
  const { targets, allPaths, provider, signal, rewrite, onStart, onRecord } = options;

  for (const [index, file] of targets.entries()) {
    if (signal.aborted) return;
    onStart(file, index);

    try {
      const response = await rewrite(file, signal);
      onRecord({
        ...response,
        path: avoidCollision(file.path, response.path, allPaths),
        status: "done",
      });
    } catch (error) {
      onRecord({
        originalPath: file.path,
        originalName: baseName(file.path),
        path: file.path,
        status: "failed",
        rewrittenCode: "",
        error: signal.aborted ? "Cancelled before it finished." : errorMessage(error),
        provider,
        model: "",
      });
      if (signal.aborted || (error instanceof RequestError && error.status === 429)) return;
    }
  }
}
