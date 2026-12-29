export const SYNTAX_ERROR_PENALTY = 30;
export const LEFTOVER_PENALTY = 10;
export const MAX_LEFTOVER_PENALTY = 30;
export const NOTE_PENALTY = 5;
export const MAX_NOTE_PENALTY = 10;

export type ScoreInput = {
  empty: boolean;
  syntaxErrors: number;
  leftovers: number;
  modelNotes: number;
};

/**
 * Starts at 100 and subtracts fixed amounts. Only empty output and syntax
 * errors fail a file. Model notes can lower the score a little, never more.
 */
export function scoreFile({ empty, syntaxErrors, leftovers, modelNotes }: ScoreInput) {
  if (empty) {
    return { score: 0, passed: false };
  }
  const score =
    100 -
    syntaxErrors * SYNTAX_ERROR_PENALTY -
    Math.min(leftovers * LEFTOVER_PENALTY, MAX_LEFTOVER_PENALTY) -
    Math.min(modelNotes * NOTE_PENALTY, MAX_NOTE_PENALTY);

  return { score: Math.max(0, score), passed: syntaxErrors === 0 };
}
