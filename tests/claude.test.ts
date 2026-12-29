import Anthropic from "@anthropic-ai/sdk";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { POST as migrate } from "@/app/api/migrate/route";
import { resetRateLimit } from "@/lib/api/rateLimit";
import { getProvider } from "@/lib/llm";
import { TRUNCATED_MESSAGE } from "@/lib/llm/types";

const { create, construct } = vi.hoisted(() => ({ create: vi.fn(), construct: vi.fn() }));

// Keep the real error classes and replace only the client.
vi.mock("@anthropic-ai/sdk", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@anthropic-ai/sdk")>();
  class FakeClient {
    messages = { create };
    constructor(options: unknown) {
      construct(options);
    }
  }
  // The error classes are static members of the real client.
  Object.setPrototypeOf(FakeClient, actual.default);
  return { default: FakeClient };
});

const rewrite = (address = "10.0.0.1") =>
  migrate(
    new Request("http://localhost/api/migrate", {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-forwarded-for": address },
      body: JSON.stringify({
        path: "a.js",
        content: "var a = 1;",
        migrationGoal: "Use const",
        provider: "claude",
      }),
    }),
  );

const reply = (text: string, stopReason = "end_turn") => ({
  stop_reason: stopReason,
  content: [
    { type: "thinking", thinking: "" },
    { type: "text", text },
  ],
});

const headers = new Headers();

beforeEach(() => {
  resetRateLimit();
  create.mockReset();
  construct.mockReset();
  vi.stubEnv("ANTHROPIC_API_KEY", "placeholder-value");
  vi.spyOn(console, "error").mockImplementation(() => {});
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe("Claude provider", () => {
  it("is chosen only when asked for", () => {
    expect(getProvider("ollama").id).toBe("ollama");
    expect(getProvider("claude").id).toBe("claude");
  });

  it("rewrites with the configured model, a token cap and a timeout", async () => {
    vi.stubEnv("ANTHROPIC_MODEL", "some-model");
    create.mockResolvedValue(reply("const a = 1;"));
    const body = await (await rewrite()).json();

    expect(body).toMatchObject({
      rewrittenCode: "const a = 1;\n",
      provider: "claude",
      model: "some-model",
    });
    expect(create.mock.calls[0][0]).toMatchObject({ model: "some-model", max_tokens: 16000 });
    expect(create.mock.calls[0][0]).not.toHaveProperty("temperature");
    expect(construct.mock.calls[0][0]).toMatchObject({ timeout: 240_000, logLevel: "off" });
  });

  it("limits rewrites per address", async () => {
    vi.stubEnv("RATE_LIMIT_PER_HOUR", "2");
    create.mockResolvedValue(reply("const a = 1;"));
    expect((await rewrite()).status).toBe(200);
    expect((await rewrite()).status).toBe(200);

    const limited = await rewrite();
    expect(limited.status).toBe(429);
    expect(Number(limited.headers.get("Retry-After"))).toBeGreaterThan(0);
    expect(create).toHaveBeenCalledTimes(2);
    expect((await rewrite("10.0.0.2")).status).toBe(200);
  });

  it("allows 60 an hour by default", async () => {
    vi.stubEnv("RATE_LIMIT_PER_HOUR", "");
    create.mockResolvedValue(reply("const a = 1;"));
    for (let i = 0; i < 60; i += 1) {
      expect((await rewrite()).status).toBe(200);
    }
    expect((await rewrite()).status).toBe(429);
  });

  it("does not call the API without a key", async () => {
    vi.stubEnv("ANTHROPIC_API_KEY", "");
    const response = await rewrite();
    expect(response.status).toBe(400);
    expect((await response.json()).error).toContain("ANTHROPIC_API_KEY");
    expect(create).not.toHaveBeenCalled();
  });

  it("treats a cut off answer as an error", async () => {
    create.mockResolvedValue(reply("const a", "max_tokens"));
    const response = await rewrite();
    expect(response.status).toBe(413);
    expect((await response.json()).error).toBe(TRUNCATED_MESSAGE);
  });

  it.each([
    [() => new Anthropic.AuthenticationError(401, {}, "detail placeholder-value", headers), 502, "rejected"],
    [() => new Anthropic.RateLimitError(429, {}, "detail", headers), 429, "rate limit"],
    [() => new Anthropic.InternalServerError(529, {}, "detail", headers), 503, "overloaded"],
    [() => new Anthropic.APIConnectionTimeoutError(), 504, "too long"],
    [() => new Error("detail placeholder-value"), 502, "request failed"],
  ])("maps error %#", async (makeError, status, message) => {
    create.mockRejectedValue(makeError());
    const response = await rewrite();
    const text = await response.text();
    expect(response.status).toBe(status);
    expect(text).toContain(message);
    expect(text).not.toContain("placeholder-value");
    expect(text).not.toContain("detail");
    expect(text).not.toContain("at ");
  });
});
