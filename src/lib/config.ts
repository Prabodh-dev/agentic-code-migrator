/**
 * Server settings, read from the environment on each call so tests and
 * restarts pick up changes. Empty values count as unset.
 */
function text(name: string, fallback: string): string {
  return process.env[name]?.trim() || fallback;
}

function positiveInt(name: string, fallback: number): number {
  const value = Number(process.env[name]);
  return Number.isInteger(value) && value > 0 ? value : fallback;
}

export function ollamaConfig() {
  return {
    url: text("OLLAMA_API", "http://localhost:11434").replace(/\/+$/, ""),
    model: text("OLLAMA_MODEL", "codellama:7b"),
    numCtx: positiveInt("OLLAMA_NUM_CTX", 8192),
    numPredict: positiveInt("OLLAMA_NUM_PREDICT", 4096),
    // Node's fetch gives up waiting for headers after five minutes.
    timeoutMs: 290_000,
  };
}

export function claudeConfig() {
  return {
    apiKey: text("ANTHROPIC_API_KEY", ""),
    model: text("ANTHROPIC_MODEL", "claude-sonnet-5-5"),
    maxTokens: 16_000,
    timeoutMs: 240_000,
  };
}

export function rateLimitPerHour(): number {
  return positiveInt("RATE_LIMIT_PER_HOUR", 30);
}
