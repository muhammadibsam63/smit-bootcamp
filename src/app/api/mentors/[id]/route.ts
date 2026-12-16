import { NextRequest } from "next/server";
import mongoose from "mongoose";
import { connectDB } from "@/lib/db";
import { User } from "@/lib/models/User";
import { Batch } from "@/lib/models/Academic";
import { fail, ok, handleApiError } from "@/lib/api";

export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    if (!mongoose.isValidObjectId(id)) return fail("Mentor not found", 404);
    await connectDB();
    const mentor = await User.findOne({ _id: id, role: "mentor", status: "active" }).select("name profile").lean();
    if (!mentor) return fail("Mentor not found", 404);
    const batches = await Batch.find({ mentorIds: (mentor as any)._id })
      .populate("bootcampId", "name description durationWeeks")
      .select("name code status bootcampId startDate endDate")
      .lean();
    return ok({ mentor, batches });
  } catch (e) { return handleApiError(e); }
}
