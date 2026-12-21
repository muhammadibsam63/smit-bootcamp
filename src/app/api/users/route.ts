import { NextRequest } from "next/server";
import { z } from "zod";
import { connectDB } from "@/lib/db";
import { User } from "@/lib/models/User";
import { EmailVerification } from "@/lib/models/Identity";
import { getSession } from "@/lib/auth/session";
import { hasPermission, ALL_PERMISSIONS } from "@/lib/auth/permissions";
import { resolvePermissionsForCreate } from "@/lib/role-permissions";
import { fail, ok, handleApiError } from "@/lib/api";
import { audit, newCorrelationId } from "@/lib/audit";
import { SecurityEvent } from "@/lib/models/AuditLog";
import { Batch, Enrollment } from "@/lib/models/Academic";
import { isValidObjectId } from "mongoose";
import { generateOtp, hashOtp } from "@/lib/auth/tokens";
import { sendEmail, otpEmail, appBaseUrl } from "@/lib/email";
import { clientIp, consumeRateLimit } from "@/lib/rate-limit";
import { ensureStudentEnrollment } from "@/lib/enrollment-repair";

function escapeRegex(s: string) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

export async function GET(req: NextRequest) {
  try {
    const s = await getSession();
    if (!s) return fail("Unauthenticated", 401);
    if (!hasPermission(s, "users.read")) return fail("Forbidden", 403);
    await connectDB();
    const { searchParams } = new URL(req.url);
    const role = searchParams.get("role");
    const status = searchParams.get("status");
    const q = (searchParams.get("q") || "").trim();
    const sort = searchParams.get("sort") || "createdAt";
    const order = searchParams.get("order") === "asc" ? 1 : -1;
    const page = Math.max(1, parseInt(searchParams.get("page") || "1", 10) || 1);
    const limit = Math.min(100, Math.max(1, parseInt(searchParams.get("limit") || "10", 10) || 10));

    const filter: Record<string, unknown> = {};
    if (role && ["hr", "staff", "mentor", "student"].includes(role)) filter.role = role;
    if (status === "deactivated") {
      // Removed accounts live only here, so HR can restore or permanently delete them.
      filter.$or = [{ status: "deactivated" }, { deletedAt: { $exists: true, $ne: null } }];
    } else {
      // Default / active views never show removed (deactivated / soft-deleted) accounts:
      // deleting a user must make them disappear from the list, search and counts at once.
      filter.status = { $ne: "deactivated" };
      filter.deletedAt = { $eq: null }; // matches missing or null (restored)
      if (status === "pending") filter.status = { $in: ["pending_verification", "verified", "invited"] };
      else if (status === "active" || status === "suspended") filter.status = status;
    }
    if (q) {
      const rx = new RegExp(escapeRegex(q), "i");
      const searchOr = [{ name: rx }, { email: rx }, { "profile.phone": rx }];
      if (filter.$or) {
        filter.$and = [{ $or: filter.$or }, { $or: searchOr }];
        delete filter.$or;
      } else {
        filter.$or = searchOr;
      }
    }
    const allowedSort: Record<string, number> = { createdAt: 1, name: 1, role: 1, status: 1, lastLoginAt: 1, email: 1 };
    const sortField = allowedSort[sort] ? sort : "createdAt";

    const [items, total, roleCounts, statusCounts] = await Promise.all([
      User.find(filter)
        .select("-passwordHash -mfaSecret")
        .populate("bootcampId", "name")
        .populate("batchId", "name code")
        .populate("campusId", "name city")
        .skip((page - 1) * limit)
        .limit(limit)
        .sort({ [sortField]: order }),
      User.countDocuments(filter),
      // Role / All counts exclude removed accounts, matching the default list.
      User.aggregate([
        { $match: { status: { $ne: "deactivated" }, deletedAt: { $eq: null } } },
        { $group: { _id: "$role", count: { $sum: 1 } } },
      ]),
      User.aggregate([{ $group: { _id: "$status", count: { $sum: 1 } } }]),
    ]);

    return ok({
      items,
      total,
      page,
      limit,
      pages: Math.max(1, Math.ceil(total / limit)),
      counts: {
        roles: Object.fromEntries(roleCounts.map((r: any) => [r._id, r.count])),
        statuses: Object.fromEntries(statusCounts.map((r: any) => [r._id, r.count])),
        all: roleCounts.reduce((a: number, r: any) => a + r.count, 0),
      },
      permissions: ALL_PERMISSIONS,
    });
  } catch (e) {
    return handleApiError(e);
  }
}

const createSchema = z.object({
  name: z.string().trim().min(2, "Full name is required").max(120),
  email: z.string().trim().email("Enter a valid email address"),
  phone: z.string().trim().max(30).optional().or(z.literal("")),
  role: z.enum(["hr", "staff", "mentor", "student"]),
  bootcampId: z.string().optional().or(z.literal("")),
  batchId: z.string().optional().or(z.literal("")),
  campusId: z.string().optional().or(z.literal("")),
  permissions: z.array(z.string()).default([]),
});

