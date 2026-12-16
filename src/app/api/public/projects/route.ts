import { connectDB } from "@/lib/db";
import { Project } from "@/lib/models/ProjectsCertificates";
import { ok, handleApiError } from "@/lib/api";

export async function GET() {
  try {
    await connectDB();
    const items = await Project.find({ status: "completed" }).populate("studentId", "name").sort({ createdAt: -1 }).limit(60);
    return ok({ items });
  } catch (e) { return handleApiError(e); }
}
