"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { motion } from "framer-motion";
import { ArrowLeft, Check, ChevronRight, Download, Loader, RotateCcw, X } from "lucide-react";
import { useHydrated } from "@/hooks/useHydrated";
import { ollamaProblem, useProviders } from "@/hooks/useProviders";
import { postJson } from "@/lib/apiClient";
import { downloadBlob, downloadZip } from "@/lib/download";
import { migratedRecords } from "@/lib/export/report";
import { baseName, type SourceFile } from "@/lib/files";
import { runRewrites, type RewriteRecord, type RewriteResponse } from "@/lib/rewrite";
import { selectForRewrite } from "@/lib/selection";
import { useMigrationStore } from "@/store/migrationStore";

/**
 * Displays the rewrite step of the workflow.
 */
export default function RewritePage() {
  const router = useRouter();
  const session = useMigrationStore();
  const {
    files,
    migrationPlan,
    migrationGoal,
    rewrites,
    provider,
    includeOtherFiles,
    storageFull,
    setProvider,
    setIncludeOtherFiles,
    saveRewrite,
    clearRewrites,
    addLog,
  } = session;
  const hydrated = useHydrated();
  const providers = useProviders();
  const [current, setCurrent] = useState<{ path: string; index: number; total: number } | null>(
    null,
  );
  const controller = useRef<AbortController | null>(null);

  useEffect(() => {
    if (hydrated && !migrationPlan) {
      router.push("/migrate/plan");
    }
  }, [hydrated, migrationPlan, router]);

  // Leaving the page stops the loop.
  useEffect(() => () => controller.current?.abort(), []);

  const claudeReady = providers?.claude.configured ?? false;
  const activeProvider = provider === "claude" && providers && !claudeReady ? "ollama" : provider;
  const isRewriting = current !== null;

  /**
   * Rewrites the given files in sequence with the chosen provider.
   */
  const rewriteFiles = async (targets: SourceFile[]) => {
    if (!migrationPlan || controller.current) {
      return;
    }

    const abort = new AbortController();
    controller.current = abort;

    await runRewrites({
      targets,
      includeOtherFiles,
      takenPaths: [
        ...files.map((file) => file.path),
        ...Object.values(rewrites)
          .filter(
            (record) =>
              record.status === "done" &&
              !targets.some((target) => target.path === record.originalPath),
          )
          .map((record) => record.path),
      ],
      provider: activeProvider,
      signal: abort.signal,
      rewrite: (file, signal) => {
        const context = migrationPlan.steps
          .filter((step) => step.affectedFiles.includes(file.path))
          .map((step) => `${step.title}: ${step.description}`)
          .join(" | ")
          .slice(0, 4000);

        return postJson<RewriteResponse>(
          "/api/migrate",
          {
            path: file.path,
            content: file.content,
            migrationGoal,
            context,
            provider: activeProvider,
          },
          signal,
        );
      },
      onStart: (file, index, total) => {
        setCurrent({ path: file.path, index, total });
        addLog(`Rewriting ${file.path}.`);
      },
      onRecord: (record) => {
        saveRewrite(record);
        const renamed = record.path === record.originalPath ? "" : ` to ${record.path}`;
        addLog(
          record.status === "done"
            ? `Rewrote ${record.originalPath}${renamed}.`
            : `Failed ${record.originalPath}: ${record.error}`,
        );
      },
    });

    controller.current = null;
    setCurrent(null);
  };

  const startRewrite = () => {
    clearRewrites();
    void rewriteFiles(files);
  };

  const downloadFile = (record: RewriteRecord) => {
    downloadBlob(new Blob([record.rewrittenCode], { type: "text/plain" }), baseName(record.path));
  };

  if (!migrationPlan) {
    return null;
  }

  const { selected, unchanged } = selectForRewrite(files, includeOtherFiles);
  const records = selected.flatMap((file) => (rewrites[file.path] ? [rewrites[file.path]] : []));
  const succeeded = migratedRecords(session).length;
  const remaining = selected.filter((file) => rewrites[file.path]?.status !== "done");
  const progress = current ? Math.round((current.index / current.total) * 100) : 0;

  return (
    <main className="min-h-screen bg-gradient-to-b from-bg via-bg to-surface/30 px-6 py-8">
      <div className="mx-auto max-w-6xl">
        <motion.div
          initial={{ opacity: 0, y: -20 }}
          animate={{ opacity: 1, y: 0 }}
          className="mb-8"
        >
          <button
            onClick={() => router.push("/migrate/plan")}
            className="mb-6 flex items-center gap-2 text-text-dim transition-colors hover:text-accent"
          >
            <ArrowLeft size={16} />
            Back
          </button>

          <div>
            <h1 className="mb-2 text-3xl font-bold text-text">Rewrite Code</h1>
            <p className="text-text-dim">
              Migrating{" "}
              <span className="text-accent">
                {selected.length} file{selected.length === 1 ? "" : "s"}
              </span>
              {unchanged.length > 0 && `, leaving ${unchanged.length} unchanged`}
            </p>
          </div>
        </motion.div>

        {storageFull && (
          <p className="mb-6 rounded-xl border border-warning/30 bg-warning/10 p-4 text-sm text-warning">
            This session is too large to save in the browser. Download your results before
            reloading the page.
          </p>
        )}

        {current && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            className="mb-8"
          >
            <div className="rounded-xl border border-border bg-surface/60 p-6 backdrop-blur">
              <div className="mb-4 flex items-center justify-between">
                <p className="font-semibold text-text">
                  Rewriting file {current.index + 1} of {current.total}
                </p>
                <span className="font-mono text-sm text-accent">
                  {progress}%
                </span>
              </div>
              <div className="h-2 w-full overflow-hidden rounded-full bg-bg">
                <motion.div
                  className="h-full bg-gradient-to-r from-accent to-accent-dim"
                  initial={{ width: 0 }}
                  animate={{ width: `${progress}%` }}
                  transition={{ duration: 0.5 }}
                />
              </div>
              <div className="mt-3 flex items-center justify-between gap-4">
                <p className="truncate text-xs text-text-dim">{current.path}</p>
                <button
                  onClick={() => controller.current?.abort()}
                  className="rounded-lg border border-border px-4 py-1.5 text-sm text-text transition-colors hover:border-danger hover:text-danger"
                >
                  Cancel
                </button>
              </div>
            </div>
          </motion.div>
        )}

        <fieldset
          disabled={isRewriting}
          className="mb-6 rounded-xl border border-border bg-surface/60 p-5 backdrop-blur"
        >
          <legend className="px-2 font-mono text-xs uppercase tracking-wider text-text-dim">
            Rewrite with
          </legend>
          <label className="flex items-center gap-3 text-sm text-text">
            <input
              type="radio"
              name="provider"
              checked={activeProvider === "ollama"}
              onChange={() => setProvider("ollama")}
              className="accent-accent"
            />
            Ollama (local){providers ? ` - ${providers.ollama.model}` : ""}
          </label>
          {ollamaProblem(providers) && (
            <p className="ml-6 mt-1 text-xs text-warning">{ollamaProblem(providers)}</p>
          )}
          <label
            className={`mt-3 flex items-center gap-3 text-sm ${claudeReady ? "text-text" : "text-text-dim"}`}
          >
            <input
              type="radio"
              name="provider"
              disabled={!claudeReady}
              checked={activeProvider === "claude"}
              onChange={() => setProvider("claude")}
              className="accent-accent"
            />
            Claude API{providers ? ` - ${providers.claude.model}` : ""}
          </label>
          <p className="ml-6 mt-1 text-xs text-text-dim">
            File contents are sent to Anthropic&apos;s API.
            {providers && !claudeReady && " To enable, set ANTHROPIC_API_KEY in .env.local and restart."}
          </p>
        </fieldset>

        <div className="mb-6 rounded-xl border border-border bg-surface/60 p-5 backdrop-blur">
          <label className="flex items-center gap-3 text-sm text-text">
            <input
              type="checkbox"
              checked={includeOtherFiles}
              disabled={isRewriting}
              onChange={(event) => setIncludeOtherFiles(event.target.checked)}
              className="accent-accent"
            />
            Also rewrite JSON, CSS and Markdown files
          </label>
          <p className="ml-6 mt-1 text-xs text-text-dim">
            This can break configuration files such as package.json or tsconfig.json.
          </p>
        </div>

        {records.length === 0 && !isRewriting ? (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            className="rounded-xl border border-border bg-surface/60 p-8 text-center backdrop-blur"
          >
            <p className="mb-6 text-text-dim">
              {selected.length > 0
                ? `Ready to rewrite ${selected.length} file${selected.length === 1 ? "" : "s"}?`
                : "There are no code files to rewrite."}
            </p>
            <motion.button
              onClick={startRewrite}
              disabled={selected.length === 0}
              whileHover={{ scale: 1.05 }}
              whileTap={{ scale: 0.95 }}
              className="inline-flex items-center gap-2 rounded-lg bg-accent px-8 py-4 font-semibold text-white transition-colors hover:bg-accent-dim disabled:cursor-not-allowed disabled:opacity-50"
            >
              Start Rewriting
              <Loader size={16} />
            </motion.button>
          </motion.div>
        ) : (
          <div className="space-y-4">
            {records.map((record) => (
              <motion.div
                key={record.originalPath}
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                className={`rounded-xl border p-5 ${
                  record.status === "done"
                    ? "border-success/30 bg-success/10"
                    : "border-danger/30 bg-danger/10"
                }`}
              >
                <div className="flex items-center justify-between gap-3">
                  <div className="flex min-w-0 flex-1 items-center gap-3">
                    {record.status === "done" ? (
                      <Check size={20} className="flex-shrink-0 text-success" />
                    ) : (
                      <X size={20} className="flex-shrink-0 text-danger" />
                    )}
                    <div className="min-w-0 break-all">
                      <span className="font-mono font-medium text-text">{record.originalPath}</span>
                      {record.path !== record.originalPath && (
                        <>
                          <span className="text-text-dim"> to </span>
                          <span className="font-mono font-medium text-accent">{record.path}</span>
                        </>
                      )}
                      <p className="mt-1 text-xs text-text-dim">
                        {record.status === "done"
                          ? `${record.rewrittenCode.length} characters, ${record.provider}`
                          : record.error}
                      </p>
                    </div>
                  </div>
                  {record.status === "done" ? (
                    <button
                      onClick={() => downloadFile(record)}
                      aria-label={`Download ${record.path}`}
                      className="flex-shrink-0 rounded-lg p-2 transition-colors hover:bg-success/20"
                    >
                      <Download size={16} className="text-success" />
                    </button>
                  ) : (
                    <button
                      onClick={() =>
                        void rewriteFiles(files.filter((file) => file.path === record.originalPath))
                      }
                      disabled={isRewriting}
                      className="flex flex-shrink-0 items-center gap-1.5 rounded-lg border border-border px-3 py-1.5 text-sm text-text transition-colors hover:border-accent hover:text-accent disabled:opacity-50"
                    >
                      <RotateCcw size={14} />
                      Retry
                    </button>
                  )}
                </div>
              </motion.div>
            ))}

            {!isRewriting && (
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                className="mt-8 flex flex-wrap gap-4"
              >
                <button
                  onClick={clearRewrites}
                  className="flex-1 rounded-lg border border-border px-6 py-3 font-medium text-text transition-colors hover:border-accent hover:text-accent"
                >
                  Start Over
                </button>
                {remaining.length > 0 && (
                  <button
                    onClick={() => void rewriteFiles(remaining)}
                    className="flex-1 rounded-lg border border-border px-6 py-3 font-medium text-text transition-colors hover:border-accent hover:text-accent"
                  >
                    Rewrite {remaining.length} remaining
                  </button>
                )}
                {succeeded > 0 && (
                  <>
                    <button
                      onClick={() => void downloadZip(session)}
                      className="flex flex-1 items-center justify-center gap-2 rounded-lg border border-border px-6 py-3 font-medium text-text transition-colors hover:border-accent hover:text-accent"
                    >
                      <Download size={16} />
                      Download All (zip)
                    </button>
                    <button
                      onClick={() => router.push("/migrate/validate")}
                      className="flex flex-1 items-center justify-center gap-2 rounded-lg bg-accent px-6 py-3 font-semibold text-white transition-colors hover:bg-accent-dim"
                    >
                      Next: Validate
                      <ChevronRight size={16} />
                    </button>
                  </>
                )}
              </motion.div>
            )}
          </div>
        )}
      </div>
    </main>
  );
}
