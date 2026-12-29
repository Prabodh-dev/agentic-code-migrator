import { describe, expect, it, vi } from "vitest";
import { generateJson } from "@/lib/llm/json";
import type { LlmProvider } from "@/lib/llm/types";
import { analysisNotes } from "@/lib/schemas";

function providerReturning(...answers: string[]) {
  const generate = vi.fn();
  for (const answer of answers) generate.mockResolvedValueOnce(answer);
  const provider: LlmProvider = { id: "ollama", model: "test", generate };
  return { provider, generate };
}

const run = (provider: LlmProvider) =>
  generateJson(provider, { prompt: "p" }, analysisNotes, '{"codePatterns":[],"summary":""}');

describe("generateJson", () => {
  it("keeps // inside strings", async () => {
    const value = { codePatterns: ["fetches http://example.com // twice"], summary: "a  b" };
    const { provider } = providerReturning(JSON.stringify(value));
    await expect(run(provider)).resolves.toEqual(value);
  });

  it("retries once when the text is not JSON", async () => {
    const { provider, generate } = providerReturning("oops", '{"codePatterns":[],"summary":"ok"}');
    await expect(run(provider)).resolves.toMatchObject({ summary: "ok" });
    expect(generate).toHaveBeenCalledTimes(2);
    expect(generate.mock.calls[1][0].prompt).toContain("Return only valid JSON");
  });

  it("fails clearly when the shape is wrong twice", async () => {
    const { provider, generate } = providerReturning('{"codePatterns":"x"}', "{}");
    await expect(run(provider)).rejects.toThrow("did not return valid JSON");
    expect(generate).toHaveBeenCalledTimes(2);
  });
});
