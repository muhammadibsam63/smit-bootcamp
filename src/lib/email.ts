import nodemailer from "nodemailer";
import { connectDB } from "@/lib/db";
import { EmailDelivery } from "@/lib/models/Identity";

export interface SendEmailInput {
  to: string;
  subject: string;
  html: string;
  text?: string;
  kind: string;
}

export interface SendEmailResult {
  ok: boolean;
  id?: string;
  error?: string;
  errorCode?: string;
  responseCode?: number;
}

function appUrl() {
  return (process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000").replace(/\/$/, "");
}

export interface BrevoSender { name?: string; email: string }

/** Parse EMAIL_FROM as either "Display Name <sender@domain>" or a plain address. */
export function parseEmailFrom(from: string | undefined): BrevoSender | null {
  if (!from) return null;
  const trimmed = from.trim();
  const match = trimmed.match(/^(.*?)\s*<([^<>\s]+@[^<>\s]+)>$/);
  const email = (match ? match[2] : trimmed).trim().toLowerCase();
  const name = match ? match[1].trim().replace(/^"|"$/g, "") : "";
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return null;
  return name ? { name, email } : { email };
}

function brevoErrorMessage(status: number, body: unknown): string {
  const detail = body && typeof body === "object"
    ? String((body as { message?: unknown }).message || (body as { code?: unknown }).code || "")
    : "";
  if (status === 401 || /unauthorized|api.?key/i.test(detail)) {
    return "Brevo rejected the API key. Set BREVO_API_KEY to a valid Brevo HTTP API key (starts with xkeysib-) in the server environment.";
  }
  if (/sender|from|domain|not.*verif/i.test(detail)) {
    return "Brevo rejected the sender. Set EMAIL_FROM to a sender address verified in Brevo (Senders & IP / authenticated domain) and try again.";
  }
  const safe = detail.replace(/[\r\n]+/g, " ").slice(0, 200);
  return safe ? `Brevo could not deliver the email: ${safe}` : "Brevo could not deliver the email. Please try again later.";
}

/** True when either Brevo transport (HTTP API or SMTP relay) plus a sender is configured. */
export function isEmailConfigured(env: Record<string, string | undefined> = process.env): boolean {
  const apiKey = env.BREVO_API_KEY?.trim();
  const smtpKey = env.BREVO_SMTP_KEY?.trim() || (apiKey?.startsWith("xsmtpsib-") ? apiKey : undefined);
  const smtpLogin = env.BREVO_SMTP_LOGIN?.trim();
  return !!parseEmailFrom(env.EMAIL_FROM) && (!!apiKey?.startsWith("xkeysib-") || (!!smtpKey && !!smtpLogin));
}

export const OTP_EXPIRY_MINUTES = 10;

function domainOf(value: string | undefined): string | null {
  if (!value) return null;
  const at = value.lastIndexOf("@");
  return at >= 0 ? value.slice(at + 1).toLowerCase() : null;
}

/** Safe, credential-free view of the email configuration for HR diagnostics. */
export function emailDiagnostics(env: Record<string, string | undefined> = process.env) {
  const apiKey = env.BREVO_API_KEY?.trim();
  const smtpKey = env.BREVO_SMTP_KEY?.trim() || (apiKey?.startsWith("xsmtpsib-") ? apiKey : undefined);
  const smtpLogin = env.BREVO_SMTP_LOGIN?.trim();
  const sender = parseEmailFrom(env.EMAIL_FROM);
  const transport = apiKey?.startsWith("xkeysib-") ? "brevo_api" : smtpKey && smtpLogin ? "brevo_smtp" : "none";
  return {
    configured: isEmailConfigured(env),
    transport,
    host: transport === "brevo_smtp" ? "smtp-relay.brevo.com" : transport === "brevo_api" ? "api.brevo.com" : null,
    port: transport === "brevo_smtp" ? 587 : null,
    sender: sender?.email ?? null,
    senderDomain: domainOf(sender?.email),
    loginDomain: domainOf(smtpLogin),
    env: {
      BREVO_API_KEY: !!apiKey,
      BREVO_API_KEY_IS_XKEYSIB: !!apiKey?.startsWith("xkeysib-"),
      BREVO_SMTP_KEY: !!smtpKey,
      BREVO_SMTP_KEY_IS_XSMTP: !!smtpKey?.startsWith("xsmtpsib-"),
      BREVO_SMTP_LOGIN: !!smtpLogin,
      EMAIL_FROM: !!sender,
    },
  };
}

/** Structured, credential-free failure log so production logs show the real SMTP/API error. */
function logEmailFailure(input: SendEmailInput, transport: string, e: unknown, extra: Record<string, unknown> = {}) {
  const err = e as { code?: string; responseCode?: number; response?: string; message?: string } | null;
  const d = emailDiagnostics();
  console.error(JSON.stringify({
    event: "email_delivery_failed",
    transport,
    host: d.host,
    port: d.port,
    loginDomain: d.loginDomain,
    senderDomain: d.senderDomain,
    recipientDomain: domainOf(input.to),
    kind: input.kind,
    errorCode: err?.code ?? null,
    responseCode: err?.responseCode ?? null,
    response: err?.response ? String(err.response).replace(/[\r\n]+/g, " ").slice(0, 200) : null,
    ...extra,
  }));
}

function smtpErrorMessage(e: unknown): string {
  const err = e as { code?: string; responseCode?: number; response?: string; message?: string } | null;
  const detail = `${err?.response || ""} ${err?.message || ""}`;
  if (err?.code === "EAUTH" || err?.responseCode === 535 || /\b535\b|authentication failed|invalid login/i.test(detail)) {
    return "Brevo SMTP authentication failed. Set BREVO_SMTP_LOGIN to the exact SMTP login shown in Brevo under SMTP & API > SMTP (it may be a @smtp-brevo.com address, not necessarily your Gmail) and BREVO_SMTP_KEY to the matching SMTP key (starts with xsmtpsib-).";
  }
  if (/sender|from address|not authorized|domain|not.*verif/i.test(detail)) {
    return "Brevo rejected the sender. Set EMAIL_FROM to a sender address verified in Brevo (Senders & IP / authenticated domain) and try again.";
  }
  if (err?.code === "ETIMEDOUT" || err?.code === "ESOCKET" || /timed? ?out/i.test(detail)) {
    return "Brevo SMTP did not respond in time. The account stays pending; please resend the email.";
  }
  return "Could not deliver the email through Brevo SMTP. Please try again later.";
}

/**
 * Sends a transactional email through Brevo. Preferred transport is the HTTP
 * API (BREVO_API_KEY, xkeysib-); otherwise the Brevo SMTP relay is used when
 * BREVO_SMTP_KEY (xsmtpsib-) and BREVO_SMTP_LOGIN are set. Never fakes
 * success: every attempt is recorded in EmailDelivery and failures are
 * returned to the caller. Keys are server-only and never appear in errors,
 * logs or responses.
 */
export async function sendEmail(input: SendEmailInput): Promise<SendEmailResult> {
  const apiKey = process.env.BREVO_API_KEY?.trim();
  const smtpKey = process.env.BREVO_SMTP_KEY?.trim() || (apiKey?.startsWith("xsmtpsib-") ? apiKey : undefined);
  const smtpLogin = process.env.BREVO_SMTP_LOGIN?.trim();
  const sender = parseEmailFrom(process.env.EMAIL_FROM);

  if (!sender) {
    const error = "EMAIL_FROM is not configured correctly. Set it to a Brevo-verified sender, e.g. SMIT BOOTCAMP <no-reply@yourdomain.com>.";
    logEmailFailure(input, "none", null, { reason: "email_from_missing_or_invalid" });
    await logDelivery(input, "failed", undefined, error);
    return { ok: false, error };
  }
  if (apiKey?.startsWith("xkeysib-")) return sendViaBrevoApi(input, apiKey, sender);
  if (smtpKey && smtpLogin) return sendViaBrevoSmtp(input, smtpLogin, smtpKey, sender);

  const error = smtpKey && !smtpLogin
    ? "Email service is not fully configured. Set BREVO_SMTP_LOGIN to the SMTP login shown in Brevo under SMTP & API > SMTP (it may be a @smtp-brevo.com address), or set BREVO_API_KEY to a Brevo HTTP API key starting with xkeysib-."
    : "Email service is not configured. Set BREVO_API_KEY (a Brevo HTTP API key starting with xkeysib-), or BREVO_SMTP_KEY (xsmtpsib- SMTP key) together with BREVO_SMTP_LOGIN, on the server.";
  logEmailFailure(input, "none", null, { reason: "transport_not_configured" });
  await logDelivery(input, "failed", undefined, error);
  return { ok: false, error };
}

async function sendViaBrevoSmtp(input: SendEmailInput, login: string, key: string, sender: BrevoSender): Promise<SendEmailResult> {
  const transport = nodemailer.createTransport({
    host: "smtp-relay.brevo.com",
    port: 587,
    secure: false,
    requireTLS: true,
    auth: { user: login, pass: key },
    connectionTimeout: 10_000,
    greetingTimeout: 10_000,
    socketTimeout: 15_000,
  });
  try {
    const info = await transport.sendMail({
      from: sender.name ? { name: sender.name, address: sender.email } : sender.email,
      to: input.to,
      subject: input.subject,
      html: input.html,
      ...(input.text ? { text: input.text } : {}),
    });
    const id = typeof info?.messageId === "string" ? info.messageId : undefined;
    await logDelivery(input, "sent", id);
    return { ok: true, id };
  } catch (e) {
    const error = smtpErrorMessage(e);
    logEmailFailure(input, "brevo_smtp", e);
    await logDelivery(input, "failed", undefined, error);
    const err = e as { code?: string; responseCode?: number };
    return { ok: false, error, errorCode: err?.code, responseCode: err?.responseCode };
  } finally {
    transport.close?.();
  }
}

async function sendViaBrevoApi(input: SendEmailInput, apiKey: string, sender: BrevoSender): Promise<SendEmailResult> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 10_000);
  try {
    const response = await fetch("https://api.brevo.com/v3/smtp/email", {
      method: "POST",
      headers: {
        "api-key": apiKey,
        "Content-Type": "application/json",
        Accept: "application/json",
      },
      body: JSON.stringify({
        sender,
        to: [{ email: input.to }],
        subject: input.subject,
        htmlContent: input.html,
        ...(input.text ? { textContent: input.text } : {}),
      }),
      signal: controller.signal,
    });
    const body = await response.json().catch(() => null) as { messageId?: string } | null;
    if (!response.ok) {
      const error = brevoErrorMessage(response.status, body);
      logEmailFailure(input, "brevo_api", null, { responseCode: response.status });
      await logDelivery(input, "failed", undefined, error);
      return { ok: false, error, responseCode: response.status };
    }
    await logDelivery(input, "sent", body?.messageId);
    return { ok: true, id: body?.messageId };
  } catch (e) {
    const error = e instanceof Error && e.name === "AbortError"
      ? "Brevo did not respond in time. The account stays pending; please resend the email."
      : "Could not reach Brevo to deliver the email. Please try again later.";
    logEmailFailure(input, "brevo_api", e);
    await logDelivery(input, "failed", undefined, error);
    return { ok: false, error };
  } finally {
    clearTimeout(timeout);
  }
}

