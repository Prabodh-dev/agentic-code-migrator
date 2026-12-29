import { describe, expect, it } from "vitest";
import { cleanCode } from "@/lib/llm/clean";

const code = "const a = 1;\n";

describe("cleanCode", () => {
  it.each([
    ["a fence with a language", "```ts\nconst a = 1;\n```"],
    ["a bare fence", "```\nconst a = 1;\n```"],
    ["a lead-in line", "Here is the rewritten code:\nconst a = 1;"],
    ["a lead-in before a fence", "Sure!\n\n```js\nconst a = 1;\n```"],
    ["a trailing explanation", "```js\nconst a = 1;\n```\n\nI changed `var` to `const`."],
    ["a second block after the first", "```js\nconst a = 1;\n```\nRun:\n```\nnode a\n```"],
    ["an unclosed fence", "```js\nconst a = 1;"],
    ["a stray closing fence", "const a = 1;\n```"],
    ["surrounding blank lines", "\n\n  const a = 1;  \n\n"],
  ])("handles %s", (_, answer) => expect(cleanCode(answer)).toBe(code));

  it("leaves fences inside a Markdown file alone", () => {
    const readme = "# Title\n\n```bash\nnpm i\n```\n";
    expect(cleanCode(readme, "README.md")).toBe(readme);
    expect(cleanCode(`\`\`\`markdown\n${readme}\`\`\``, "README.md")).toBe(readme);
  });

  it.each(["", "   \n ", "```ts\n```", "```\n\n```\nNothing to change."])(
    "rejects an empty answer %j",
    (answer) => expect(() => cleanCode(answer)).toThrow("no code"),
  );
});
