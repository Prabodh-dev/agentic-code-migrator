import { extensionOf, type SourceFile } from "./files";

const CODE_EXTENSIONS = new Set(["ts", "tsx", "js", "jsx", "mjs", "cjs", "mts", "cts"]);

export function isCodePath(path: string): boolean {
  return CODE_EXTENSIONS.has(extensionOf(path));
}

/**
 * Splits the upload into files to rewrite and files to leave as they are. JSON,
 * CSS and Markdown are only rewritten on request.
 */
export function selectForRewrite(files: SourceFile[], includeOtherFiles: boolean) {
  const selected: SourceFile[] = [];
  const unchanged: SourceFile[] = [];

  for (const file of files) {
    (includeOtherFiles || isCodePath(file.path) ? selected : unchanged).push(file);
  }
  return { selected, unchanged };
}
