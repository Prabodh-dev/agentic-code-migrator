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
 * True when a TypeScript goal gives this file a new extension.
 */
export function isRenameCandidate(path: string, goal: string): boolean {
  return targetsTypeScript(goal) && /\.(js|jsx|mjs|cjs)$/i.test(path);
}

/**
 * Returns the path the rewritten file should be written to. A .js file whose
 * rewrite contains JSX has to become .tsx to be valid TypeScript.
 */
export function renamedPath(path: string, goal: string, hasJsx = false): string {
  if (!isRenameCandidate(path, goal)) {
    return path;
  }
  return path.replace(/\.(js|jsx|mjs|cjs)$/i, (_, ext: string) => {
    const from = ext.toLowerCase();
    return `.${from === "js" && hasJsx ? "tsx" : RENAMES[from]}`;
  });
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
