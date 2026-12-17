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
}

function appUrl() {
  return (process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000").replace(/\/$/, "");
}

/**
 * Sends a transactional email through Resend. Never fakes success:
 * every attempt is recorded in EmailDelivery and failures are returned to the caller.
 */
export async function sendEmail(input: SendEmailInput): Promise<SendEmailResult> {
  const apiKey = process.env.RESEND_API_KEY;
  const from = process.env.EMAIL_FROM;

  if (!apiKey) {
    const error = "Email service is not configured. Set RESEND_API_KEY on the server.";
    await logDelivery(input, "failed", undefined, error);
    return { ok: false, error };
  }
  if (!from) {
    const error = "EMAIL_FROM is not configured. Set it to a verified sender address, e.g. SMIT BOOTCAMP <no-reply@yourdomain.com>.";
    await logDelivery(input, "failed", undefined, error);
    return { ok: false, error };
  }
  if (process.env.NODE_ENV === "production" && /resend\.dev/i.test(from)) {
    const error = "EMAIL_FROM uses the Resend test sender. Verify a domain at resend.com/domains and set EMAIL_FROM to an address on that domain.";
    await logDelivery(input, "failed", undefined, error);
    return { ok: false, error };
  }

  try {
    const { Resend } = await import("resend");
    const resend = new Resend(apiKey);
    const result = await resend.emails.send({
      from,
      to: input.to,
      subject: input.subject,
      html: input.html,
      text: input.text,
    });
    if (result.error) {
      const error = result.error.message || "Email provider rejected the message.";
      await logDelivery(input, "failed", undefined, error);
      return { ok: false, error };
    }
    await logDelivery(input, "sent", result.data?.id);
    return { ok: true, id: result.data?.id };
  } catch (e) {
    const error = e instanceof Error ? e.message : "Email delivery failed.";
    await logDelivery(input, "failed", undefined, error);
    return { ok: false, error };
  }
}

async function logDelivery(input: SendEmailInput, status: "sent" | "failed", providerId?: string, error?: string) {
  try {
    await connectDB();
    await EmailDelivery.create({
      to: input.to,
      subject: input.subject,
      kind: input.kind,
      provider: "resend",
      status,
      providerId,
      error: error ? error.slice(0, 500) : undefined,
    });
  } catch (e) {
    console.error("Could not record email delivery", e);
  }
}

function shell(title: string, body: string) {
  return `<!doctype html><html><body style="margin:0;padding:24px;background:#F4F6FA;font-family:Segoe UI,Arial,sans-serif;color:#0B1F3A">
  <div style="max-width:560px;margin:0 auto;background:#ffffff;border:1px solid #dbe6f5;border-radius:18px;overflow:hidden">
    <div style="background:linear-gradient(135deg,#0B1F3A,#1769E0);padding:22px 28px;color:#fff">
      <div style="font-size:13px;letter-spacing:.18em;text-transform:uppercase;opacity:.8">SMIT BOOTCAMP</div>
      <div style="font-size:22px;font-weight:800;margin-top:4px">${title}</div>
    </div>
    <div style="padding:26px 28px;font-size:15px;line-height:1.6">${body}</div>
    <div style="padding:16px 28px;border-top:1px solid #eef2f8;font-size:12px;color:#5A6B82">Learn · Build · Innovate — this is an automated message, do not reply.</div>
  </div></body></html>`;
}

function button(href: string, label: string) {
  return `<p style="margin:22px 0"><a href="${href}" style="display:inline-block;background:#1769E0;color:#fff;text-decoration:none;padding:12px 20px;border-radius:10px;font-weight:700">${label}</a></p>`;
}

export function otpEmail(name: string, otp: string, role: string, link: string) {
  const html = shell(
    "Verify your email",
    `<p>Hello <strong>${escapeHtml(name)}</strong>,</p>
     <p>HR created a <strong>${escapeHtml(role)}</strong> account for you on SMIT BOOTCAMP. Enter this one-time code to verify your email address:</p>
     <div style="margin:18px 0;padding:16px;border-radius:14px;background:#EAF2FF;text-align:center;font-size:30px;font-weight:800;letter-spacing:.35em;color:#0B1F3A">${otp}</div>
     <p>This code expires in <strong>5 minutes</strong>. You can also open the verification page:</p>
     ${button(link, "Verify email")}
     <p style="color:#5A6B82;font-size:13px">If you did not expect this, ignore this email and tell your HR administrator.</p>`
  );
  return { subject: "Your SMIT BOOTCAMP verification code", html, text: `Your SMIT BOOTCAMP verification code is ${otp}. It expires in 5 minutes. Verify at ${link}` };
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
     <p style="color:#5A6B82;font-size:13px">If you did not request this, you can ignore this email. Your password will not change.</p>`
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