async function logDelivery(input: SendEmailInput, status: "sent" | "failed", providerId?: string, error?: string) {
  try {
    await connectDB();
    await EmailDelivery.create({
      to: input.to,
      subject: input.subject,
      kind: input.kind,
      provider: "brevo",
      status,
      providerId,
      error: error ? error.slice(0, 500) : undefined,
    });
  } catch (e) {
    console.error("Could not record email delivery", e);
  }
}

function shell(title: string, body: string) {
  return `<!doctype html><html><body style="margin:0;padding:24px;background:#F7F7F2;font-family:Segoe UI,Arial,sans-serif;color:#003D32">
  <div style="max-width:560px;margin:0 auto;background:#ffffff;border:1px solid #dbe6f5;border-radius:18px;overflow:hidden">
    <div style="background:linear-gradient(135deg,#003D32,#064E3B);padding:22px 28px;color:#fff">
      <div style="font-size:13px;letter-spacing:.18em;text-transform:uppercase;opacity:.8">SMIT BOOTCAMP</div>
      <div style="font-size:22px;font-weight:800;margin-top:4px">${title}</div>
    </div>
    <div style="padding:26px 28px;font-size:15px;line-height:1.6">${body}</div>
    <div style="padding:16px 28px;border-top:1px solid #eef2f8;font-size:12px;color:#6B7280">Learn · Build · Innovate — this is an automated message, do not reply.</div>
  </div></body></html>`;
}

