import { NextRequest } from "next/server";
import { z } from "zod";
import { connectDB } from "@/lib/db";
import { User } from "@/lib/models/User";
import { Session } from "@/lib/models/Session";
import { Attendance } from "@/lib/models/Attendance";
import { Batch, Enrollment } from "@/lib/models/Academic";
import { isValidObjectId } from "mongoose";
import { AuditLog, SecurityEvent } from "@/lib/models/AuditLog";
import { getSession, revokeUserSessions } from "@/lib/auth/session";
import { hasPermission } from "@/lib/auth/permissions";
import { resolvePermissionsForEdit, selfRoleOrPermissionChangeError } from "@/lib/role-permissions";
import { fail, ok, handleApiError } from "@/lib/api";
import { audit, newCorrelationId } from "@/lib/audit";
import { clientIp } from "@/lib/rate-limit";
import { ensureStudentEnrollment } from "@/lib/enrollment-repair";
import { mergeProfilePatch, profileDisplayFields } from "@/lib/uploads";

async function activeHrCount() {
  return User.countDocuments({ role: "hr", status: "active", deletedAt: { $exists: false } });
}

export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const s = await getSession();
    if (!s) return fail("Unauthenticated", 401);
    const { id } = await params;
    if (s.role !== "hr" && s.id !== id) return fail("Forbidden", 403);
    await connectDB();
    const user = await User.findById(id)
      .select("-passwordHash -mfaSecret")
      .populate("bootcampId", "name")
      .populate("batchId", "name code")
      .populate("campusId", "name city");
    if (!user) return fail("User not found", 404);
    if (s.role !== "hr" && s.id !== id) return fail("Forbidden", 403);

    const [sessions, attendanceSummary, auditHistory, recentAttendance] = await Promise.all([
      Session.find({ userId: id, revoked: false, expiresAt: { $gt: new Date() } })
        .select("ip userAgent createdAt expiresAt")
        .sort({ createdAt: -1 })
        .limit(10)
        .lean(),
      Attendance.aggregate([
        { $match: { studentId: user._id } },
        { $group: { _id: "$status", count: { $sum: 1 } } },
      ]),
      AuditLog.find({ $or: [{ targetId: id }, { actorId: user._id }] })
        .sort({ createdAt: -1 })
        .limit(12)
        .select("action targetType createdAt metadata")
        .lean(),
      Attendance.find({ studentId: user._id }).sort({ date: -1 }).limit(8).select("date status checkInAt checkOutAt workedMinutes method").lean(),
    ]);

    const summary: Record<string, number> = {};
    attendanceSummary.forEach((a: any) => { summary[a._id] = a.count; });
    const presentDays = (summary.present || 0) + (summary.late || 0);
    const totalDays = Object.values(summary).reduce((a, b) => a + b, 0);

    return ok({
      user,
      sessions: sessions.map((x: any) => ({
        id: String(x._id),
        ip: x.ip || "Unknown",
        userAgent: x.userAgent || "Unknown device",
        createdAt: x.createdAt,
        expiresAt: x.expiresAt,
      })),
      attendanceSummary: { ...summary, total: totalDays, rate: totalDays ? Math.round((presentDays / totalDays) * 100) : 0 },
      recentAttendance,
      auditHistory,
      mfaEnabled: (user as any).mfaEnabled,
      display: profileDisplayFields(user as any),
    });
  } catch (e) {
    return handleApiError(e);
  }
}

const patchSchema = z.object({
  name: z.string().trim().min(2).max(120).optional(),
  role: z.enum(["hr", "staff", "mentor", "student"]).optional(),
  status: z.enum(["active", "suspended", "deactivated"]).optional(),
  permissions: z.array(z.string()).optional(),
  bootcampId: z.string().nullable().optional(),
  batchId: z.string().nullable().optional(),
  campusId: z.string().nullable().optional(),
  profile: z
    .object({
      phone: z.string().max(30).optional(),
      designation: z.string().max(80).optional(),
      department: z.string().max(80).optional(),
      bio: z.string().max(600).optional(),
      avatarUrl: z.string().max(500).nullable().optional(),
      avatarPublicId: z.string().max(300).nullable().optional(),
    })
    .optional(),
});

