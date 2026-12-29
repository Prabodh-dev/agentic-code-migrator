import type { SourceFile } from "./files";

export const OMITTED = "\n/* ... middle of the file omitted ... */\n";

/**
 * Keeps the start and the end of long text, so a prompt stays bounded.
 */
export function headAndTail(text: string, limit: number): string {
  if (text.length <= limit) return text;
  const head = Math.ceil(limit * 0.65);
  return `${text.slice(0, head)}${OMITTED}${text.slice(-(limit - head))}`;
}

const FILE_LINES = 40;
const FILE_CHARS = 1500;
const TOTAL_CHARS = 8000;

/**
 * The imports of a file followed by its first lines.
 */
function previewOf(content: string): string {
  const lines = content.split("\n");
  const laterImports = lines
    .slice(FILE_LINES)
    .filter((line) => /^\s*import\s|\brequire\s*\(/.test(line));
  return [...laterImports, ...lines.slice(0, FILE_LINES)].join("\n").slice(0, FILE_CHARS);
}

/**
 * Splits the character budget evenly. Files that need less than their share
 * leave the rest to the others.
 */
export function planExcerpts(files: SourceFile[], budget = TOTAL_CHARS) {
  const previews = files.map((file) => ({ path: file.path, text: previewOf(file.content) }));
  const bySize = [...previews].sort((a, b) => a.text.length - b.text.length);
  let remaining = budget;

  bySize.forEach((preview, index) => {
    const share = Math.floor(remaining / (bySize.length - index));
    preview.text = preview.text.slice(0, share);
    remaining -= preview.text.length;
  });

  return previews;
}
