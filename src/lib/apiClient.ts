export class RequestError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
    this.name = "RequestError";
  }
}

/** A JSON route may ask the model twice, so allow two full attempts. */
const TIMEOUT_MS = 600_000;

/**
 * Posts JSON and surfaces the API's own error message.
 */
export async function postJson<T>(url: string, body: unknown, signal?: AbortSignal): Promise<T> {
  const timeout = AbortSignal.timeout(TIMEOUT_MS);
  let response: Response;

  try {
    response = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
      signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
    });
  } catch {
    if (signal?.aborted) throw new RequestError("Cancelled.", 499);
    if (timeout.aborted) throw new RequestError("The request timed out.", 504);
    throw new RequestError("Could not reach the app server.", 0);
  }

  const data: unknown = await response.json().catch(() => null);
  if (!response.ok) {
    const message = (data as { error?: unknown } | null)?.error;
    throw new RequestError(
      typeof message === "string" ? message : `Request failed (HTTP ${response.status}).`,
      response.status,
    );
  }
  return data as T;
}

export function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : "Unknown error";
}