export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const ip = clientIp(req);
  const correlationId = newCorrelationId();
  try {
    const s = await getSession();
    if (!s) return fail("Unauthenticated", 401);
    const { id } = await params;
    await connectDB();
    const user = await User.findById(id);
    if (!user) return fail("User not found", 404);

    const body = await req.json();

    // Users can edit only their own basic profile; HR manages everything else.
    if (s.role !== "hr") {
      if (s.id !== id) return fail("Forbidden", 403);
      const selfSchema = z.object({
        name: z.string().trim().min(2).max(120).optional(),
        profile: patchSchema.shape.profile,
      });
      const parsed = selfSchema.safeParse(body);
      if (!parsed.success) return fail(parsed.error.issues[0]?.message || "Invalid input", 400);
      if (parsed.data.name) user.name = parsed.data.name;
      if (parsed.data.profile) user.profile = mergeProfilePatch(user.profile as any, parsed.data.profile) as any;
      await user.save();
      return ok({ updated: true });
    }

    if (!hasPermission(s, "users.update")) return fail("You do not have permission to edit users.", 403);
    const parsed = patchSchema.safeParse(body);
    if (!parsed.success) return fail(parsed.error.issues[0]?.message || "Invalid input", 400);
    const d = parsed.data;

    const before = {
      name: user.name,
      role: user.role,
      status: user.status,
      permissions: user.permissions,
      bootcampId: user.bootcampId?.toString(),
      batchId: user.batchId?.toString(),
      campusId: user.campusId?.toString(),
    };

    // Protect the last active HR administrator.
    const isTargetActiveHr = user.role === "hr" && user.status === "active";
    const losingHr = (d.role && d.role !== "hr") || (d.status && d.status !== "active");
    if (isTargetActiveHr && losingHr) {
      const count = await activeHrCount();
      if (count <= 1) return fail("You cannot remove, suspend or demote the last active HR administrator.", 409);
    }
    if (d.status === "suspended" && s.id === id) return fail("You cannot suspend your own account.", 400);

    // Nobody may change their own role or permissions, HR included.
    const selfError = selfRoleOrPermissionChangeError(s.id, id, {
      roleChanged: d.role !== undefined && d.role !== before.role,
      permissionsChanged: d.permissions !== undefined,
    });
    if (selfError) return fail(selfError, 403);

    if (d.name !== undefined) user.name = d.name;
    if (d.role !== undefined) user.role = d.role;
    // Role change re-applies the new role profile (legit custom extras are
    // preserved, forbidden keys stripped). An explicit permission list from
    // Edit defines the custom extras; profile keys always stay.
    if (d.role !== undefined || d.permissions !== undefined) {
      user.permissions = resolvePermissionsForEdit(user.role, before.permissions, d.permissions);
      user.permissionsCustomized = user.role !== "hr";
    }
    if (d.role === "hr") { user.permissions = []; user.permissionsCustomized = false; }
    if (d.profile) user.profile = mergeProfilePatch(user.profile as any, d.profile) as any;
    if (d.bootcampId !== undefined) user.bootcampId = (d.bootcampId || null) as any;
    if (d.batchId !== undefined) user.batchId = (d.batchId || null) as any;
    if (d.campusId !== undefined) user.campusId = (d.campusId || null) as any;
    // A chosen batch is the source of truth: validate it and sync the user's
    // bootcamp/campus from it so dropdown, enrollment and QR always agree.
    if (d.batchId) {
      if (!isValidObjectId(d.batchId)) return fail("Selected batch is not valid.", 400);
      const batch = await Batch.findById(d.batchId).select("bootcampId campusId status").lean();
      if (!batch) return fail("Selected batch does not exist. Create a batch first, then assign it.", 400);
      if (["archived", "cancelled", "completed"].includes(batch.status)) return fail("This batch is not active. Choose a planned or active batch.", 400);
      if (d.bootcampId && String(batch.bootcampId) !== d.bootcampId) {
        return fail("This batch belongs to a different bootcamp. Choose a batch for the selected bootcamp, or create one first.", 400);
      }
      if (d.campusId && batch.campusId && String(batch.campusId) !== d.campusId) {
        return fail("This batch belongs to a different campus. Choose a batch for the selected campus, or create one first.", 400);
      }
      user.bootcampId = batch.bootcampId as any;
      if (batch.campusId) user.campusId = batch.campusId as any;
    }

    if (d.status === "active" && !user.emailVerified && user.status !== "active") {
      return fail("This account has not verified its email yet, so it cannot be activated from Edit. Resend the verification code instead.", 409);
    }
    let revokeSessions = false;
    if (d.status !== undefined && d.status !== user.status) {
      if (d.status === "suspended") {
        user.status = "suspended";
        user.suspendedAt = new Date();
        revokeSessions = true;
      } else if (d.status === "deactivated") {
        user.status = "deactivated";
        user.deactivatedAt = new Date();
        revokeSessions = true;
      } else {
        user.status = "active";
        user.suspendedAt = undefined;
        user.deactivatedAt = undefined;
        user.deletedAt = undefined;
      }
    }
    if (d.role !== undefined && d.role !== before.role) revokeSessions = true;

    await user.save();
    // Keep the Enrollment record in sync on EVERY HR save of a student,
    // not only when batchId changed in this request: a student whose
    // enrollment drifted (missing/withdrawn while batchId stayed set) is
    // repaired here, idempotently, and the repair is audit-logged.
    if (user.role === "student") {
      if (user.batchId) {
        await ensureStudentEnrollment(user, { mode: "hr_save", actor: s, ip });
      } else if (d.batchId !== undefined) {
        await Enrollment.updateMany(
          { studentId: user._id, status: "active" },
          { $set: { status: "withdrawn" }, $push: { history: { status: "withdrawn", at: new Date(), by: s.id, note: "Batch removed by HR" } } }
        );
      }
    }
    if (revokeSessions) await revokeUserSessions(id);

    await audit(
      s,
      "user.updated",
      "User",
      id,
      { before, after: { name: user.name, role: user.role, status: user.status, permissions: user.permissions, bootcampId: user.bootcampId?.toString(), batchId: user.batchId?.toString(), campusId: user.campusId?.toString() }, sessionsRevoked: revokeSessions },
      ip,
      { correlationId, sourceModule: "users" }
    );
    if (d.role && d.role !== before.role) {
      await SecurityEvent.create({ type: "role_changed", userId: user._id, email: user.email, ip, metadata: { from: before.role, to: d.role, by: s.id } });
    }
    if (d.status && d.status !== before.status) {
      await SecurityEvent.create({ type: `account_${d.status}`, userId: user._id, email: user.email, ip, metadata: { by: s.id } });
    }
    return ok({ updated: true, sessionsRevoked: revokeSessions });
  } catch (e) {
    return handleApiError(e);
  }
}

