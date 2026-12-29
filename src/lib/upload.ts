import {
  isSafePath,
  isSupportedPath,
  byteLength,
  MAX_FILE_BYTES,
  MAX_FILES,
  MAX_TOTAL_BYTES,
} from "./limits";
import type { SourceFile } from "./files";

export type IncomingFile = {
  path: string;
  size: number;
  read: () => Promise<string>;
};

export type SkippedFile = { path: string; reason: string };

export type IntakeResult = {
  files: SourceFile[];
  skipped: SkippedFile[];
};

/**
 * Adds incoming files to the current selection and explains every rejection.
 * Files are identified by path, so equal names in different folders are kept.
 */
export async function intakeFiles(
  current: SourceFile[],
  incoming: IncomingFile[],
): Promise<IntakeResult> {
  const files = [...current];
  const skipped: SkippedFile[] = [];
  const paths = new Set(files.map((file) => file.path));
  let total = files.reduce((sum, file) => sum + byteLength(file.content), 0);

  for (const item of incoming) {
    const skip = (reason: string) => skipped.push({ path: item.path, reason });

    if (/(^|\/)(node_modules|\.git)\//.test(item.path)) {
      skip("inside node_modules or .git");
    } else if (!isSafePath(item.path)) {
      skip("invalid path");
    } else if (!isSupportedPath(item.path)) {
      skip("unsupported extension");
    } else if (paths.has(item.path)) {
      skip("duplicate path");
    } else if (item.size > MAX_FILE_BYTES) {
      skip(`larger than ${MAX_FILE_BYTES / 1024} KB`);
    } else if (files.length >= MAX_FILES) {
      skip(`over the limit of ${MAX_FILES} files`);
    } else {
      let content: string;
      try {
        content = await item.read();
      } catch {
        skip("could not be read");
        continue;
      }

      const size = byteLength(content);
      if (content.trim() === "") {
        skip("empty file");
      } else if (size > MAX_FILE_BYTES) {
        skip(`larger than ${MAX_FILE_BYTES / 1024} KB`);
      } else if (total + size > MAX_TOTAL_BYTES) {
        skip("over the 1 MB total limit");
      } else {
        files.push({ path: item.path, content });
        paths.add(item.path);
        total += size;
      }
    }
  }

  return { files, skipped };
}
