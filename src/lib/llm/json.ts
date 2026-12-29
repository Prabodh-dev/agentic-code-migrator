import type { z } from "zod";
import { LlmError, type GenerateRequest, type LlmProvider } from "./types";

function parse<T>(text: string, schema: z.ZodType<T>): T | null {
  let value: unknown;
  try {
    value = JSON.parse(text);
  } catch {
    return null;
  }
  const result = schema.safeParse(value);
  return result.success ? result.data : null;
}

/**
 * Asks for JSON, validates its shape, and retries once before giving up.
 */
export async function generateJson<T>(
  provider: LlmProvider,
  request: GenerateRequest,
  schema: z.ZodType<T>,
  shape: string,
): Promise<T> {
  const attempts = [
    request.prompt,
    `${request.prompt}\n\nReturn only valid JSON matching this shape:\n${shape}`,
  ];

  for (const prompt of attempts) {
    const answer = await provider.generate({ ...request, prompt, json: true });
    const parsed = parse(answer, schema);
    if (parsed !== null) {
      return parsed;
    }
  }
  throw new LlmError("The model did not return valid JSON, even after a retry.");
}
