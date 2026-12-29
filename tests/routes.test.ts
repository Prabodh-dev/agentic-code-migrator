import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { POST as analyze } from "@/app/api/analyze/route";
import { POST as migrate } from "@/app/api/migrate/route";
import { POST as plan } from "@/app/api/plan/route";
import { GET as providers } from "@/app/api/providers/route";
import { POST as validate } from "@/app/api/validate/route";
import { resetRateLimit } from "@/lib/api/rateLimit";
import { buildZip } from "@/lib/export/zip";
import { TRUNCATED_MESSAGE } from "@/lib/llm/types";

const fetchMock = vi.fn();

const post = (body: unknown, headers: Record<string, string> = {}) =>
  new Request("http://localhost/api", {
    method: "POST",
    headers: { "Content-Type": "application/json", ...headers },
    body: typeof body === "string" ? body : JSON.stringify(body),
  });

const ollamaSays = (response: unknown, doneReason = "stop") =>
  Response.json({
    response: typeof response === "string" ? response : JSON.stringify(response),
    done_reason: doneReason,
  });

const file = { path: "app/a.js", content: "const a = require('a');\n" };
const goal = "Migrate from JavaScript to TypeScript";
const rewrite = { ...file, migrationGoal: goal };

beforeEach(() => {
  resetRateLimit();
  fetchMock.mockReset();
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe("request limits", () => {
  const tooMany = Array.from({ length: 51 }, (_, i) => ({ path: `f${i}.js`, content: "x" }));
  const tooBig = [{ path: "a.js", content: "x".repeat(200 * 1024 + 1) }];

  it.each([
    ["analyze", analyze, tooMany, 400],
    ["analyze", analyze, tooBig, 413],
    ["plan", plan, tooMany, 400],
    ["plan", plan, tooBig, 413],
  ])("%s enforces them", async (_, handler, files, status) => {
    const response = await handler(post({ files, migrationGoal: goal }));
    expect(response.status).toBe(status);
    expect((await response.json()).error).toBeTruthy();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("rejects an oversized body", async () => {
    const response = await analyze(post("x".repeat(9 * 1024 * 1024)));
    expect(response.status).toBe(413);
  });

  it("refuses a body that is not declared as JSON", async () => {
    const response = await migrate(post(rewrite, { "Content-Type": "text/plain" }));
    expect(response.status).toBe(415);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("rejects invalid JSON without echoing it", async () => {
    const response = await analyze(post("{secret"));
    expect(response.status).toBe(400);
    expect(await response.text()).not.toContain("secret");
  });
});

describe("analyze and plan", () => {
  it("merges model notes with computed facts", async () => {
    fetchMock.mockResolvedValue(ollamaSays({ codePatterns: ["require"], summary: "Small." }));
    const response = await analyze(post({ files: [file], migrationGoal: goal }));
    expect(await response.json()).toMatchObject({
      totalFiles: 1,
      codePatterns: ["require"],
      overallComplexity: "low",
      estimatedEffort: "about 5 minutes",
      filesAnalyzed: [{ path: "app/a.js", lines: 1, imports: 1 }],
    });
  });

  it("sends options and the JSON format to Ollama", async () => {
    vi.stubEnv("OLLAMA_NUM_PREDICT", "123");
    fetchMock.mockResolvedValue(ollamaSays({ codePatterns: [], summary: "" }));
    await analyze(post({ files: [file], migrationGoal: goal }));
    const sent = JSON.parse(fetchMock.mock.calls[0][1].body);
    expect(sent).toMatchObject({
      model: "codellama:7b",
      format: "json",
      options: { temperature: 0.3, num_ctx: 8192, num_predict: 123 },
    });
    expect(sent).not.toHaveProperty("temperature");
  });

  it("normalises planned file names and shows the code to the model", async () => {
    fetchMock.mockResolvedValue(
      ollamaSays({ steps: [{ title: "t", description: "d", affectedFiles: ["A.JS"] }] }),
    );
    const response = await plan(post({ files: [file], migrationGoal: goal }));
    expect(await response.json()).toMatchObject({
      totalSteps: 1,
      steps: [{ stepNumber: 1, affectedFiles: ["app/a.js"] }],
    });
    expect(JSON.parse(fetchMock.mock.calls[0][1].body).prompt).toContain("require('a')");
  });
});

describe("migrate", () => {
  it("returns cleaned code with both paths", async () => {
    fetchMock.mockResolvedValue(ollamaSays("```ts\nimport a from 'a';\n```"));
    const response = await migrate(post(rewrite));
    expect(await response.json()).toEqual({
      originalPath: "app/a.js",
      originalName: "a.js",
      path: "app/a.ts",
      rewrittenCode: "import a from 'a';\n",
      provider: "ollama",
      model: "codellama:7b",
    });
  });

  it.each([
    [() => ollamaSays("const a", "length"), 413, TRUNCATED_MESSAGE],
    [() => ollamaSays("   "), 502, "The model returned no code."],
    [() => new Response("no", { status: 404 }), 503, "ollama pull codellama:7b"],
    [() => new Response("internal detail", { status: 500 }), 502, "HTTP 500"],
  ])("reports failure %#", async (answer, status, message) => {
    fetchMock.mockResolvedValue(answer());
    const response = await migrate(post(rewrite));
    const body = await response.json();
    expect(response.status).toBe(status);
    expect(body.error).toContain(message);
    expect(body).not.toHaveProperty("rewrittenCode");
  });

  it("says when Ollama is not running", async () => {
    fetchMock.mockRejectedValue(new TypeError("fetch failed"));
    const response = await migrate(post(rewrite));
    expect(response.status).toBe(503);
    expect((await response.json()).error).toContain("ollama serve");
  });

  it("refuses input that would not fit the context window", async () => {
    vi.stubEnv("OLLAMA_NUM_CTX", "1024");
    // The prompt alone would fit; the prompt plus a rewrite of it would not.
    const response = await migrate(post({ ...rewrite, content: "x".repeat(1800) }));
    expect(response.status).toBe(413);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("only accepts known providers", async () => {
    const response = await migrate(post({ ...rewrite, provider: "other" }));
    expect(response.status).toBe(400);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("does not limit Ollama rewrites", async () => {
    vi.stubEnv("RATE_LIMIT_PER_HOUR", "2");
    fetchMock.mockImplementation(async () => ollamaSays("const a = 1;"));
    for (let i = 0; i < 5; i += 1) {
      expect((await migrate(post(rewrite))).status).toBe(200);
    }
  });
});

describe("a .js file with JSX", () => {
  const component = "export const A = (p: { n: string }) => <div>{p.n}</div>;";
  const source = {
    path: "app/A.js",
    content: "export const A = (p) => <div>{p.n}</div>;",
  };

  it("is renamed to .tsx and passes validation and export", async () => {
    fetchMock.mockResolvedValueOnce(ollamaSays(component));
    const rewritten = await (await migrate(post({ ...source, migrationGoal: goal }))).json();
    expect(rewritten.path).toBe("app/A.tsx");
    const prompt = JSON.parse(fetchMock.mock.calls[0][1].body).prompt;
    expect(prompt).toContain("extension is chosen after the rewrite");
    expect(prompt).not.toContain("saved as");

    fetchMock.mockResolvedValue(ollamaSays({ issues: [] }));
    const result = await (
      await validate(
        post({
          path: rewritten.path,
          originalPath: rewritten.originalPath,
          originalContent: source.content,
          rewrittenContent: rewritten.rewrittenCode,
          migrationGoal: goal,
        }),
      )
    ).json();
    expect(result).toMatchObject({ path: "app/A.tsx", passed: true, score: 100 });

    const zip = buildZip({
      migrationGoal: goal,
      files: [source],
      skipped: [],
      includeOtherFiles: false,
      rewrites: { [source.path]: { ...rewritten, status: "done" } },
      validations: { [source.path]: result },
      analysisResult: null,
      migrationPlan: null,
    });
    expect(Object.keys(zip.files)).toContain("app/A.tsx");
  });
});

describe("validate", () => {
  const body = {
    path: "app/a.ts",
    originalPath: "app/a.js",
    originalContent: file.content,
    rewrittenContent: "import a from 'a';\n",
    migrationGoal: goal,
  };

  it("works without a model", async () => {
    fetchMock.mockRejectedValue(new TypeError("fetch failed"));
    const result = await (await validate(post(body))).json();
    expect(result).toMatchObject({ passed: true, score: 100, notes: [] });
    expect(result.summary).toContain("Model review skipped");
  });

  it("never lets the model pass broken syntax", async () => {
    fetchMock.mockResolvedValue(ollamaSays({ issues: [], summary: "Looks perfect." }));
    const result = await (
      await validate(post({ ...body, rewrittenContent: "const = ;" }))
    ).json();
    expect(result.passed).toBe(false);
    expect(result.score).toBeLessThan(100);
  });

  it("subtracts a little for model notes", async () => {
    fetchMock.mockResolvedValue(ollamaSays({ issues: ["Check the default export"] }));
    const result = await (await validate(post(body))).json();
    expect(result).toMatchObject({ passed: true, score: 95 });
  });

  it("fails empty output", async () => {
    const result = await (await validate(post({ ...body, rewrittenContent: "" }))).json();
    expect(result).toMatchObject({ passed: false, score: 0 });
  });
});

describe("providers", () => {
  it("returns only booleans and names", async () => {
    vi.stubEnv("ANTHROPIC_API_KEY", "placeholder-value");
    fetchMock.mockResolvedValue(Response.json({ models: [{ name: "codellama:7b" }] }));
    const response = await providers();
    const text = await response.text();
    expect(JSON.parse(text)).toEqual({
      ollama: { reachable: true, model: "codellama:7b", modelInstalled: true },
      claude: { configured: true, model: "claude-sonnet-5-5" },
    });
    expect(text).not.toContain("placeholder-value");
  });

  it("reports an unreachable server and a missing key", async () => {
    vi.stubEnv("ANTHROPIC_API_KEY", "");
    fetchMock.mockRejectedValue(new TypeError("fetch failed"));
    expect(await (await providers()).json()).toMatchObject({
      ollama: { reachable: false, modelInstalled: false },
      claude: { configured: false },
    });
  });
});
