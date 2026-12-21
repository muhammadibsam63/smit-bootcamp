import { NextRequest } from "next/server";
import { z } from "zod";
import { connectDB } from "@/lib/db";
import { Batch, Bootcamp, Campus, Enrollment } from "@/lib/models/Academic";
import { User } from "@/lib/models/User";
import { getSession } from "@/lib/auth/session";
import { hasPermission } from "@/lib/auth/permissions";
import { fail, ok, handleApiError } from "@/lib/api";
import { audit } from "@/lib/audit";
import { ensureCanonicalBootcamp } from "@/lib/bootcamp";
import { isValidObjectId } from "mongoose";

const createSchema = z.object({
  name: z.string().trim().min(2).max(120),
  code: z.string().trim().min(2).max(40).regex(/^[A-Za-z0-9._-]+$/, "Code may use letters, numbers, dot, dash and underscore"),
  description: z.string().max(1000).optional(),
  schedule: z.string().max(160).optional(),
  shift: z.string().max(160).optional(),
  startDate: z.string().optional(),
  endDate: z.string().optional(),
  mentorIds: z.array(z.string()).max(20).optional(),
  capacity: z.number().int().min(1).max(1000).optional(),
  status: z.enum(["planned", "active", "completed", "archived"]).optional(),
  // A batch must be linked to a bootcamp AND a campus. No silent default:
  // an unlinked batch is what left students with "Batch None" / no QR.
  bootcampId: z.string().trim().min(1, "Select a bootcamp for this batch."),
  campusId: z.string().trim().min(1, "Select a campus for this batch."),
});

export async function GET(req: NextRequest) {
  try {
    const s = await getSession();
    if (!s) return fail("Unauthenticated", 401);
    await connectDB();
    const bootcamp = await ensureCanonicalBootcamp();
    const { searchParams } = new URL(req.url);
    const status = searchParams.get("status");
    const privileged = s.role === "hr" || hasPermission(s, "academic.manage");
    const filter: Record<string, unknown> = privileged ? {} : { bootcampId: bootcamp._id };
    if (status) filter.status = status;
    if (s.role === "mentor") filter.mentorIds = s.id;
    if (s.role === "student") {
      const enrollments = await Enrollment.find({ studentId: s.id, status: "active" }).select("batchId").lean();
      filter._id = { $in: enrollments.map((e) => e.batchId) };
    }
    if (s.role === "staff" && !hasPermission(s, "academic.manage") && !hasPermission(s, "attendance.read")) {
      const enrollments = await Enrollment.find({ studentId: s.id, status: "active" }).select("batchId").lean();
      filter._id = { $in: enrollments.map((e) => e.batchId) };
    }
    const [items, counts] = await Promise.all([
      Batch.find(filter).sort({ status: 1, startDate: -1, createdAt: -1 }).limit(200).populate("mentorIds", "name email profile").populate("bootcampId", "name").populate("campusId", "name").lean(),
      Enrollment.aggregate([
        { $match: { status: "active" } },
        { $group: { _id: "$batchId", count: { $sum: 1 } } },
      ]),
    ]);
    const countMap = new Map(counts.map((c: any) => [String(c._id), c.count as number]));
    const enriched = items.map((b: any) => ({ ...b, enrolledCount: countMap.get(String(b._id)) || 0 }));
    return ok({ items: enriched, bootcamp: { _id: bootcamp._id, name: bootcamp.name, slug: bootcamp.slug } });
  } catch (e) {
    return handleApiError(e);
  }
}

export async function POST(req: NextRequest) {
  try {
    const s = await getSession();
    if (!s) return fail("Unauthenticated", 401);
    if (s.role !== "hr" && !hasPermission(s, "academic.manage")) return fail("Forbidden", 403);
    const parsed = createSchema.safeParse(await req.json());
    if (!parsed.success) return fail(parsed.error.issues[0]?.message || "Invalid input", 400);
    const data = parsed.data;

    await connectDB();
    const startDate = data.startDate ? new Date(data.startDate) : undefined;
    const endDate = data.endDate ? new Date(data.endDate) : undefined;
    if (startDate && endDate && endDate < startDate) return fail("End date must be on or after the start date.", 400);

    let mentorIds: string[] = [];
    if (data.mentorIds?.length) {
      const unique = Array.from(new Set(data.mentorIds)).filter((id) => isValidObjectId(id));
      const mentors = await User.find({ _id: { $in: unique }, role: "mentor", status: "active", deletedAt: { $exists: false } }).select("_id").lean();
      if (mentors.length !== unique.length) return fail("One or more selected mentors are not active mentor accounts.", 400);
      mentorIds = mentors.map((m) => String(m._id));
    }

    const exists = await Batch.findOne({ code: { $regex: `^${data.code.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`, $options: "i" } }).lean();
    if (exists) return fail("A batch with this code already exists.", 409);

    if (!isValidObjectId(data.bootcampId)) return fail("Selected bootcamp is not valid.", 400);
    const bc = await Bootcamp.findById(data.bootcampId).select("_id status").lean();
    if (!bc) return fail("Selected bootcamp does not exist.", 400);
    if ((bc as any).status === "archived") return fail("This bootcamp is archived. Choose an active bootcamp.", 400);
    const bootcampId = bc._id as any;
    if (!isValidObjectId(data.campusId)) return fail("Selected campus is not valid.", 400);
    const cp = await Campus.findById(data.campusId).select("_id").lean();
    if (!cp) return fail("Selected campus does not exist.", 400);
    const campusId = String(cp._id);
    const item = await Batch.create({
      bootcampId,
      campusId,
      name: data.name,
      code: data.code.toUpperCase(),
      description: data.description,
      schedule: data.schedule,
      shift: data.shift,
      startDate,
      endDate,
      mentorIds,
      capacity: data.capacity,
      status: data.status || "planned",
    });
    await audit(s, "batch.created", "Batch", item._id.toString(), { code: item.code, name: item.name, bootcampId: String(bootcampId), campusId });
    const populated = await Batch.findById(item._id).populate("mentorIds", "name email profile").populate("bootcampId", "name").populate("campusId", "name").lean();
    return ok({ item: populated, items: [populated] }, 201);
  } catch (e) {
    return handleApiError(e);
  }
}
