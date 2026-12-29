import Anthropic from "@anthropic-ai/sdk";
import { claudeConfig } from "@/lib/config";
import { LlmError, TRUNCATED_MESSAGE, type GenerateRequest, type LlmProvider } from "./types";

export function claudeStatus() {
  const { apiKey, model } = claudeConfig();
  return { configured: apiKey !== "", model };
}

/**
 * Maps SDK errors to short messages. The original message is never passed on
 * because it can echo request details.
 */
function toLlmError(error: unknown): LlmError {
  if (error instanceof LlmError) {
    return error;
  }
  // Subclasses come before their parents.
  if (error instanceof Anthropic.APIUserAbortError) {
    return new LlmError("The request was cancelled.", 499);
  }
  if (error instanceof Anthropic.APIConnectionTimeoutError) {
    return new LlmError("Claude took too long to answer.", 504);
  }
  if (error instanceof Anthropic.APIConnectionError) {
    return new LlmError("Could not connect to the Claude API.", 503);
  }
  if (
    error instanceof Anthropic.AuthenticationError ||
    error instanceof Anthropic.PermissionDeniedError
  ) {
    return new LlmError("Claude rejected the API key. Check ANTHROPIC_API_KEY.", 502);
  }
  if (error instanceof Anthropic.NotFoundError) {
    return new LlmError("Claude does not know this model. Check ANTHROPIC_MODEL.", 502);
  }
  if (error instanceof Anthropic.RateLimitError) {
    return new LlmError("Claude rate limit reached. Wait a moment and retry.", 429);
  }
  if (error instanceof Anthropic.APIError && (error.status === 529 || error.status === 503)) {
    return new LlmError("Claude is overloaded. Try again shortly.", 503);
  }
  return new LlmError("The Claude request failed.", 502);
}

async function generate({ prompt, signal }: GenerateRequest): Promise<string> {
  const { apiKey, model, maxTokens, timeoutMs } = claudeConfig();
  if (!apiKey) {
    throw new LlmError("Claude is not configured. Set ANTHROPIC_API_KEY and restart.", 400);
  }

  const client = new Anthropic({
    apiKey,
    authToken: null,
    timeout: timeoutMs,
    maxRetries: 1,
    // Debug logging would print file contents.
    logLevel: "off",
  });

  try {
    // Sampling parameters are left out: current models reject them.
    const message = await client.messages.create(
      { model, max_tokens: maxTokens, messages: [{ role: "user", content: prompt }] },
      { signal },
    );

    if (message.stop_reason === "max_tokens") {
      throw new LlmError(TRUNCATED_MESSAGE, 413);
    }
    if (message.stop_reason === "refusal") {
      throw new LlmError("Claude declined to process this file.", 422);
    }
    return message.content
      .map((block) => (block.type === "text" ? block.text : ""))
      .join("");
  } catch (error) {
    throw toLlmError(error);
  }
}

export function claudeProvider(): LlmProvider {
  return { id: "claude", model: claudeConfig().model, generate };
}
