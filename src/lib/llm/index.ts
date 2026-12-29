import { claudeProvider } from "./claude";
import { ollamaProvider } from "./ollama";
import type { LlmProvider, ProviderId } from "./types";

export function getProvider(id: ProviderId): LlmProvider {
  return id === "claude" ? claudeProvider() : ollamaProvider();
}
