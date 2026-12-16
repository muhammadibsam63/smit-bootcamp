import { connectDB } from "@/lib/db";
import { User } from "@/lib/models/User";
import { Bootcamp, Batch, Enrollment } from "@/lib/models/Academic";
import { Project, Certificate } from "@/lib/models/ProjectsCertificates";
import { ok, handleApiError } from "@/lib/api";

/** Real database counts only. The public site never shows invented numbers. */
export async function GET() {
  try {
    await connectDB();
    const [bootcamps, mentors, students, batches, projects, certificates, enrollments] = await Promise.all([
      Bootcamp.countDocuments({ status: "published" }),
      User.countDocuments({ role: "mentor", status: "active" }),
      User.countDocuments({ role: "student", status: "active" }),
      Batch.countDocuments({ status: "active" }),
      Project.countDocuments({ status: "completed" }),
      Certificate.countDocuments({ revoked: false }),
      Enrollment.countDocuments({ status: "active" }),
    ]);
    return ok({ bootcamps, mentors, students, batches, projects, certificates, enrollments });
  } catch (e) { return handleApiError(e); }
}
