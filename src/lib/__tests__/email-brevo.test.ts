import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const deliveries: Record<string, unknown>[] = [];
vi.mock("@/lib/db", () => ({ connectDB: vi.fn(async () => ({})) }));
vi.mock("@/lib/models/Identity", () => ({
  EmailDelivery: {
    create: vi.fn(async (doc: Record<string, unknown>) => {
      deliveries.push(doc);
      return doc;
    }),
  },
}));

import { parseEmailFrom, sendEmail } from "@/lib/email";

const input = { to: "student@example.com", subject: "Code", html: "<p>hi</p>", text: "hi", kind: "email_verification" };
const fetchMock = vi.fn();

beforeEach(() => {
  deliveries.length = 0;
  fetchMock.mockReset();
  vi.stubGlobal("fetch", fetchMock);
  process.env.BREVO_API_KEY = "xkeysib-test-key-not-real";
  process.env.EMAIL_FROM = "SMIT BOOTCAMP <no-reply@example.com>";
});
afterEach(() => {
  vi.unstubAllGlobals();
  delete process.env.BREVO_API_KEY;
  delete process.env.EMAIL_FROM;
});

describe("parseEmailFrom", () => {
  it("parses Name <email>", () => {
    expect(parseEmailFrom("SMIT BOOTCAMP <No-Reply@Example.com>")).toEqual({ name: "SMIT BOOTCAMP", email: "no-reply@example.com" });
  });
  it("parses a plain email", () => {
    expect(parseEmailFrom(" no-reply@example.com ")).toEqual({ email: "no-reply@example.com" });
  });
  it("rejects missing/invalid senders", () => {
    expect(parseEmailFrom(undefined)).toBeNull();
    expect(parseEmailFrom("not-an-email")).toBeNull();
    expect(parseEmailFrom("Name <bad>")).toBeNull();
  });
});

describe("sendEmail via Brevo", () => {
  it("posts the Brevo transactional shape with api-key header and logs provider=brevo", async () => {
    fetchMock.mockResolvedValue({ ok: true, status: 201, json: async () => ({ messageId: "<abc@brevo>" }) });
    const result = await sendEmail(input);
    expect(result).toEqual({ ok: true, id: "<abc@brevo>" });
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe("https://api.brevo.com/v3/smtp/email");
    expect(init.method).toBe("POST");
    expect(init.headers["api-key"]).toBe("xkeysib-test-key-not-real");
    const body = JSON.parse(init.body);
    expect(body.sender).toEqual({ name: "SMIT BOOTCAMP", email: "no-reply@example.com" });
    expect(body.to).toEqual([{ email: "student@example.com" }]);
    expect(body.subject).toBe("Code");
    expect(body.htmlContent).toBe("<p>hi</p>");
    expect(body.textContent).toBe("hi");
    expect(deliveries[0]).toMatchObject({ provider: "brevo", status: "sent", providerId: "<abc@brevo>" });
  });

  it("fails clearly without BREVO_API_KEY and never calls Brevo", async () => {
    delete process.env.BREVO_API_KEY;
    const result = await sendEmail(input);
    expect(result.ok).toBe(false);
    expect(result.error).toMatch(/BREVO_API_KEY/);
    expect(fetchMock).not.toHaveBeenCalled();
    expect(deliveries[0]).toMatchObject({ provider: "brevo", status: "failed" });
  });

  it("rejects an xsmtpsib- SMTP key with instructions to generate an xkeysib- key", async () => {
    process.env.BREVO_API_KEY = "xsmtpsib-test-smtp-key-not-real";
    const result = await sendEmail(input);
    expect(result.ok).toBe(false);
    expect(result.error).toMatch(/SMTP key/);
    expect(result.error).toMatch(/xkeysib-/);
    expect(result.error).not.toContain("xsmtpsib-test");
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("fails clearly with an invalid EMAIL_FROM", async () => {
    process.env.EMAIL_FROM = "not-an-email";
    const result = await sendEmail(input);
    expect(result.ok).toBe(false);
    expect(result.error).toMatch(/EMAIL_FROM/);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("maps a Brevo 401 to a safe config message without leaking the key", async () => {
    fetchMock.mockResolvedValue({ ok: false, status: 401, json: async () => ({ code: "unauthorized", message: "Key not found" }) });
    const result = await sendEmail(input);
    expect(result.ok).toBe(false);
    expect(result.error).toMatch(/BREVO_API_KEY/);
    expect(result.error).not.toContain("xkeysib-test");
    expect(deliveries[0]).toMatchObject({ status: "failed" });
  });

  it("maps an unverified-sender rejection to an EMAIL_FROM message", async () => {
    fetchMock.mockResolvedValue({ ok: false, status: 400, json: async () => ({ code: "invalid_parameter", message: "sender is not valid" }) });
    const result = await sendEmail(input);
    expect(result.ok).toBe(false);
    expect(result.error).toMatch(/EMAIL_FROM/);
    expect(result.error).toMatch(/verified in Brevo/);
  });

  it("handles network failure without faking success", async () => {
    fetchMock.mockRejectedValue(new Error("socket hang up"));
    const result = await sendEmail(input);
    expect(result.ok).toBe(false);
    expect(result.error).toMatch(/Could not reach Brevo/);
    expect(deliveries[0]).toMatchObject({ status: "failed" });
  });
});
