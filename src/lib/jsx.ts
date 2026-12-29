import ts from "typescript";
import { checkSyntax } from "./validation/syntax";

function hasJsxNode(node: ts.Node): boolean {
  return (
    ts.isJsxElement(node) ||
    ts.isJsxSelfClosingElement(node) ||
    ts.isJsxFragment(node) ||
    (ts.forEachChild(node, hasJsxNode) ?? false)
  );
}

/**
 * True when the code, which may carry type annotations, contains JSX.
 */
export function containsJsx(code: string): boolean {
  // Code that parses as plain TypeScript has no JSX. Checking first keeps an
  // old style `<Type>value` assertion from being read as an element.
  if (checkSyntax("code.ts", code).errors.length === 0) {
    return false;
  }
  return hasJsxNode(ts.createSourceFile("code.tsx", code, ts.ScriptTarget.ESNext));
}
