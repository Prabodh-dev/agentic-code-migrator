const WINDOW_MS = 60 * 60 * 1000;
const hits = new Map<string, number[]>();

export function clientKey(headers: Headers): string {
  return headers.get("x-forwarded-for")?.split(",")[0].trim() || headers.get("x-real-ip") || "local";
}

/**
 * Sliding one hour window kept in memory. Returns the seconds to wait when the
 * caller is over the limit, otherwise 0.
 */
export function takeToken(key: string, limit: number, now = Date.now()): number {
  const recent = (hits.get(key) ?? []).filter((time) => now - time < WINDOW_MS);

  if (recent.length >= limit) {
    hits.set(key, recent);
    return Math.ceil((recent[0] + WINDOW_MS - now) / 1000);
  }
  recent.push(now);
  hits.set(key, recent);
  return 0;
}

export function resetRateLimit(): void {
  hits.clear();
}
