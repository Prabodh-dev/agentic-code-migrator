import ts from "typescript";
import { extensionOf } from "@/lib/files";
import { targetsTypeScript } from "@/lib/rename";

type Rule = {
  message: string;
  applies: (goal: string) => boolean;
  matches: (node: ts.Node) => boolean;
};

const toEsModules = (goal: string) =>
  /\b(?:to|into)\s+(?:es\s?6?\s?modules?|esm\b|es module imports?|es imports?)/i.test(goal);
const toHooks = (goal: string) =>
  /\b(?:to|into)\s+(?:functional|function components?|hooks)/i.test(goal);
const toRouter6 = (goal: string) => /react router.*\bto\s+v?6/i.test(goal);
const toVite = (goal: string) => /\b(?:to|into)\s+vite\b/i.test(goal);

function isAccess(node: ts.Node, object: string, name?: string): boolean {
  return (
    ts.isPropertyAccessExpression(node) &&
    node.expression.getText() === object &&
    (name === undefined || node.name.text === name)
  );
}

const RULES: Rule[] = [
  {
    message: "require() call is still present",
    applies: toEsModules,
    matches: (node) => ts.isCallExpression(node) && node.expression.getText() === "require",
  },
  {
    message: "CommonJS export is still present",
    applies: toEsModules,
    matches: (node) => isAccess(node, "module", "exports") || isAccess(node, "exports"),
  },
  {
    message: "Class component is still present",
    applies: toHooks,
    matches: (node) =>
      ts.isHeritageClause(node) && /\b(?:Pure)?Component\b/.test(node.getText()),
  },
  {
    message: "this.state or this.setState is still used",
    applies: toHooks,
    matches: (node) => isAccess(node, "this", "state") || isAccess(node, "this", "setState"),
  },
  {
    message: "Explicit any type",
    applies: targetsTypeScript,
    matches: (node) => node.kind === ts.SyntaxKind.AnyKeyword,
  },
  {
    message: "React Router v5 API (Switch or useHistory) is still used",
    applies: toRouter6,
    matches: (node) => ts.isIdentifier(node) && ["Switch", "useHistory"].includes(node.text),
  },
  {
    message: "process.env or require.context is still used",
    applies: toVite,
    matches: (node) => isAccess(node, "process", "env") || isAccess(node, "require", "context"),
  },
];

/**
 * Looks for old patterns that the goal asked to remove. Each kind of leftover
 * is reported once. Comments and strings never match.
 */
export function findLeftovers(path: string, content: string, goal: string): string[] {
  const rules = RULES.filter((rule) => rule.applies(goal));
  if (rules.length === 0 || !/^(?:[mc]?[jt]s|[jt]sx)$/.test(extensionOf(path))) {
    return [];
  }

  const source = ts.createSourceFile(
    `check.${extensionOf(path)}`,
    content,
    ts.ScriptTarget.ESNext,
    true,
  );
  const found = new Set<string>();

  const visit = (node: ts.Node) => {
    for (const rule of rules) {
      if (rule.matches(node)) found.add(rule.message);
    }
    ts.forEachChild(node, visit);
  };
  visit(source);

  return [...found];
}
