import { NextResponse } from "next/server";
import { z } from "zod";
import { analyzeFile, overallComplexity } from "@/lib/analysis/static";
import { assertWithinLimits, errorResponse, filesSchema, goalSchema, readBody } from "@/lib/api/respond";
import { planExcerpts } from "@/lib/excerpt";
import { generateJson } from "@/lib/llm/json";
import { ollamaProvider } from "@/lib/llm/ollama";
import { normalizeAffectedFiles } from "@/lib/plan";
import { planNotes } from "@/lib/schemas";

const requestSchema = z.object({
  files: filesSchema,
  migrationGoal: goalSchema,
  codePatterns: z.array(z.string().max(200)).max(50).default([]),
});

const SHAPE = `{"steps": [{"title": "string", "description": "string", "affectedFiles": ["path"], "changes": ["string"], "reasoning": "string", "estimatedTime": "string"}], "overallStrategy": "string"}`;

export async function POST(request: Request): Promise<NextResponse> {
  try {
    const { files, migrationGoal, codePatterns } = await readBody(request, requestSchema);
    assertWithinLimits(files);

    const excerpts = planExcerpts(files)
      .map(({ path, text }) => `--- ${path}\n${text}`)
      .join("\n\n");

    const notes = await generateJson(
      ollamaProvider(),
      {
        prompt: `Create an ordered migration plan. Goal: ${JSON.stringify(migrationGoal)}
Overall complexity: ${overallComplexity(files.map(analyzeFile))}
Patterns: ${codePatterns.join(", ") || "none listed"}

Each file below is shown as its imports and first lines:

${excerpts}

Use the file paths exactly as written above.
Respond with JSON of this shape: ${SHAPE}`,
        signal: request.signal,
      },
      planNotes,
      SHAPE,
    );

    const paths = files.map((file) => file.path);
    const steps = notes.steps.map((step, index) => ({
      ...step,
      stepNumber: index + 1,
      affectedFiles: normalizeAffectedFiles(step.affectedFiles, paths),
    }));

    return NextResponse.json({
      steps,
      totalSteps: steps.length,
      overallStrategy: notes.overallStrategy,
    });
  } catch (error) {
    return errorResponse("plan", error);
  }
}
