import { z } from "zod";

const strings = z.array(z.string()).default([]);

/** What the model contributes to the analysis. Everything else is computed. */
export const analysisNotes = z.object({
  codePatterns: z.array(z.string()),
  summary: z.string(),
});

export const planNotes = z.object({
  steps: z
    .array(
      z.object({
        title: z.string(),
        description: z.string(),
        affectedFiles: strings,
        changes: strings,
        reasoning: z.string().default(""),
        estimatedTime: z.string().default(""),
      }),
    )
    .min(1),
  overallStrategy: z.string().default(""),
});

export const reviewNotes = z.object({
  issues: z.array(z.string()),
  summary: z.string().default(""),
});
