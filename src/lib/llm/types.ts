export const PROVIDER_IDS = ["ollama", "claude"] as const;

export type ProviderId = (typeof PROVIDER_IDS)[number];

export type GenerateRequest = {
  prompt: string;
  temperature?: number;
  /** Ask for a JSON document instead of free text. */
  json?: boolean;
  /** Text about as long as the expected answer, so room can be reserved. */
  expectedOutput?: string;
  signal?: AbortSignal;
};

export type LlmProvider = {
  id: ProviderId;
  model: string;
  generate: (request: GenerateRequest) => Promise<string>;
};

/**
 * An error whose message is safe to show to the user.
 */
export class LlmError extends Error {
  constructor(
    message: string,
    readonly status: number = 502,
  ) {
    super(message);
    this.name = "LlmError";
  }
}

export const TRUNCATED_MESSAGE =
  "Output was cut off; the file is too large for the current context size.";