export async function POST(req: NextRequest) {
  const ip = clientIp(req);
  const correlationId = newCorrelationId();
  try {
    const s = await getSession();
    if (!s) return fail("Unauthenticated", 401);
    // Only HR can create accounts.
    if (s.role !== "hr") return fail("Only HR can create user accounts.", 403);
    if (!hasPermission(s, "users.create")) return fail("You do not have permission to create users.", 403);
    const rl = consumeRateLimit(`users:create:${ip}`, 20, 10 * 60_000);
    if (!rl.allowed) return fail(`Too many account requests. Try again in ${rl.retryAfterSeconds} seconds.`, 429);

    const parsed = createSchema.safeParse(await req.json());
    if (!parsed.success) return fail(parsed.error.issues[0]?.message || "Invalid input", 400);
    const d = parsed.data;
    const email = d.email.toLowerCase().trim();

    await connectDB();
    const exists = await User.findOne({ email, role: d.role });
    if (exists) {
      const removed = exists.status === "deactivated" || !!exists.deletedAt;
      return fail(
        removed
          ? `A removed ${d.role} account with this email exists in the Deactivated tab. Restore it, or permanently delete it there before creating a new one.`
          : `A ${d.role} account with this email already exists.`,
        409
      );
    }

    // Validate bootcamp/campus/batch. A chosen batch must belong to the
    // selected bootcamp and campus (the New User form only offers matching
    // batches; enforce the same rule server-side), then sync from the batch.
    let bootcampId = d.bootcampId || undefined;
    let campusId = d.campusId || undefined;
    if (bootcampId && !isValidObjectId(bootcampId)) return fail("Selected bootcamp is not valid.", 400);
    if (campusId && !isValidObjectId(campusId)) return fail("Selected campus is not valid.", 400);
    if (d.batchId) {
      if (!isValidObjectId(d.batchId)) return fail("Selected batch is not valid.", 400);
      const batch = await Batch.findById(d.batchId).select("bootcampId campusId status").lean();
      if (!batch) return fail("Selected batch does not exist. Create a batch first, then assign it.", 400);
      if (["archived", "cancelled", "completed"].includes(batch.status)) return fail("This batch is not active. Choose a planned or active batch.", 400);
      if (bootcampId && String(batch.bootcampId) !== bootcampId) return fail("This batch does not belong to the selected bootcamp. Choose a matching batch.", 400);
      if (campusId && batch.campusId && String(batch.campusId) !== campusId) return fail("This batch is not at the selected campus. Choose a matching batch.", 400);
      bootcampId = String(batch.bootcampId);
      if (batch.campusId) campusId = String(batch.campusId);
    }
    // Role profile is always applied server-side. Any frontend-supplied keys
    // are only custom extras, filtered by policy (never qr.scan / users.*).
    const permissions = resolvePermissionsForCreate(d.role, d.permissions);
    let user;
    try {
      user = await User.create({
        name: d.name,
        email,
        role: d.role,
        permissions,
        permissionsCustomized: d.role !== "hr",
        passwordHash: "",
        status: "pending_verification",
        emailVerified: false,
        profile: { phone: d.phone || undefined },
        bootcampId,
        batchId: d.batchId || undefined,
        campusId,
        createdBy: s.id,
      });
    } catch (err: any) {
      if (err?.code === 11000) return fail(`A ${d.role} account with this email already exists.`, 409);
      throw err;
    }

    // Student created with a batch: create the enrollment now (idempotent),
    // instead of waiting for activation, so HR lists and QR agree from day one.
    if (user.role === "student" && user.batchId) {
      await ensureStudentEnrollment(user, { mode: "hr_save", actor: s, ip });
    }

    const otp = generateOtp();
    const verification = await EmailVerification.create({
      userId: user._id,
      email,
      role: d.role,
      otpHash: hashOtp(otp),
      expiresAt: new Date(Date.now() + 10 * 60_000),
      lastSentAt: new Date(),
      deliveryStatus: "pending",
      createdBy: s.id,
      ip,
    });

    const link = `${appBaseUrl()}/activate?vid=${verification._id.toString()}`;
    const tpl = otpEmail(d.name, otp, d.role, link);
    const sent = await sendEmail({ to: email, subject: tpl.subject, html: tpl.html, text: tpl.text, kind: "email_verification" });
    verification.deliveryStatus = sent.ok ? "sent" : "failed";
    verification.deliveryId = sent.id;
    verification.deliveryError = sent.error;
    await verification.save();

    await audit(
      s,
      "user.created",
      "User",
      user._id.toString(),
      { role: d.role, email, verificationId: verification._id.toString(), emailDelivered: sent.ok },
      ip,
      { correlationId, sourceModule: "users" }
    );
    await SecurityEvent.create({ type: "account_created", userId: user._id, email, ip, metadata: { role: d.role, by: s.id } });

    return ok(
      {
        id: user._id.toString(),
        verificationId: verification._id.toString(),
        email,
        role: d.role,
        status: user.status,
        permissions,
        emailSent: sent.ok,
        emailError: sent.ok ? undefined : sent.error || "The email provider could not deliver the verification code.",
      },
      201
    );
  } catch (e) {
    return handleApiError(e);
  }
}
