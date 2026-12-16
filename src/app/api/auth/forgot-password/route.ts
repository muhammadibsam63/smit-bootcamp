import { NextRequest } from "next/server";
import { z } from "zod";
import { connectDB } from "@/lib/db";
import { User } from "@/lib/models/User";
import { PasswordReset } from "@/lib/models/Permission";
import crypto from "crypto";
import { ok, handleApiError } from "@/lib/api";
export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const email = z.string().email().parse(body.email);
    await connectDB();
    const user = await User.findOne({ email: email.toLowerCase() });
    if (user && user.status === "active") {
      const token = crypto.randomBytes(32).toString("hex");
      const tokenHash = crypto.createHash("sha256").update(token).digest("hex");
      const expiresAt = new Date(Date.now() + 1000 * 60 * 30);
      await PasswordReset.create({ userId: user._id, tokenHash, expiresAt });
      if (process.env.RESEND_API_KEY) {
        try {
          const { Resend } = await import("resend");
          const resend = new Resend(process.env.RESEND_API_KEY);
          const base = process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000";
          await resend.emails.send({ from: process.env.EMAIL_FROM || "SMIT BOOTCAMP <no-reply@smit.local>", to: user.email, subject: "Reset your SMIT BOOTCAMP password", html: `<p>Reset link: ${base}/reset-password?token=${token}</p><p>Expires in 30 minutes.</p>` });
        } catch (e) { console.error("email send failed", e); }
      }
      if (process.env.NODE_ENV !== "production") console.log(`[DEV] Password reset token for ${email}: ${token}`);
    }
    return ok({ message: "If the account exists, a reset link has been sent." });
  } catch (e) { return handleApiError(e); }
}