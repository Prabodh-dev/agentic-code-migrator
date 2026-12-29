export type ValidationResult = {
  path: string;
  passed: boolean;
  score: number;
  syntaxChecked: boolean;
  /** Findings from the parser and the leftover rules. These decide the score. */
  issues: string[];
  /** Advisory remarks from the model. */
  notes: string[];
  summary: string;
};
