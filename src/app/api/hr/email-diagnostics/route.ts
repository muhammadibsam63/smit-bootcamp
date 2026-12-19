import { getSession } from "@/lib/auth/session";
import { hasPermission } from "@/lib/auth/permissions";
import { fail, ok, handleApiError } from "@/lib/api";
import { emailDiagnostics, sendEmail, notificationEmail } from "@/lib/email";
import { clientIp, consumeRateLimit } from "@/lib/rate-limit";

/**
 * HR-only email diagnostics. GET returns the safe, credential-free
 * configuration view (transport, host/port, sender, login domain, env
 * presence booleans — never values). POST sends a real test email to the
 * logged-in HR user and returns the exact safe result, so production
 * delivery (and the precise SMTP/API error when it fails) can be verified
 * from the HR Security Center instead of guessing.
 */
async function requireHr() {
  const s = await getSession();
  if (!s) return { error: fail("Unauthenticated", 401) };
  if (s.role !== "hr" || !hasPermission(s, "security.view")) return { error: fail("Forbidden", 403) };
  return { session: s };
}

export async function GET() {
  try {
    const { error } = await requireHr();
    if (error) return error;
    return ok(emailDiagnostics());
  } catch (e) {
    return handleApiError(e);
  }
}

export async function POST(req: Request) {
  try {
    const { session, error } = await requireHr();
    if (error || !session) return error!;
    const rl = consumeRateLimit(`email-test:${session.id}:${clientIp(req)}`, 5, 15 * 60_000);
    if (!rl.allowed) return fail(`Too many test emails. Try again in ${rl.retryAfterSeconds} seconds.`, 429);

    const tpl = notificationEmail(
      "Email delivery test",
      `Hello ${session.name}, this is a test email from SMIT BOOTCAMP sent from the HR Security Center. If you received it, production email delivery is working.`
    );
    const sent = await sendEmail({
      to: session.email,
      subject: tpl.subject,
      html: tpl.html,
      text: "SMIT BOOTCAMP email delivery test. If you received this, production email delivery is working.",
      kind: "hr_email_test",
    });
    return ok({
      diagnostics: emailDiagnostics(),
      test: {
        ok: sent.ok,
        messageId: sent.id ?? null,
        error: sent.ok ? null : sent.error ?? "Delivery failed",
        errorCode: sent.errorCode ?? null,
        responseCode: sent.responseCode ?? null,
        sentTo: session.email,
      },
    });
  } catch (e) {
    return handleApiError(e);
  }
}
