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

const smtp = vi.hoisted(() => ({ sendMail: vi.fn(), createTransport: vi.fn() }));
vi.mock("nodemailer", () => ({ default: { createTransport: smtp.createTransport } }));

import { emailDiagnostics, isEmailConfigured, otpEmail, parseEmailFrom, sendEmail } from "@/lib/email";

const input = { to: "student@example.com", subject: "Code", html: "<p>hi</p>", text: "hi", kind: "email_verification" };
const fetchMock = vi.fn();

beforeEach(() => {
  deliveries.length = 0;
  fetchMock.mockReset();
  smtp.sendMail.mockReset();
  smtp.createTransport.mockReset();
  smtp.createTransport.mockReturnValue({ sendMail: smtp.sendMail, close: vi.fn() });
  delete process.env.BREVO_SMTP_KEY;
  delete process.env.BREVO_SMTP_LOGIN;
  vi.stubGlobal("fetch", fetchMock);
  process.env.BREVO_API_KEY = "xkeysib-test-key-not-real";
  process.env.EMAIL_FROM = "SMIT BOOTCAMP <no-reply@example.com>";
});
afterEach(() => {
  vi.unstubAllGlobals();
  delete process.env.BREVO_API_KEY;
  delete process.env.BREVO_SMTP_KEY;
  delete process.env.BREVO_SMTP_LOGIN;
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

  it("asks for BREVO_SMTP_LOGIN when only an xsmtpsib- SMTP key is present", async () => {
    process.env.BREVO_API_KEY = "xsmtpsib-test-smtp-key-not-real";
    const result = await sendEmail(input);
    expect(result.ok).toBe(false);
    expect(result.error).toMatch(/BREVO_SMTP_LOGIN/);
    expect(result.error).toMatch(/xkeysib-/);
    expect(result.error).not.toContain("xsmtpsib-test");
    expect(fetchMock).not.toHaveBeenCalled();
    expect(smtp.createTransport).not.toHaveBeenCalled();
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

describe("sendEmail via Brevo SMTP relay", () => {
  beforeEach(() => {
    delete process.env.BREVO_API_KEY;
    process.env.BREVO_SMTP_KEY = "xsmtpsib-test-smtp-key-not-real";
    process.env.BREVO_SMTP_LOGIN = "login@smtp-brevo.com";
  });

  it("sends through smtp-relay.brevo.com:587 STARTTLS and logs provider=brevo", async () => {
    smtp.sendMail.mockResolvedValue({ messageId: "<smtp123@brevo>" });
    const result = await sendEmail(input);
    expect(result).toEqual({ ok: true, id: "<smtp123@brevo>" });
    expect(fetchMock).not.toHaveBeenCalled();
    expect(smtp.createTransport).toHaveBeenCalledWith(expect.objectContaining({
      host: "smtp-relay.brevo.com",
      port: 587,
      secure: false,
      requireTLS: true,
      auth: { user: "login@smtp-brevo.com", pass: "xsmtpsib-test-smtp-key-not-real" },
    }));
    expect(smtp.sendMail).toHaveBeenCalledWith({
      from: { name: "SMIT BOOTCAMP", address: "no-reply@example.com" },
      to: "student@example.com",
      subject: "Code",
      html: "<p>hi</p>",
      text: "hi",
    });
    expect(deliveries[0]).toMatchObject({ provider: "brevo", status: "sent", providerId: "<smtp123@brevo>" });
  });

  it("maps SMTP 535 auth failure to BREVO_SMTP_LOGIN guidance without leaking the key", async () => {
    smtp.sendMail.mockRejectedValue(Object.assign(new Error("535 5.7.8 Authentication failed"), { code: "EAUTH", responseCode: 535 }));
    const result = await sendEmail(input);
    expect(result.ok).toBe(false);
    expect(result.error).toMatch(/BREVO_SMTP_LOGIN/);
    expect(result.error).toMatch(/@smtp-brevo\.com/);
    expect(result.error).not.toContain("xsmtpsib-test");
    expect(deliveries[0]).toMatchObject({ provider: "brevo", status: "failed" });
  });

  it("maps an unverified sender rejection to an EMAIL_FROM message", async () => {
    smtp.sendMail.mockRejectedValue(Object.assign(new Error("550 sender not authorized"), { responseCode: 550 }));
    const result = await sendEmail(input);
    expect(result.ok).toBe(false);
    expect(result.error).toMatch(/EMAIL_FROM/);
    expect(result.error).toMatch(/verified in Brevo/);
  });

  it("prefers the HTTP API when a valid xkeysib- key is also set", async () => {
    process.env.BREVO_API_KEY = "xkeysib-test-key-not-real";
    fetchMock.mockResolvedValue({ ok: true, status: 201, json: async () => ({ messageId: "<api@brevo>" }) });
    const result = await sendEmail(input);
    expect(result).toEqual({ ok: true, id: "<api@brevo>" });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(smtp.createTransport).not.toHaveBeenCalled();
  });

  it("fails clearly when SMTP key is set without a login", async () => {
    delete process.env.BREVO_SMTP_LOGIN;
    const result = await sendEmail(input);
    expect(result.ok).toBe(false);
    expect(result.error).toMatch(/BREVO_SMTP_LOGIN/);
    expect(smtp.createTransport).not.toHaveBeenCalled();
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe("isEmailConfigured", () => {
  const base = { EMAIL_FROM: "SMIT BOOTCAMP <no-reply@example.com>" };
  it("accepts either transport", () => {
    expect(isEmailConfigured({ ...base, BREVO_API_KEY: "xkeysib-x" })).toBe(true);
    expect(isEmailConfigured({ ...base, BREVO_SMTP_KEY: "xsmtpsib-x", BREVO_SMTP_LOGIN: "login@smtp-brevo.com" })).toBe(true);
    expect(isEmailConfigured({ ...base, BREVO_API_KEY: "xsmtpsib-x", BREVO_SMTP_LOGIN: "login@smtp-brevo.com" })).toBe(true);
  });
  it("rejects incomplete config", () => {
    expect(isEmailConfigured({ ...base })).toBe(false);
    expect(isEmailConfigured({ ...base, BREVO_SMTP_KEY: "xsmtpsib-x" })).toBe(false);
    expect(isEmailConfigured({ BREVO_API_KEY: "xkeysib-x" })).toBe(false);
  });
});

describe("emailDiagnostics", () => {
  it("reports SMTP transport with domains only, never credential values", () => {
    const d = emailDiagnostics({
      EMAIL_FROM: "SMIT BOOTCAMP <sender@gmail.com>",
      BREVO_SMTP_KEY: "xsmtpsib-secret-value",
      BREVO_SMTP_LOGIN: "abc123@smtp-brevo.com",
    });
    expect(d.transport).toBe("brevo_smtp");
    expect(d.host).toBe("smtp-relay.brevo.com");
    expect(d.port).toBe(587);
    expect(d.loginDomain).toBe("smtp-brevo.com");
    expect(d.senderDomain).toBe("gmail.com");
    expect(JSON.stringify(d)).not.toContain("secret-value");
    expect(JSON.stringify(d)).not.toContain("abc123");
  });
  it("flags a Gmail login domain so the mismatch is visible", () => {
    const d = emailDiagnostics({
      EMAIL_FROM: "SMIT BOOTCAMP <sender@gmail.com>",
      BREVO_SMTP_KEY: "xsmtpsib-x",
      BREVO_SMTP_LOGIN: "someone@gmail.com",
    });
    expect(d.loginDomain).toBe("gmail.com");
    expect(d.env.BREVO_API_KEY).toBe(false);
  });
  it("logs a structured credential-free failure on SMTP 535", async () => {
    delete process.env.BREVO_API_KEY;
    process.env.BREVO_SMTP_KEY = "xsmtpsib-secret-value";
    process.env.BREVO_SMTP_LOGIN = "someone@gmail.com";
    smtp.sendMail.mockRejectedValue(Object.assign(new Error("535 Authentication failed"), { code: "EAUTH", responseCode: 535, response: "535 5.7.8 Authentication failed" }));
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    const result = await sendEmail(input);
    expect(result.ok).toBe(false);
    expect(result.errorCode).toBe("EAUTH");
    expect(result.responseCode).toBe(535);
    const logged = spy.mock.calls.map((c) => String(c[0])).join("\n");
    expect(logged).toContain("email_delivery_failed");
    expect(logged).toContain("brevo_smtp");
    expect(logged).toContain("gmail.com");
    expect(logged).not.toContain("secret-value");
    expect(logged).not.toContain("student@example.com");
    spy.mockRestore();
  });
  it("OTP email states the 10 minute expiry", () => {
    const tpl = otpEmail("Test", "123456", "student", "https://example.com/activate?vid=x");
    expect(tpl.text).toContain("10 minutes");
    expect(tpl.html).toContain("10 minutes");
  });
});
