import { extensionOf, type SourceFile } from "./files";

export const MAX_FILES = 50;
export const MAX_FILE_BYTES = 200 * 1024;
export const MAX_TOTAL_BYTES = 1024 * 1024;
export const MAX_GOAL_CHARS = 2000;
/** Rewritten code may grow (type annotations), so it gets more room. */
export const MAX_REWRITE_BYTES = 2 * MAX_FILE_BYTES;

export const SUPPORTED_EXTENSIONS = [
  "ts",
  "tsx",
  "js",
  "jsx",
  "mjs",
  "cjs",
  "mts",
  "cts",
  "json",
  "css",
  "md",
];

const encoder = new TextEncoder();

export function byteLength(text: string): number {
  return encoder.encode(text).length;
}

export function isSupportedPath(path: string): boolean {
  return SUPPORTED_EXTENSIONS.includes(extensionOf(path));
}

/**
 * True for relative, slash separated paths that stay inside their folder.
 */
export function isSafePath(path: string): boolean {
  if (!path || path.length > 500 || path.startsWith("/") || /[\\\0\r\n]/.test(path)) {
    return false;
  }
  return path.split("/").every((part) => part !== "" && part !== "." && part !== "..");
}

export type LimitViolation = { status: 400 | 413; message: string };

/**
 * Checks a set of files against the shared limits.
 */
export function findLimitViolation(files: SourceFile[]): LimitViolation | null {
  if (files.length === 0) {
    return { status: 400, message: "No files provided." };
  }
  if (files.length > MAX_FILES) {
    return { status: 400, message: `Too many files. The limit is ${MAX_FILES}.` };
  }

  const seen = new Set<string>();
  let total = 0;

  for (const file of files) {
    if (!isSafePath(file.path)) {
      return { status: 400, message: "A file has an invalid path." };
    }
    if (!isSupportedPath(file.path)) {
      return { status: 400, message: `Unsupported file type: ${file.path}` };
    }
    if (seen.has(file.path)) {
      return { status: 400, message: `Duplicate file path: ${file.path}` };
    }
    seen.add(file.path);

    const size = byteLength(file.content);
    if (size > MAX_FILE_BYTES) {
      return {
        status: 413,
        message: `${file.path} is larger than the ${MAX_FILE_BYTES / 1024} KB per file limit.`,
      };
    }
    total += size;
  }

  if (total > MAX_TOTAL_BYTES) {
    return { status: 413, message: "The files are larger than the 1 MB total limit." };
  }
  return null;
}
