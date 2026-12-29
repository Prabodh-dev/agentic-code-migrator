export type ComplexityLevel = "low" | "medium" | "high";

export type FileAnalysis = {
  path: string;
  language: string;
  complexity: ComplexityLevel;
  lines: number;
  imports: number;
  keyPatterns: string[];
};

export type AnalysisResult = {
  totalFiles: number;
  codePatterns: string[];
  summary: string;
  filesAnalyzed: FileAnalysis[];
  overallComplexity: ComplexityLevel;
  estimatedEffort: string;
};