function button(href: string, label: string) {
  return `<p style="margin:22px 0"><a href="${href}" style="display:inline-block;background:#064E3B;color:#fff;text-decoration:none;padding:12px 20px;border-radius:10px;font-weight:700">${label}</a></p>`;
}

export function otpEmail(name: string, otp: string, role: string, link: string) {
  const html = shell(
    "Verify your email",
    `<p>Hello <strong>${escapeHtml(name)}</strong>,</p>
     <p>HR created a <strong>${escapeHtml(role)}</strong> account for you on SMIT BOOTCAMP. Enter this one-time code to verify your email address:</p>
     <div style="margin:18px 0;padding:16px;border-radius:14px;background:#E4F3EC;text-align:center;font-size:30px;font-weight:800;letter-spacing:.35em;color:#003D32">${otp}</div>
     <p>This code expires in <strong>10 minutes</strong>. You can also open the verification page:</p>
     ${button(link, "Verify email")}
     <p style="color:#6B7280;font-size:13px">If you did not expect this, ignore this email and tell your HR administrator.</p>`
  );
  return { subject: "Your SMIT BOOTCAMP verification code", html, text: `Your SMIT BOOTCAMP verification code is ${otp}. It expires in 10 minutes. Verify at ${link}` };
}

export function invitationEmail(name: string, role: string, link: string) {
  const html = shell(
    "Activate your account",
    `<p>Hello <strong>${escapeHtml(name)}</strong>,</p>
     <p>Your email is verified. Set your own password to activate your <strong>${escapeHtml(role)}</strong> account.</p>
     ${button(link, "Create my password")}
     <p>This link can be used once and expires in <strong>24 hours</strong>. Never share it with anyone.</p>`
  );
  return { subject: "Activate your SMIT BOOTCAMP account", html, text: `Activate your SMIT BOOTCAMP account: ${link} (valid 24 hours, single use).` };
}

