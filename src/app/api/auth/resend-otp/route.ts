import { NextRequest } from "next/server";
import { z } from "zod";
import mongoose from "mongoose";
import { connectDB } from "@/lib/db";
import { EmailVerification } from "@/lib/models/Identity";
import { fail, ok, handleApiError } from "@/lib/api";
import { generateOtp, hashOtp } from "@/lib/auth/tokens";
import { sendEmail, otpEmail, appBaseUrl } from "@/lib/email";
import { clientIp, consumeRateLimit } from "@/lib/rate-limit";

export async function POST(req: NextRequest) {
  const ip = clientIp(req);
  try {
    const parsed = z.object({ vid: z.string().min(1) }).safeParse(await req.json().catch(() => ({})));
    // Always return a generic message so this endpoint cannot be used to probe ids.
    const generic = ok({ message: "If this verification is still pending, a new code has been sent." });
    if (!parsed.success) return generic;
    const rl = consumeRateLimit(`resend-otp:${ip}`, 8, 15 * 60_000);
    if (!rl.allowed) return fail(`Too many requests. Try again in ${rl.retryAfterSeconds} seconds.`, 429);
    await connectDB();
    if (!mongoose.isValidObjectId(parsed.data.vid)) return generic;
    const verification = await EmailVerification.findById(parsed.data.vid);
    if (!verification || verification.consumedAt || verification.expiresAt.getTime() < Date.now() - 24 * 60 * 60_000) return generic;
    if (Date.now() - new Date(verification.lastSentAt).getTime() < 60_000) {
      return fail("Please wait 60 seconds before requesting a new code.", 429);
    }
    const otp = generateOtp();
    verification.otpHash = hashOtp(otp);
    verification.expiresAt = new Date(Date.now() + 10 * 60_000);
    verification.attempts = 0;
    verification.lastSentAt = new Date();
    verification.deliveryStatus = "pending";
    const link = `${appBaseUrl()}/activate?vid=${verification._id.toString()}`;
    const tpl = otpEmail("there", otp, verification.role, link);
    const sent = await sendEmail({ to: verification.email, subject: tpl.subject, html: tpl.html, text: tpl.text, kind: "email_verification" });
    verification.deliveryStatus = sent.ok ? "sent" : "failed";
    verification.deliveryId = sent.id;
    verification.deliveryError = sent.error;
    await verification.save();
    return sent.ok ? generic : fail("We could not send a new code right now. Please try again later or contact HR.", 502);
  } catch (e) {
    return handleApiError(e);
  }
}
