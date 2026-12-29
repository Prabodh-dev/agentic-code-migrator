import { z } from "zod";
import { ollamaConfig } from "@/lib/config";
import { LlmError, TRUNCATED_MESSAGE, type GenerateRequest, type LlmProvider } from "./types";

const generateResponse = z.object({
  response: z.string(),
  done_reason: z.string().optional(),
});

const tagsResponse = z.object({
  models: z.array(z.object({ name: z.string() })),
});

/** A rough token estimate that errs on the high side for source code. */
function estimateTokens(text: string): number {
  return Math.ceil(text.length / 3.5);
}

async function generate(request: GenerateRequest): Promise<string> {
  const { prompt, temperature = 0.3, json, signal, expectedOutput = "" } = request;
  const { url, model, numCtx, numPredict, timeoutMs } = ollamaConfig();

  // When the context overflows, Ollama silently drops the oldest text, which
  // would rewrite only part of a file.
  if (estimateTokens(prompt) + estimateTokens(expectedOutput) > numCtx - 256) {
    throw new LlmError(
      "The file is too large for the current context size. Raise OLLAMA_NUM_CTX or use a smaller file.",
      413,
    );
  }

  const timeout = AbortSignal.timeout(timeoutMs);
  let response: Response;

  try {
    response = await fetch(`${url}/api/generate`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        model,
        prompt,
        stream: false,
        ...(json ? { format: "json" } : {}),
        options: { temperature, num_ctx: numCtx, num_predict: numPredict },
      }),
      signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
    });
  } catch {
    if (signal?.aborted) {
      throw new LlmError("The request was cancelled.", 499);
    }
    if (timeout.aborted) {
      throw new LlmError("Ollama took too long to answer.", 504);
    }
    throw new LlmError("Ollama is not reachable. Start it with: ollama serve", 503);
  }

  if (response.status === 404) {
    throw new LlmError(`Model ${model} is not installed. Run: ollama pull ${model}`, 503);
  }
  if (!response.ok) {
    throw new LlmError(`Ollama returned an error (HTTP ${response.status}).`);
  }

  const body = generateResponse.safeParse(await response.json().catch(() => null));
  if (!body.success) {
    throw new LlmError("Ollama sent a response that could not be read.");
  }
  if (body.data.done_reason === "length") {
    throw new LlmError(TRUNCATED_MESSAGE, 413);
  }
  return body.data.response;
}

export function ollamaProvider(): LlmProvider {
  return { id: "ollama", model: ollamaConfig().model, generate };
}

/**
 * Reports whether Ollama answers and whether the configured model is pulled.
 */
export async function ollamaStatus() {
  const { url, model } = ollamaConfig();
  const wanted = model.includes(":") ? model : `${model}:latest`;

  try {
    const response = await fetch(`${url}/api/tags`, {
      signal: AbortSignal.timeout(3000),
      cache: "no-store",
    });
    if (!response.ok) {
      return { reachable: false, model, modelInstalled: false };
    }
    const body = tagsResponse.safeParse(await response.json());
    const modelInstalled =
      body.success && body.data.models.some((entry) => entry.name === wanted);
    return { reachable: true, model, modelInstalled };
  } catch {
    return { reachable: false, model, modelInstalled: false };
  }
}
