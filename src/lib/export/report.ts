import type { AnalysisResult } from "@/lib/analysis/types";
import type { SourceFile } from "@/lib/files";
import type { RewriteRecord } from "@/lib/rewrite";
import { selectForRewrite } from "@/lib/selection";
import type { SkippedFile } from "@/lib/upload";
import type { ValidationResult } from "@/lib/validation/types";
import type { MigrationPlan } from "@/store/migrationStore";

export type ReportInput = {
  migrationGoal: string;
  files: SourceFile[];
  skipped: SkippedFile[];
  rewrites: Record<string, RewriteRecord>;
  includeOtherFiles: boolean;
  validations: Record<string, ValidationResult>;
  analysisResult: AnalysisResult | null;
  migrationPlan: MigrationPlan | null;
};

/** The successful rewrites of the selected files, in upload order. */
export function migratedRecords({
  files,
  rewrites,
  includeOtherFiles,
}: Pick<ReportInput, "files" | "rewrites" | "includeOtherFiles">) {
  return selectForRewrite(files, includeOtherFiles)
    .selected.map((file) => rewrites[file.path])
    .filter((record): record is RewriteRecord => record?.status === "done");
}

export function averageScore(results: ValidationResult[]): number | null {
  if (results.length === 0) return null;
  return Math.round(results.reduce((sum, result) => sum + result.score, 0) / results.length);
}

const list = (items: string[]) => items.map((item) => `- ${item}`).join("\n") || "None";

function validationLine(path: string, result: ValidationResult): string {
  const details = [...result.issues, ...result.notes.map((note) => `model note: ${note}`)];
  return [
    `- ${path}: ${result.passed ? "passed" : "failed"}, score ${result.score}`,
    ...details.map((detail) => `  - ${detail}`),
  ].join("\n");
}

export function buildReport(input: ReportInput): string {
  const { files, rewrites, validations, skipped, analysisResult, migrationPlan } = input;
  const migrated = migratedRecords(input);
  const { selected, unchanged } = selectForRewrite(files, input.includeOtherFiles);
  const renamed = migrated.filter((record) => record.path !== record.originalPath);
  const engines = [...new Set(migrated.map((record) => `${record.provider} (${record.model})`))];

  const notMigrated = [
    ...selected
      .filter((file) => rewrites[file.path]?.status !== "done")
      .map((file) => `${file.path}: ${rewrites[file.path]?.error ?? "not attempted"}`),
    ...skipped.map((entry) => `${entry.path}: skipped at upload, ${entry.reason}`),
  ];

  const validated = migrated.filter((record) => validations[record.originalPath]);
  const average = averageScore(validated.map((record) => validations[record.originalPath]));

  return `# Migration Report

## Summary
- Goal: ${input.migrationGoal}
- Rewritten by: ${engines.join(", ") || "nothing was rewritten"}
- Files migrated: ${migrated.length} of ${selected.length}
- Complexity: ${analysisResult?.overallComplexity ?? "not analyzed"}
- Estimated manual effort: ${analysisResult?.estimatedEffort ?? "not analyzed"}

## Migrated files
${list(migrated.map((record) => record.path))}

## Renamed files
${list(renamed.map((record) => `${record.originalPath} to ${record.path}`))}

## Not migrated
${list(notMigrated)}

## Not changed
${list(unchanged.map((file) => file.path))}

## Validation
Average score: ${average === null ? "not validated" : average}
${validated.map((record) => validationLine(record.path, validations[record.originalPath])).join("\n")}

## Patterns detected
${list(analysisResult?.codePatterns ?? [])}

## Migration plan
${
  migrationPlan?.steps
    .map((step) => `\n### Step ${step.stepNumber}: ${step.title}\n${step.description}`)
    .join("\n") ?? "No plan generated"
}
`;
}
