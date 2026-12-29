export type SourceFile = {
  path: string;
  content: string;
};

/**
 * Returns the last segment of a slash separated path.
 */
export function baseName(path: string): string {
  return path.slice(path.lastIndexOf("/") + 1);
}

/**
 * Returns the lower-cased extension without the dot, or an empty string.
 */
export function extensionOf(path: string): string {
  const name = baseName(path);
  const dot = name.lastIndexOf(".");
  return dot === -1 ? "" : name.slice(dot + 1).toLowerCase();
}
