import { NextResponse } from "next/server";
import { z } from "zod";
import { LlmError } from "@/lib/llm/types";
import { findLimitViolation, MAX_GOAL_CHARS } from "@/lib/limits";
import type { SourceFile } from "@/lib/files";

/** JSON escaping can inflate 1 MB of source several times over. */
const MAX_BODY_BYTES = 8 * 1024 * 1024;

export class ApiError extends Error {
  constructor(
    message: string,
    readonly status = 400,
  ) {
    super(message);
    this.name = "ApiError";
  }
}

export const goalSchema = z.string().trim().min(1).max(MAX_GOAL_CHARS);
export const filesSchema = z.array(z.object({ path: z.string(), content: z.string() }));

async function readText(request: Request): Promise<string> {
  const reader = request.body?.getReader();
  if (!reader) return "";

  const decoder = new TextDecoder();
  let size = 0;
  let text = "";

  for (let chunk = await reader.read(); !chunk.done; chunk = await reader.read()) {
    size += chunk.value.byteLength;
    if (size > MAX_BODY_BYTES) {
      await reader.cancel();
      throw new ApiError("The request is too large.", 413);
    }
    text += decoder.decode(chunk.value, { stream: true });
  }
  return text + decoder.decode();
}

/**
 * Reads a JSON body with a size cap and validates its shape.
 */
export async function readBody<T>(request: Request, schema: z.ZodType<T>): Promise<T> {
  // Another website can post plain text to localhost without asking. A JSON
  // content type makes the browser check first, and that check fails.
  if (!request.headers.get("content-type")?.startsWith("application/json")) {
    throw new ApiError("Send the request as application/json.", 415);
  }

  const text = await readText(request);
  let value: unknown;
  try {
    value = JSON.parse(text);
  } catch {
    throw new ApiError("The request body is not valid JSON.");
  }

  const result = schema.safeParse(value);
  if (!result.success) {
    const field = result.error.issues[0]?.path.join(".") || "body";
    throw new ApiError(`Missing or invalid field: ${field}.`);
  }
  return result.data;
}

export function assertWithinLimits(files: SourceFile[]): void {
  const violation = findLimitViolation(files);
  if (violation) {
    throw new ApiError(violation.message, violation.status);
  }
}

/**
 * Builds a `{ error }` response. Only messages written for users are passed on,
 * and nothing from the request is logged.
 */
export function errorResponse(route: string, error: unknown): NextResponse {
  if (error instanceof ApiError || error instanceof LlmError) {
    return NextResponse.json({ error: error.message }, { status: error.status });
  }
  console.error(`${route} failed: ${error instanceof Error ? error.name : "unknown error"}`);
  return NextResponse.json({ error: "Something went wrong on the server." }, { status: 500 });
}
