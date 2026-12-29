import { NextResponse } from "next/server";
import { z } from "zod";
import { clientKey, takeToken } from "@/lib/api/rateLimit";
import {
  ApiError,
  assertWithinLimits,
  errorResponse,
  goalSchema,
  readBody,
} from "@/lib/api/respond";
import { rateLimitPerHour } from "@/lib/config";
import { baseName } from "@/lib/files";
import { containsJsx } from "@/lib/jsx";
import { cleanCode } from "@/lib/llm/clean";
import { getProvider } from "@/lib/llm";
import { LlmError, PROVIDER_IDS } from "@/lib/llm/types";
import { isRenameCandidate, renamedPath } from "@/lib/rename";

const requestSchema = z.object({
  path: z.string(),
  content: z.string().min(1),
  migrationGoal: goalSchema,
  context: z.string().max(4000).default(""),
  provider: z.enum(PROVIDER_IDS).default("ollama"),
});

export async function POST(request: Request): Promise<NextResponse> {
  try {
    const body = await readBody(request, requestSchema);
    const { path, content, migrationGoal, context } = body;
    assertWithinLimits([{ path, content }]);

    // Only Claude costs money per request, so local rewrites are not limited.
    const retryAfter =
      body.provider === "claude"
        ? takeToken(clientKey(request.headers), rateLimitPerHour())
        : 0;
    if (retryAfter > 0) {
      const minutes = Math.ceil(retryAfter / 60);
      const response = errorResponse(
        "migrate",
        new ApiError(`Claude rewrite limit reached. Try again in ${minutes} minutes.`, 429),
      );
      response.headers.set("Retry-After", String(retryAfter));
      return response;
    }

    const provider = getProvider(body.provider);

    const answer = await provider.generate({
      prompt: `Rewrite this file for the following goal: ${JSON.stringify(migrationGoal)}

File: ${path}${
        isRenameCandidate(path, migrationGoal)
          ? " (it will become a TypeScript file; the extension is chosen after the rewrite)"
          : ""
      }
Plan notes: ${context || "none"}

\`\`\`
${content}
\`\`\`

Reply with the complete rewritten file and nothing else: no explanations and no markdown.`,
      temperature: 0.2,
      expectedOutput: content,
      signal: request.signal,
    });

    let rewrittenCode: string;
    try {
      rewrittenCode = cleanCode(answer, path);
    } catch {
      throw new LlmError("The model returned no code.");
    }

    return NextResponse.json({
      originalPath: path,
      originalName: baseName(path),
      path: renamedPath(path, migrationGoal, containsJsx(rewrittenCode)),
      rewrittenCode,
      provider: provider.id,
      model: provider.model,
    });
  } catch (error) {
    return errorResponse("migrate", error);
  }
}
