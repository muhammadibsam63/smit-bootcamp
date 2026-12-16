import { connectDB } from "@/lib/db";
import { User } from "@/lib/models/User";
import { Batch } from "@/lib/models/Academic";
import { ok, handleApiError } from "@/lib/api";

export async function GET() {
  try {
    await connectDB();
    const items = await User.find({ role: "mentor", status: "active" }).select("name profile").sort({ name: 1 }).limit(100).lean();
    const batches = await Batch.find({ mentorIds: { $in: items.map((m: any) => m._id) } })
      .populate("bootcampId", "name")
      .select("name code mentorIds bootcampId status")
      .lean();
    const withTags = items.map((m: any) => {
      const own = batches.filter((b: any) => (b.mentorIds || []).map(String).includes(String(m._id)));
      const bootcamps: string[] = Array.from(new Set(own.map((b: any) => b.bootcampId?.name).filter(Boolean))) as string[];
      return { ...m, batches: own.map((b: any) => ({ name: b.name, code: b.code, bootcamp: b.bootcampId?.name || "" })), bootcamps };
    });
    return ok({ items: withTags });
  } catch (e) { return handleApiError(e); }
}
