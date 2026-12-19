import { describe, expect, it, vi } from "vitest";
import {
  answerChat,
  buildSystemPrompt,
  chatRequestSchema,
  EMPTY_CONTEXT,
  fallbackAnswer,
  parseGroqReply,
  parseOpenAiReply,
  DEFAULT_OPENROUTER_MODEL,
  PROVIDER_TIMEOUT_MS,
  type SiteContext,
} from "@/lib/ai-chat";
import { consumeRateLimit, resetRateLimit } from "@/lib/rate-limit";

const ctx: SiteContext = {
  bootcamps: [
    {
      name: "Web Development",
      tagline: "Full-stack",
      durationWeeks: 16,
      topics: ["HTML", "React"],
      technologies: ["Next.js"],
      eligibility: "Matric or above",
    },
  ],
  batches: [{ name: "Batch 12", schedule: "Mon/Wed/Fri 7-9pm", shift: "evening" }],
  stats: { bootcamps: 1, mentors: 3, students: 40, batches: 1, projects: 5, certificates: 9 },
  projects: ["E-commerce store"],
};

describe("chat request validation", () => {
  it("accepts a normal message with history", () => {
    const parsed = chatRequestSchema.safeParse({
      message: "Admission kese lun?",
      history: [{ role: "assistant", content: "Welcome" }],
    });
    expect(parsed.success).toBe(true);
  });
  it("rejects empty and oversized messages and too much history", () => {
    expect(chatRequestSchema.safeParse({ message: "  " }).success).toBe(false);
    expect(chatRequestSchema.safeParse({ message: "x".repeat(1001) }).success).toBe(false);
    expect(
      chatRequestSchema.safeParse({
        message: "hi",
        history: Array.from({ length: 11 }, () => ({ role: "user", content: "hi" })),
      }).success,
    ).toBe(false);
  });
});

describe("system prompt grounding", () => {
  it("includes live data and anti-invention rules", () => {
    const prompt = buildSystemPrompt(ctx);
    expect(prompt).toContain("Web Development");
    expect(prompt).toContain("16 weeks");
    expect(prompt).toContain("Mon/Wed/Fri 7-9pm");
    expect(prompt).toContain("Never invent a fee amount");
    expect(prompt).toContain("Roman Urdu");
  });
  it("handles empty context honestly", () => {
    const prompt = buildSystemPrompt(EMPTY_CONTEXT);
    expect(prompt).toContain("no published bootcamps");
    expect(prompt).toContain("unavailable");
  });
});

describe("fallback answers", () => {
  it("answers fees without inventing an amount, in Roman Urdu", () => {
    const reply = fallbackAnswer("Fees kitni hai?", ctx);
    expect(reply).toContain("koi fee nahi");
    expect(reply).not.toMatch(/Rs\.?\s?\d/);
  });
  it("lists real bootcamps and batch timing from context", () => {
    expect(fallbackAnswer("Bootcamps konsay hain?", ctx)).toContain("Web Development");
    expect(fallbackAnswer("Timings kya hain?", ctx)).toContain("Mon/Wed/Fri 7-9pm");
  });
  it("answers English fees/timings questions in English, not Roman Urdu", () => {
    expect(fallbackAnswer("What are the fees?", ctx)).toContain("no fee to submit");
    expect(fallbackAnswer("What are the timings?", ctx)).toContain("Mon/Wed/Fri 7-9pm");
    expect(fallbackAnswer("Which bootcamps are available?", ctx)).toContain("Currently published");
  });
  it("explains admission and HR-only accounts in English", () => {
    expect(fallbackAnswer("How do I apply for admission?", ctx)).toContain("/apply");
    expect(fallbackAnswer("Can I sign up for an account?", ctx)).toContain("HR only");
  });
});

describe("Groq integration", () => {
  it("parses a Groq (OpenAI-compatible) response payload", () => {
    expect(
      parseGroqReply({ choices: [{ message: { role: "assistant", content: " Hello there " } }] }),
    ).toBe("Hello there");
    expect(parseGroqReply({ choices: [] })).toBeNull();
    expect(parseGroqReply(null)).toBeNull();
  });

  it("uses fallback when no key is configured", async () => {
    const res = await answerChat({ message: "Fees kitni hai?", history: [], context: ctx });
    expect(res.fallback).toBe(true);
    expect(res.reply).toContain("koi fee nahi");
  });

  it("returns the model reply and sends key only in the header", async () => {
    const fetchFn = vi.fn(async (_url: string, init?: RequestInit) => {
      expect((init?.headers as Record<string, string>)["Authorization"]).toBe("Bearer test-key");
      expect(String(init?.body)).not.toContain("test-key");
      return {
        ok: true,
        json: async () => ({ choices: [{ message: { role: "assistant", content: "Admission Apply page se hoga." } }] }),
      } as Response;
    });
    const res = await answerChat({
      message: "Admission kese lun?",
      history: [],
      context: ctx,
      apiKey: "test-key",
      fetchFn: fetchFn as unknown as typeof fetch,
    });
    expect(res).toEqual({ reply: "Admission Apply page se hoga.", fallback: false });
    expect(fetchFn.mock.calls[0][0]).toContain("api.groq.com/openai/v1/chat/completions");
  });

  it("falls back gracefully when Groq fails", async () => {
    const fetchFn = vi.fn(async () => ({ ok: false, status: 429, json: async () => ({}) }) as Response);
    const res = await answerChat({
      message: "How do I apply?",
      history: [],
      context: ctx,
      apiKey: "test-key",
      fetchFn: fetchFn as unknown as typeof fetch,
    });
    expect(res.fallback).toBe(true);
    expect(res.reply).toContain("/apply");
  });
});