export async function DELETE(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const ip = clientIp(req);
  try {
    const s = await getSession();
    if (!s) return fail("Unauthenticated", 401);
    if (s.role !== "hr") return fail("Only HR can remove user accounts.", 403);
    if (!hasPermission(s, "users.delete")) return fail("You do not have permission to remove users.", 403);
    const { id } = await params;
    if (s.id === id) return fail("You cannot delete your own account.", 400);
    await connectDB();
    const user = await User.findById(id);
    if (!user) return fail("User not found", 404);
    if (user.role === "hr" && user.status === "active") {
      const count = await activeHrCount();
      if (count <= 1) return fail("You cannot delete the last active HR administrator.", 409);
    }
    // Soft delete: disable the account and keep academic, attendance and audit history.
    user.status = "deactivated";
    user.deactivatedAt = new Date();
    user.deletedAt = new Date();
    await user.save();
    await revokeUserSessions(id);
    await audit(s, "user.deleted", "User", id, { softDelete: true, role: user.role, email: user.email }, ip, { correlationId: newCorrelationId(), sourceModule: "users" });
    await SecurityEvent.create({ type: "account_deactivated", userId: user._id, email: user.email, ip, metadata: { by: s.id, softDelete: true } });
    return ok({ deleted: true, softDelete: true });
  } catch (e) {
    return handleApiError(e);
  }
}
