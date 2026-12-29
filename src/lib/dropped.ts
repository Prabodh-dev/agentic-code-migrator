import type { IncomingFile } from "./upload";

/**
 * Wraps a browser File, keeping the folder path when the picker provides one.
 */
export function toIncoming(file: File, path?: string): IncomingFile {
  return {
    path: path ?? (file.webkitRelativePath || file.name),
    size: file.size,
    read: () => file.text(),
  };
}

function readBatch(reader: FileSystemDirectoryReader): Promise<FileSystemEntry[]> {
  return new Promise((resolve, reject) => reader.readEntries(resolve, reject));
}

async function walk(entry: FileSystemEntry, out: IncomingFile[]): Promise<void> {
  const path = entry.fullPath.replace(/^\//, "");

  if (entry.isFile) {
    const file = await new Promise<File>((resolve, reject) =>
      (entry as FileSystemFileEntry).file(resolve, reject),
    );
    out.push(toIncoming(file, path));
    return;
  }

  // Dependency folders are huge and never wanted.
  if (entry.name === "node_modules" || entry.name === ".git") {
    return;
  }

  const reader = (entry as FileSystemDirectoryEntry).createReader();
  // readEntries returns results in batches until it yields an empty one.
  for (let batch = await readBatch(reader); batch.length > 0; batch = await readBatch(reader)) {
    for (const child of batch) {
      await walk(child, out);
    }
  }
}

/**
 * Collects the files of a drop event, including the contents of folders.
 */
export async function collectDropped(data: DataTransfer): Promise<IncomingFile[]> {
  // Entries must be taken before the first await; the list is cleared afterwards.
  const entries = Array.from(data.items)
    .map((item) => item.webkitGetAsEntry?.())
    .filter((entry): entry is FileSystemEntry => Boolean(entry));

  if (entries.length === 0) {
    return Array.from(data.files).map((file) => toIncoming(file));
  }

  const out: IncomingFile[] = [];
  for (const entry of entries) {
    await walk(entry, out);
  }
  return out;
}
