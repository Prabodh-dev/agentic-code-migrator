"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { motion } from "framer-motion";
import {
  ArrowLeft,
  AlertCircle,
  CheckCircle2,
  ChevronRight,
  Loader,
} from "lucide-react";
import { useHydrated } from "@/hooks/useHydrated";
import { errorMessage, postJson } from "@/lib/apiClient";
import { averageScore as average, migratedRecords } from "@/lib/export/report";
import type { ValidationResult } from "@/lib/validation/types";
import { useMigrationStore } from "@/store/migrationStore";

/**
 * Displays the validation step of the workflow.
 */
export default function ValidatePage() {
  const router = useRouter();
  const session = useMigrationStore();
  const { files, migrationGoal, validations, saveValidation, clearValidations, addLog } = session;
  const hydrated = useHydrated();
  const [isValidating, setIsValidating] = useState(false);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [error, setError] = useState<string | null>(null);

  const records = migratedRecords(session);
  const validationResults = records.flatMap((record) =>
    validations[record.originalPath] ? [validations[record.originalPath]] : [],
  );

  useEffect(() => {
    if (hydrated && records.length === 0) {
      router.push("/migrate/rewrite");
    }
  }, [hydrated, records.length, router]);

  /**
   * Validates each stored rewrite against its original source file.
   */
  const startValidation = async () => {
    setIsValidating(true);
    setError(null);
    clearValidations();

    for (const [index, record] of records.entries()) {
      setCurrentIndex(index);
      const original = files.find((file) => file.path === record.originalPath);
      if (!original) continue;

      addLog(`Validating ${record.path}.`);

      try {
        const result = await postJson<ValidationResult>("/api/validate", {
          path: record.path,
          originalPath: record.originalPath,
          originalContent: original.content,
          rewrittenContent: record.rewrittenCode,
          migrationGoal,
        });
        saveValidation(record.originalPath, result);
        addLog(
          `${record.path} ${result.passed ? "passed" : "failed"} validation with a score of ${result.score}.`,
        );
      } catch (requestError) {
        const message = `${record.path}: ${errorMessage(requestError)}`;
        setError(message);
        addLog(`Error: ${message}`);
      }
    }

    addLog("Validation complete.");
    setIsValidating(false);
  };

  const passedCount = validationResults.filter((result) => result.passed).length;
  const averageScore = average(validationResults) ?? 0;
  const issueCount = validationResults.reduce((sum, result) => sum + result.issues.length, 0);

  return (
    <main className="min-h-screen bg-gradient-to-b from-bg via-bg to-surface/30 px-6 py-8">
      <div className="mx-auto max-w-4xl">
        <motion.div
          initial={{ opacity: 0, y: -20 }}
          animate={{ opacity: 1, y: 0 }}
          className="mb-8"
        >
          <button
            onClick={() => router.push("/migrate/rewrite")}
            className="mb-6 flex items-center gap-2 text-text-dim transition-colors hover:text-accent"
          >
            <ArrowLeft size={16} />
            Back
          </button>

          <div>
            <h1 className="mb-2 text-3xl font-bold text-text">
              Validate Migration
            </h1>
            <p className="text-text-dim">
              A syntax check and leftover rules decide the score. Model notes are advisory.
            </p>
          </div>
        </motion.div>

        {isValidating && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            className="mb-8"
          >
            <div className="rounded-xl border border-border bg-surface/60 p-6 backdrop-blur">
              <div className="mb-4 flex items-center justify-between">
                <p className="font-semibold text-text">
                  Validating file {currentIndex + 1} of {records.length}
                </p>
                <span className="font-mono text-sm text-accent">
                  {records.length > 0
                    ? Math.round(((currentIndex + 1) / records.length) * 100)
                    : 0}
                  %
                </span>
              </div>
              <div className="h-2 w-full overflow-hidden rounded-full bg-bg">
                <motion.div
                  className="h-full bg-gradient-to-r from-accent to-accent-dim"
                  initial={{ width: 0 }}
                  animate={{
                    width: `${records.length > 0 ? ((currentIndex + 1) / records.length) * 100 : 0}%`,
                  }}
                  transition={{ duration: 0.5 }}
                />
              </div>
            </div>
          </motion.div>
        )}

        {error && (
          <motion.div
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            className="mb-6 rounded-xl border border-danger/30 bg-danger/10 p-4"
          >
            <p className="text-sm font-medium text-danger">{error}</p>
          </motion.div>
        )}

        {validationResults.length === 0 && !isValidating ? (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            className="rounded-xl border border-border bg-surface/60 p-8 text-center backdrop-blur"
          >
            <p className="mb-6 text-text-dim">
              Validate {records.length} rewritten file
              {records.length === 1 ? "" : "s"}?
            </p>
            <motion.button
              onClick={startValidation}
              whileHover={{ scale: 1.05 }}
              whileTap={{ scale: 0.95 }}
              className="inline-flex items-center gap-2 rounded-lg bg-accent px-8 py-4 font-semibold text-white transition-colors hover:bg-accent-dim"
            >
              Start Validation
              <Loader size={16} />
            </motion.button>
          </motion.div>
        ) : validationResults.length > 0 ? (
          <>
            <div className="mb-8 grid grid-cols-1 gap-4 md:grid-cols-3">
              <motion.div
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                className="rounded-xl border border-border bg-surface/60 p-5 backdrop-blur"
              >
                <p className="mb-2 text-xs uppercase tracking-wider font-mono text-text-dim">
                  Passed
                </p>
                <p className="text-3xl font-bold text-success">
                  {passedCount}/{validationResults.length}
                </p>
              </motion.div>

              <motion.div
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.1 }}
                className="rounded-xl border border-border bg-surface/60 p-5 backdrop-blur"
              >
                <p className="mb-2 text-xs uppercase tracking-wider font-mono text-text-dim">
                  Avg Score
                </p>
                <p className="text-3xl font-bold text-accent">
                  {averageScore}
                </p>
              </motion.div>

              <motion.div
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.2 }}
                className="rounded-xl border border-border bg-surface/60 p-5 backdrop-blur"
              >
                <p className="mb-2 text-xs uppercase tracking-wider font-mono text-text-dim">
                  Issues Found
                </p>
                <p className="text-3xl font-bold text-warning">{issueCount}</p>
              </motion.div>
            </div>

            <div className="mb-8 space-y-4">
              {validationResults.map((result, index) => (
                <motion.div
                  key={result.path}
                  initial={{ opacity: 0, x: -20 }}
                  animate={{ opacity: 1, x: 0 }}
                  transition={{ delay: index * 0.05 }}
                  className={`rounded-xl border p-5 ${
                    result.passed
                      ? "border-success/30 bg-success/10"
                      : "border-warning/30 bg-warning/10"
                  }`}
                >
                  <div className="mb-3 flex items-start justify-between gap-4">
                    <div className="flex items-center gap-3">
                      {result.passed ? (
                        <CheckCircle2 size={20} className="text-success" />
                      ) : (
                        <AlertCircle size={20} className="text-warning" />
                      )}
                      <div>
                        <p className="font-mono font-medium text-text">
                          {result.path}
                        </p>
                        <p className="mt-1 text-xs text-text-dim">
                          {result.summary}
                        </p>
                      </div>
                    </div>
                    <div className="text-right">
                      <p className="text-lg font-bold text-accent">
                        {result.score}
                      </p>
                      <p className="text-xs text-text-dim">Score</p>
                    </div>
                  </div>

                  {result.issues.length > 0 && (
                    <div className="mt-3 border-t border-white/10 pt-3">
                      <p className="mb-2 text-xs uppercase tracking-wider font-mono text-text-dim">
                        Issues
                      </p>
                      <ul className="space-y-1">
                        {result.issues.map((issue, issueIndex) => (
                          <li
                            key={`${result.path}-${issueIndex}`}
                            className="flex items-start gap-2 text-sm text-text-dim"
                          >
                            <span className="mt-1 text-warning">-</span>
                            {issue}
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}

                  {result.notes.length > 0 && (
                    <div className="mt-3 border-t border-white/10 pt-3">
                      <p className="mb-2 text-xs uppercase tracking-wider font-mono text-text-dim">
                        Model notes (advisory)
                      </p>
                      <ul className="space-y-1 text-sm text-text-dim">
                        {result.notes.map((note, noteIndex) => (
                          <li key={`${result.path}-note-${noteIndex}`}>- {note}</li>
                        ))}
                      </ul>
                    </div>
                  )}
                </motion.div>
              ))}
            </div>

            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ delay: 0.5 }}
              className="space-y-3"
            >
              {!isValidating && (
                <button
                  onClick={() => void startValidation()}
                  className="w-full rounded-lg border border-border px-6 py-3 font-medium text-text transition-colors hover:border-accent hover:text-accent"
                >
                  Validate again
                </button>
              )}
              <motion.button
                onClick={() => router.push("/migrate/export")}
                whileHover={{ scale: 1.05 }}
                whileTap={{ scale: 0.95 }}
                className="flex w-full items-center justify-center gap-2 rounded-lg bg-accent px-6 py-3 font-semibold text-white transition-colors hover:bg-accent-dim"
              >
                Next: Export and Finalize
                <ChevronRight size={16} />
              </motion.button>
            </motion.div>
          </>
        ) : null}
      </div>
    </main>
  );
}
