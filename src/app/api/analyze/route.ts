import { NextResponse } from "next/server";
import { z } from "zod";
import { analyzeFile, estimateEffort, overallComplexity } from "@/lib/analysis/static";
import type { AnalysisResult } from "@/lib/analysis/types";
import { assertWithinLimits, errorResponse, filesSchema, goalSchema, readBody } from "@/lib/api/respond";
import { generateJson } from "@/lib/llm/json";
import { ollamaProvider } from "@/lib/llm/ollama";
import { analysisNotes } from "@/lib/schemas";

const requestSchema = z.object({ files: filesSchema, migrationGoal: goalSchema });

const SHAPE = '{"codePatterns": ["string"], "summary": "string"}';

export async function POST(request: Request): Promise<NextResponse> {
  try {
    const { files, migrationGoal } = await readBody(request, requestSchema);
    assertWithinLimits(files);

    const filesAnalyzed = files.map(analyzeFile);
    const facts = JSON.stringify(
      filesAnalyzed.map(({ path, lines, imports, keyPatterns }) => ({
        path,
        lines,
        imports,
        keyPatterns,
      })),
    );

    const notes = await generateJson(
      ollamaProvider(),
      {
        prompt: `A codebase is going to be migrated. Goal: ${JSON.stringify(migrationGoal)}

Facts measured from the files:
${facts}

List the code patterns that matter for this goal and summarise the work in two sentences.
Respond with JSON of this shape: ${SHAPE}`,
        signal: request.signal,
      },
      analysisNotes,
      SHAPE,
    );

    const result: AnalysisResult = {
      totalFiles: files.length,
      codePatterns: [...new Set(notes.codePatterns)],
      summary: notes.summary,
      filesAnalyzed,
      overallComplexity: overallComplexity(filesAnalyzed),
      estimatedEffort: estimateEffort(filesAnalyzed),
    };
    return NextResponse.json(result);
  } catch (error) {
    return errorResponse("analyze", error);
  }
}