describe("OpenRouter integration", () => {
  it("defaults to the free router with a slow-model-safe timeout", () => {
    expect(DEFAULT_OPENROUTER_MODEL).toBe("openrouter/free");
    expect(PROVIDER_TIMEOUT_MS).toBe(50_000);
  });

  it("parses an OpenRouter (OpenAI-compatible) payload", () => {
    expect(parseOpenAiReply({ choices: [{ message: { content: " Salam " } }] })).toBe("Salam");
    expect(parseOpenAiReply({ choices: [{ message: { content: "" } }] })).toBeNull();
  });

  it("prefers OpenRouter with referer/title headers and free default model", async () => {
    const fetchFn = vi.fn(async (_url: string, init?: RequestInit) => {
      const headers = init?.headers as Record<string, string>;
      expect(headers["HTTP-Referer"]).toBe("https://smit-bootcamp.vercel.app");
      expect(headers["X-Title"]).toBe("SMIT BOOTCAMP");
      expect(String(init?.body)).toContain("openrouter/free");
      const payload = JSON.parse(String(init?.body));
      expect(payload.max_tokens).toBe(500);
      expect(payload.reasoning).toEqual({ exclude: true });
      expect(String(init?.body)).not.toContain("or-test-key");
      return {
        ok: true,
        json: async () => ({ choices: [{ message: { content: "OpenRouter jawab." } }] }),
      } as Response;
    });
    const res = await answerChat({
      message: "Web development kese seekhun?",
      history: [],
      context: ctx,
      openRouterApiKey: "or-test-key",
      groqApiKey: "groq-test-key",
      fetchFn: fetchFn as unknown as typeof fetch,
    });
    expect(res).toEqual({ reply: "OpenRouter jawab.", fallback: false });
    expect(fetchFn).toHaveBeenCalledTimes(1);
    expect(fetchFn.mock.calls[0][0]).toBe("https://openrouter.ai/api/v1/chat/completions");
  });

  it("falls through to Groq when OpenRouter fails", async () => {
    const fetchFn = vi.fn(async (url: string) => {
      if (String(url).includes("openrouter.ai")) {
        return { ok: false, status: 429, json: async () => ({}) } as Response;
      }
      return {
        ok: true,
        json: async () => ({ choices: [{ message: { content: "Groq jawab." } }] }),
      } as Response;
    });
    const res = await answerChat({
      message: "Admission kese lun?",
      history: [],
      context: ctx,
      openRouterApiKey: "or-test-key",
      groqApiKey: "groq-test-key",
      fetchFn: fetchFn as unknown as typeof fetch,
    });
    expect(res).toEqual({ reply: "Groq jawab.", fallback: false });
    expect(fetchFn).toHaveBeenCalledTimes(2);
  });

  it("uses grounded fallback when every provider fails", async () => {
    const fetchFn = vi.fn(async () => ({ ok: false, status: 500, json: async () => ({}) }) as Response);
    const res = await answerChat({
      message: "Fees kitni hai?",
      history: [],
      context: ctx,
      openRouterApiKey: "or-test-key",
      fetchFn: fetchFn as unknown as typeof fetch,
    });
    expect(res.fallback).toBe(true);
    expect(res.reply).toContain("koi fee nahi");
  });
});

describe("rate limit", () => {
  it("blocks after the limit within the window", () => {
    resetRateLimit("ai-chat:test");
    for (let i = 0; i < 20; i++) {
      expect(consumeRateLimit("ai-chat:test", 20, 5 * 60_000).allowed).toBe(true);
    }
    const blocked = consumeRateLimit("ai-chat:test", 20, 5 * 60_000);
    expect(blocked.allowed).toBe(false);
    expect(blocked.retryAfterSeconds).toBeGreaterThan(0);
    resetRateLimit("ai-chat:test");
  });
});
