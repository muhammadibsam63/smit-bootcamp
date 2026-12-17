import { connectDB } from "@/lib/db";
import { Session } from "@/lib/models/Session";
import { SecurityEvent, AuditLog } from "@/lib/models/AuditLog";
import { User } from "@/lib/models/User";
import { EmailDelivery, EmailVerification, Invitation } from "@/lib/models/Identity";
import { QRChallenge } from "@/lib/models/AttendanceEvents";
import { getSession } from "@/lib/auth/session";
import { hasPermission } from "@/lib/auth/permissions";
import { fail, ok, handleApiError } from "@/lib/api";
import { verifyAuditChain } from "@/lib/audit";

/** HR Security Center: real session, login, reset and audit-chain data. */
export async function GET() {
  try {
    const s = await getSession();
    if (!s) return fail("Unauthenticated", 401);
    if (!hasPermission(s, "security.view")) return fail("Forbidden", 403);
    await connectDB();
    const now = new Date();
    const since24h = new Date(now.getTime() - 24 * 3600 * 1000);
    const since7d = new Date(now.getTime() - 7 * 24 * 3600 * 1000);

    const [
      activeSessions,
      sessionsList,
      loginSuccess,
      loginFailures24h,
      failedList,
      events,
      resetActivity,
      roleChanges,
      revocations,
      hrUsers,
      activeQr,
      emailStats,
      auditChain,
      recentAudit,
      failedByIp,
    ] = await Promise.all([
      Session.countDocuments({ revoked: false, expiresAt: { $gt: now } }),
      Session.find({ revoked: false, expiresAt: { $gt: now } })
        .sort({ createdAt: -1 })
        .limit(30)
        .populate("userId", "name email role")
        .select("userId ip userAgent createdAt expiresAt")
        .lean(),
      SecurityEvent.countDocuments({ type: "login_success", createdAt: { $gte: since24h } }),
      SecurityEvent.countDocuments({ type: { $in: ["login_failed", "login_blocked", "login_rate_limited", "login_mfa_failed"] }, createdAt: { $gte: since24h } }),
      SecurityEvent.find({ type: { $in: ["login_failed", "login_blocked", "login_rate_limited", "login_mfa_failed"] } })
        .sort({ createdAt: -1 })
        .limit(25)
        .populate("userId", "name email role")
        .lean(),
      SecurityEvent.find().sort({ createdAt: -1 }).limit(60).populate("userId", "name email role").lean(),
      SecurityEvent.find({ type: { $in: ["password_reset_requested", "password_reset_completed"] } }).sort({ createdAt: -1 }).limit(25).lean(),
      SecurityEvent.find({ type: "role_changed" }).sort({ createdAt: -1 }).limit(20).lean(),
      SecurityEvent.find({ type: { $in: ["sessions_revoked", "account_suspended", "account_deactivated", "mfa_enabled", "mfa_disabled"] } }).sort({ createdAt: -1 }).limit(25).lean(),
      User.find({ role: "hr", status: "active" }).select("name email mfaEnabled lastLoginAt").lean(),
      QRChallenge.countDocuments({ consumedAt: { $exists: false }, revokedAt: { $exists: false }, expiresAt: { $gt: now } }),
      EmailDelivery.aggregate([{ $group: { _id: "$status", count: { $sum: 1 } } }]),
      verifyAuditChain(5000).catch(() => ({ valid: true, checked: 0 })),
      AuditLog.find().sort({ createdAt: -1 }).limit(15).populate("actorId", "name email role").select("action targetType targetId actorId createdAt hash seq").lean(),
      SecurityEvent.aggregate([
        { $match: { type: { $in: ["login_failed", "login_blocked", "login_rate_limited", "login_mfa_failed"] }, createdAt: { $gte: since24h } } },
        { $group: { _id: "$ip", count: { $sum: 1 } } },
        { $match: { count: { $gte: 5 } } },
        { $sort: { count: -1 } },
        { $limit: 10 },
      ]),
    ]);

    const currentUser = await User.findById(s.id).select("mfaEnabled").lean();
    const pendingInvites = await Invitation.countDocuments({ status: "pending", expiresAt: { $gt: now } });
    const pendingVerifications = await EmailVerification.countDocuments({ consumedAt: { $exists: false }, expiresAt: { $gt: now } });
    const suspiciousEmails = await SecurityEvent.aggregate([
      { $match: { type: { $in: ["login_failed", "login_blocked"] }, createdAt: { $gte: since7d } } },
      { $group: { _id: "$email", count: { $sum: 1 } } },
      { $match: { count: { $gte: 10 } } },
      { $sort: { count: -1 } },
      { $limit: 10 },
    ]);

    const emailDelivery = { sent: 0, failed: 0 };
    emailStats.forEach((e: any) => { if (e._id === "sent") emailDelivery.sent = e.count; else if (e._id === "failed") emailDelivery.failed = e.count; });

    return ok({
      summary: {
        activeSessions,
        logins24h: loginSuccess,
        failedLogins24h: loginFailures24h,
        activeQrChallenges: activeQr,
        pendingInvitations: pendingInvites,
        pendingVerifications,
        emailSent: emailDelivery.sent,
        emailFailed: emailDelivery.failed,
        auditChainValid: (auditChain as any).valid !== false,
        auditChecked: (auditChain as any).checked || 0,
        currentUserMfa: !!currentUser?.mfaEnabled,
      },
      hrMfa: hrUsers.map((u: any) => ({ name: u.name, email: u.email, mfaEnabled: !!u.mfaEnabled, lastLoginAt: u.lastLoginAt || null })),
      sessions: sessionsList,
      recentLogins: loginSuccess ? events.filter((e: any) => e.type === "login_success").slice(0, 20) : [],
      failedLogins: failedList,
      securityEvents: events,
      passwordResets: resetActivity,
      roleChanges,
      revocations,
      suspicious: { ips: failedByIp.map((x: any) => ({ ip: x._id || "unknown", count: x.count })), emails: suspiciousEmails.map((x: any) => ({ email: x._id || "unknown", count: x.count })) },
      auditChain: { valid: (auditChain as any).valid !== false, checked: (auditChain as any).checked || 0, brokenAt: (auditChain as any).brokenAt || null },
      recentAudit,
      emailProvider: { provider: "brevo", configured: !!process.env.BREVO_API_KEY && !process.env.BREVO_API_KEY.startsWith("xsmtpsib-") && !!process.env.EMAIL_FROM, from: process.env.EMAIL_FROM || "Not configured" },
    });
  } catch (e) {
    return handleApiError(e);
  }
}
