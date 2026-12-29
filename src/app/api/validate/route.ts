import { NextResponse } from "next/server";
import { z } from "zod";
import {
  ApiError,
  assertWithinLimits,
  errorResponse,
  goalSchema,
  readBody,
} from "@/lib/api/respond";
import { headAndTail } from "@/lib/excerpt";
import { byteLength, isSafePath, isSupportedPath, MAX_REWRITE_BYTES } from "@/lib/limits";
import { generateJson } from "@/lib/llm/json";
import { ollamaProvider } from "@/lib/llm/ollama";
import { LlmError } from "@/lib/llm/types";
import { reviewNotes } from "@/lib/schemas";
import { findLeftovers } from "@/lib/validation/leftovers";
import { scoreFile } from "@/lib/validation/score";
import { checkSyntax } from "@/lib/validation/syntax";
import type { ValidationResult } from "@/lib/validation/types";

const requestSchema = z.object({
  path: z.string(),
  originalPath: z.string(),
  originalContent: z.string(),
  rewrittenContent: z.string(),
  migrationGoal: goalSchema,
});

const SHAPE = '{"issues": ["string"], "summary": "string"}';
const EXCERPT_CHARS = 5000;

/**
 * The model's opinion. It is optional: validation works without it.
 */
async function reviewWithModel(
  original: string,
  rewritten: string,
  goal: string,
  signal: AbortSignal,
) {
  try {
    return await generateJson(
      ollamaProvider(),
      {
        prompt: `Review a migrated file. Goal: ${JSON.stringify(goal)}
Long files are shortened in the middle; do not report that as a problem.

Original:
\`\`\`
${headAndTail(original, EXCERPT_CHARS)}
\`\`\`

Rewritten:
\`\`\`
${headAndTail(rewritten, EXCERPT_CHARS)}
\`\`\`

List missing imports, changed behaviour and unfinished migration. Use an empty list if there are none.
Respond with JSON of this shape: ${SHAPE}`,
        signal,
      },
      reviewNotes,
      SHAPE,
    );
  } catch (error) {
    if (error instanceof LlmError) return { unavailable: error.message };
    throw error;
  }
}

export async function POST(request: Request): Promise<NextResponse> {
  try {
    const { path, originalPath, originalContent, rewrittenContent, migrationGoal } =
      await readBody(request, requestSchema);

    assertWithinLimits([{ path: originalPath, content: originalContent }]);
    if (!isSafePath(path) || !isSupportedPath(path)) {
      throw new ApiError("Invalid path for the rewritten file.");
    }
    if (byteLength(rewrittenContent) > MAX_REWRITE_BYTES) {
      throw new ApiError("The rewritten file is too large to validate.", 413);
    }

    const empty = rewrittenContent.trim() === "";
    const syntax = checkSyntax(path, rewrittenContent);
    const leftovers = findLeftovers(path, rewrittenContent, migrationGoal);
    const review = empty
      ? { issues: [], summary: "" }
      : await reviewWithModel(originalContent, rewrittenContent, migrationGoal, request.signal);

    const notes =
      "unavailable" in review ? [] : review.issues.filter((issue) => issue.trim() !== "");
    const { score, passed } = scoreFile({
      empty,
      syntaxErrors: syntax.errors.length,
      leftovers: leftovers.length,
      modelNotes: notes.length,
    });

    const headline = empty
      ? "The rewritten file is empty."
      : syntax.errors.length > 0
        ? "Syntax errors found."
        : syntax.checked
          ? "Syntax check passed."
          : "No syntax check for this file type.";

    const result: ValidationResult = {
      path,
      passed,
      score,
      syntaxChecked: syntax.checked,
      issues: [...(empty ? ["Empty output"] : []), ...syntax.errors, ...leftovers],
      notes,
      summary:
        "unavailable" in review
          ? `${headline} Model review skipped: ${review.unavailable}`
          : `${headline} ${review.summary}`.trim(),
    };
    return NextResponse.json(result);
  } catch (error) {
    return errorResponse("validate", error);
  }
}
