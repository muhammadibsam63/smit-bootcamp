import { NextRequest } from "next/server";
import { z } from "zod";
import { connectDB } from "@/lib/db";
import { Batch, Bootcamp, Campus, Enrollment } from "@/lib/models/Academic";
import { User } from "@/lib/models/User";
import { getSession } from "@/lib/auth/session";
import { hasPermission } from "@/lib/auth/permissions";
import { fail, ok, handleApiError } from "@/lib/api";
import { audit } from "@/lib/audit";
import { isValidObjectId } from "mongoose";

const updateSchema = z.object({
  name: z.string().trim().min(2).max(120).optional(),
  code: z.string().trim().min(2).max(40).regex(/^[A-Za-z0-9._-]+$/).optional(),
  description: z.string().max(1000).optional(),
  schedule: z.string().max(160).optional(),
  shift: z.string().max(160).optional(),
  startDate: z.string().nullable().optional(),
  endDate: z.string().nullable().optional(),
  mentorIds: z.array(z.string()).max(20).optional(),
  capacity: z.number().int().min(1).max(1000).optional(),
  status: z.enum(["planned", "active", "completed", "archived"]).optional(),
  archive: z.boolean().optional(),
  bootcampId: z.string().optional().or(z.literal("")),
  campusId: z.string().nullable().optional().or(z.literal("")),
});

export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const s = await getSession();
    if (!s) return fail("Unauthenticated", 401);
    const { id } = await params;
    if (!isValidObjectId(id)) return fail("Not found", 404);
    await connectDB();
    const item = await Batch.findById(id).populate("mentorIds", "name email profile").populate("bootcampId", "name").populate("campusId", "name").lean();
    if (!item) return fail("Not found", 404);
    if (s.role === "mentor" && !(item.mentorIds as any[]).some((m: any) => String(m._id || m) === s.id)) return fail("Forbidden", 403);
    if (s.role === "student") {
      const enr = await Enrollment.findOne({ studentId: s.id, batchId: id, status: "active" }).lean();
      if (!enr) return fail("Forbidden", 403);
    }
    return ok({ item });
  } catch (e) {
    return handleApiError(e);
  }
}

export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const s = await getSession();
    if (!s) return fail("Unauthenticated", 401);
    if (s.role !== "hr" && !hasPermission(s, "academic.manage")) return fail("Forbidden", 403);
    const { id } = await params;
    if (!isValidObjectId(id)) return fail("Not found", 404);
    const parsed = updateSchema.safeParse(await req.json());
    if (!parsed.success) return fail(parsed.error.issues[0]?.message || "Invalid input", 400);
    await connectDB();
    const item = await Batch.findById(id);
    if (!item) return fail("Batch not found.", 404);
    const data = parsed.data;

    const set: Record<string, unknown> = {};
    if (data.name !== undefined) set.name = data.name;
    if (data.code !== undefined) {
      const code = data.code.toUpperCase();
      if (code !== item.code) {
        const dupe = await Batch.findOne({ code, _id: { $ne: item._id } }).lean();
        if (dupe) return fail("A batch with this code already exists.", 409);
      }
      set.code = code;
    }
    if (data.description !== undefined) set.description = data.description;
    if (data.schedule !== undefined) set.schedule = data.schedule;
    if (data.shift !== undefined) set.shift = data.shift;
    if (data.startDate !== undefined) set.startDate = data.startDate ? new Date(data.startDate) : undefined;
    if (data.endDate !== undefined) set.endDate = data.endDate ? new Date(data.endDate) : undefined;
    const start = (set.startDate as Date | undefined) ?? item.startDate;
    const end = (set.endDate as Date | undefined) ?? item.endDate;
    if (start && end && end < start) return fail("End date must be on or after the start date.", 400);
    if (data.mentorIds !== undefined) {
      const unique = Array.from(new Set(data.mentorIds)).filter((mid) => isValidObjectId(mid));
      const mentors = await User.find({ _id: { $in: unique }, role: "mentor", status: "active", deletedAt: { $exists: false } }).select("_id").lean();
      if (mentors.length !== unique.length) return fail("One or more selected mentors are not active mentor accounts.", 400);
      set.mentorIds = unique;
    }
    if (data.capacity !== undefined) {
      const enrolled = await Enrollment.countDocuments({ batchId: item._id, status: "active" });
      if (data.capacity < enrolled) return fail(`Capacity cannot be lower than the ${enrolled} enrolled students.`, 400);
      set.capacity = data.capacity;
    }
    if (data.bootcampId !== undefined) {
      if (!data.bootcampId) return fail("Select a bootcamp for this batch.", 400);
      if (!isValidObjectId(data.bootcampId)) return fail("Selected bootcamp is not valid.", 400);
      const bc = await Bootcamp.findById(data.bootcampId).select("_id status").lean();
      if (!bc) return fail("Selected bootcamp does not exist.", 400);
      if ((bc as any).status === "archived") return fail("This bootcamp is archived. Choose an active bootcamp.", 400);
      set.bootcampId = bc._id;
    }
    if (data.campusId !== undefined) {
      if (!data.campusId) return fail("Select a campus for this batch.", 400);
      if (!isValidObjectId(data.campusId)) return fail("Selected campus is not valid.", 400);
      const cp = await Campus.findById(data.campusId).select("_id").lean();
      if (!cp) return fail("Selected campus does not exist.", 400);
      set.campusId = cp._id;
    }
    // Final linkage must be complete (archive-only requests are exempt so a
    // legacy unlinked batch can still be archived). This forces HR to fix
    // the bootcamp/campus link the next time a legacy batch is edited.
    if (!data.archive) {
      const finalBootcampId = (set.bootcampId as any) ?? item.bootcampId;
      const finalCampusId = (set.campusId as any) ?? item.campusId;
      if (!finalBootcampId) return fail("Select a bootcamp for this batch.", 400);
      if (!finalCampusId) return fail("Select a campus for this batch.", 400);
    }
    if (data.archive) set.status = "archived";
    else if (data.status !== undefined) set.status = data.status;

    const updated = await Batch.findByIdAndUpdate(item._id, { $set: set }, { returnDocument: "after" }).populate("mentorIds", "name email profile").populate("bootcampId", "name").populate("campusId", "name");
    await audit(s, data.archive ? "batch.archived" : "batch.updated", "Batch", item._id.toString(), { fields: Object.keys(set) });
    return ok({ item: updated });
  } catch (e) {
    return handleApiError(e);
  }
}

/** Batches are never hard-deleted because attendance and academic history reference them. */
export async function DELETE(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const s = await getSession();
    if (!s) return fail("Unauthenticated", 401);
    if (s.role !== "hr" && !hasPermission(s, "academic.manage")) return fail("Forbidden", 403);
    const { id } = await params;
    if (!isValidObjectId(id)) return fail("Not found", 404);
    await connectDB();
    const item = await Batch.findByIdAndUpdate(id, { $set: { status: "archived" } }, { returnDocument: "after" });
    if (!item) return fail("Not found", 404);
    await audit(s, "batch.archived", "Batch", id, { reason: "Archive requested from list" });
    return ok({ archived: true, item });
  } catch (e) {
    return handleApiError(e);
  }
}
