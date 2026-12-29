const TYPESCRIPT_TARGET =
  /\b(?:to|into)\s+(?:(?:strict|modern|plain)\s+)?(?:typescript|tsx?)\b/i;

const RENAMES: Record<string, string> = {
  js: "ts",
  jsx: "tsx",
  mjs: "mts",
  cjs: "cts",
};

/**
 * True only when the goal moves code towards TypeScript. "From TypeScript to
 * JavaScript" mentions TypeScript but does not target it.
 */
export function targetsTypeScript(goal: string): boolean {
  return TYPESCRIPT_TARGET.test(goal);
}

/**
 * Returns the path the rewritten file should be written to.
 */
export function renamedPath(path: string, goal: string): string {
  if (!targetsTypeScript(goal)) {
    return path;
  }
  return path.replace(/\.(js|jsx|mjs|cjs)$/i, (_, ext: string) => `.${RENAMES[ext.toLowerCase()]}`);
}

/**
 * Keeps the original path when a rename would collide with another file.
 */
export function avoidCollision(
  originalPath: string,
  newPath: string,
  takenPaths: Iterable<string>,
): string {
  if (newPath === originalPath) {
    return newPath;
  }
  for (const taken of takenPaths) {
    if (taken !== originalPath && taken.toLowerCase() === newPath.toLowerCase()) {
      return originalPath;
    }
  }
  return newPath;
}
