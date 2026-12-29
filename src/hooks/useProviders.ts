"use client";

import { useEffect, useState } from "react";

export type ProviderStatus = {
  ollama: { reachable: boolean; model: string; modelInstalled: boolean };
  claude: { configured: boolean; model: string };
};

export function useProviders(): ProviderStatus | null {
  const [status, setStatus] = useState<ProviderStatus | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    fetch("/api/providers", { signal: controller.signal })
      .then((response) => (response.ok ? response.json() : null))
      .then(setStatus)
      .catch(() => {});
    return () => controller.abort();
  }, []);

  return status;
}

/** What the user should do about Ollama, or null when it is ready. */
export function ollamaProblem(status: ProviderStatus | null): string | null {
  if (!status) return null;
  const { reachable, modelInstalled, model } = status.ollama;
  if (!reachable) return "Ollama not reachable, start it with ollama serve";
  if (!modelInstalled) return `model ${model} not installed, run ollama pull ${model}`;
  return null;
}