export function passwordResetEmail(name: string, link: string) {
  const html = shell(
    "Reset your password",
    `<p>Hello <strong>${escapeHtml(name)}</strong>,</p>
     <p>We received a request to reset your password. This link is single-use and expires in 30 minutes.</p>
     ${button(link, "Reset password")}
     <p style="color:#6B7280;font-size:13px">If you did not request this, you can ignore this email. Your password will not change.</p>`
  );
  return { subject: "Reset your SMIT BOOTCAMP password", html, text: `Reset your SMIT BOOTCAMP password: ${link} (valid 30 minutes, single use).` };
}

export function accountActivatedEmailHr(name: string, role: string, email: string) {
  return {
    subject: `Account activated: ${name} (${role})`,
    html: shell(
      "Account activated",
      `<p><strong>${escapeHtml(name)}</strong> (${escapeHtml(email)}) completed email verification and set their password. The ${escapeHtml(role)} account is now active.</p>`
    ),
  };
}

export function notificationEmail(title: string, body: string, link?: string) {
  return {
    subject: `SMIT BOOTCAMP: ${title}`,
    html: shell(escapeHtml(title), `<p>${escapeHtml(body)}</p>${link ? button(`${appUrl()}${link}`, "Open") : ""}`),
  };
}

export function appBaseUrl() {
  return appUrl();
}

function escapeHtml(s: string) {
  return String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c] as string));
}
