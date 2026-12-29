import ts from "typescript";
import { extensionOf } from "@/lib/files";

export type SyntaxResult = {
  /** False for file types without a parser here (css, md). */
  checked: boolean;
  errors: string[];
};

const SCRIPT = new Set(["ts", "tsx", "js", "jsx", "mts", "cts", "mjs", "cjs"]);

function describe(diagnostic: ts.Diagnostic): string {
  const message = ts.flattenDiagnosticMessageText(diagnostic.messageText, " ");
  if (!diagnostic.file || diagnostic.start === undefined) return message;
  const { line } = diagnostic.file.getLineAndCharacterOfPosition(diagnostic.start);
  return `Line ${line + 1}: ${message}`;
}

/**
 * Parses the file without type checking it.
 */
export function checkSyntax(path: string, content: string): SyntaxResult {
  const extension = extensionOf(path);

  if (extension === "json") {
    try {
      JSON.parse(content);
      return { checked: true, errors: [] };
    } catch (error) {
      return { checked: true, errors: [`Invalid JSON: ${(error as Error).message}`] };
    }
  }

  if (!SCRIPT.has(extension)) {
    return { checked: false, errors: [] };
  }

  const jsx = ["tsx", "jsx", "js"].includes(extension);

  // The compiler picks the script kind (TS, TSX, JS, JSX) from the file name.
  const { diagnostics = [] } = ts.transpileModule(content, {
    fileName: `check.${extension}`,
    reportDiagnostics: true,
    compilerOptions: {
      target: ts.ScriptTarget.ESNext,
      module: ts.ModuleKind.ESNext,
      ...(jsx ? { jsx: ts.JsxEmit.Preserve } : {}),
      allowJs: true,
    },
  });

  return { checked: true, errors: diagnostics.map(describe) };
}
