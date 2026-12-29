import ts from "typescript";
import { extensionOf, type SourceFile } from "@/lib/files";
import type { ComplexityLevel, FileAnalysis } from "./types";

const LANGUAGES: Record<string, string> = {
  ts: "typescript",
  tsx: "typescript",
  mts: "typescript",
  cts: "typescript",
  js: "javascript",
  jsx: "javascript",
  mjs: "javascript",
  cjs: "javascript",
  json: "json",
  css: "css",
  md: "markdown",
};

const PATTERNS: Array<[string, RegExp]> = [
  ["class-components", /class\s+\w+\s+extends\s+(?:React\.)?(?:Pure)?Component\b/],
  ["classes", /\bclass\s+\w+/],
  ["react-hooks", /\buse(?:State|Effect|Context|Reducer|Ref|Memo|Callback)\s*\(/],
  ["async-await", /\basync\b|\bawait\b/],
  ["commonjs", /\brequire\s*\(|\bmodule\.exports\b|\bexports\.\w+\s*=/],
  ["es-modules", /^\s*(?:import|export)\s/m],
  ["jsx", /<\/[A-Za-z][\w.]*>|<[A-Z][\w.]*[^<>]*\/>/],
];

const CODE_LANGUAGES = new Set(["typescript", "javascript"]);
const LEVELS: ComplexityLevel[] = ["low", "medium", "high"];
const EFFORT_WEIGHT: Record<ComplexityLevel, number> = { low: 1, medium: 1.5, high: 2 };

export function countLines(content: string): number {
  if (content === "") return 0;
  return content.replace(/\r?\n$/, "").split("\n").length;
}

/**
 * Size sets the base level (over 100 lines is medium, over 300 is high). Heavy
 * branching or many imports raise it by one.
 */
function complexityOf(lines: number, imports: number, branches: number): ComplexityLevel {
  let level = lines > 300 ? 2 : lines > 100 ? 1 : 0;
  if (imports > 15 || branches > 30) level += 1;
  return LEVELS[Math.min(level, 2)];
}

export function analyzeFile({ path, content }: SourceFile): FileAnalysis {
  const language = LANGUAGES[extensionOf(path)] ?? "other";
  const isCode = CODE_LANGUAGES.has(language);
  const lines = countLines(content);
  const imports = isCode ? ts.preProcessFile(content, true, true).importedFiles.length : 0;
  const branches = isCode
    ? (content.match(/\b(?:if|for|while|case|catch)\b|&&|\|\||\?\?/g) ?? []).length
    : 0;

  return {
    path,
    language,
    lines,
    imports,
    complexity: complexityOf(lines, imports, branches),
    keyPatterns: isCode
      ? PATTERNS.filter(([, pattern]) => pattern.test(content)).map(([name]) => name)
      : [],
  };
}

export function overallComplexity(files: FileAnalysis[]): ComplexityLevel {
  const total = files.reduce((sum, file) => sum + file.lines, 0);
  if (total > 1500 || files.some((file) => file.complexity === "high")) return "high";
  if (total > 400 || files.some((file) => file.complexity === "medium")) return "medium";
  return "low";
}

/**
 * Time to migrate and review by hand: for each file, 15 minutes per 100 lines
 * times a complexity weight (1, 1.5 or 2), with at least 5 minutes per file.
 */
export function estimateEffort(files: FileAnalysis[]): string {
  const minutes = files.reduce(
    (sum, file) => sum + Math.max(5, (file.lines / 100) * 15 * EFFORT_WEIGHT[file.complexity]),
    0,
  );

  if (minutes < 60) return `about ${Math.round(minutes / 5) * 5} minutes`;
  const hours = Math.round(minutes / 30) / 2;
  if (hours < 8) return `about ${hours} hour${hours === 1 ? "" : "s"}`;
  const days = Math.round(hours / 4) / 2;
  return `about ${days} working day${days === 1 ? "" : "s"}`;
}
