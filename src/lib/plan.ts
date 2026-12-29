import { baseName } from "./files";

/**
 * Maps file names written by the model onto real uploaded paths: an exact
 * match ignoring case first, then an unambiguous file name. Unknown names are
 * dropped, and a step left with none applies to all files.
 */
export function normalizeAffectedFiles(named: string[], paths: string[]): string[] {
  const matches = new Set<string>();

  for (const raw of named) {
    const wanted = raw.trim().replace(/^\.?\//, "").toLowerCase();
    const exact = paths.find((path) => path.toLowerCase() === wanted);
    if (exact) {
      matches.add(exact);
      continue;
    }
    const sameName = paths.filter((path) => baseName(path).toLowerCase() === baseName(wanted));
    if (sameName.length === 1) {
      matches.add(sameName[0]);
    }
  }

  return matches.size > 0 ? paths.filter((path) => matches.has(path)) : [...paths];
}
