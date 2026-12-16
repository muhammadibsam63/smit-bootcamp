import { NextRequest } from "next/server";
import { connectDB } from "@/lib/db";
import { Certificate } from "@/lib/models/ProjectsCertificates";
import { User } from "@/lib/models/User";
import { Batch } from "@/lib/models/Academic";
import { fail, ok, handleApiError } from "@/lib/api";
export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    await connectDB();
    const cert = await Certificate.findOne({ certificateId: id });
    if (!cert) return fail("Certificate not found", 404);
    const student = await User.findById(cert.studentId).select("name");
    const batch = await Batch.findById(cert.batchId).select("name code");
    return ok({ certificateId: cert.certificateId, title: cert.title, issuedAt: cert.issuedAt, revoked: cert.revoked, revokedReason: cert.revokedReason, studentName: student?.name, batch: batch?.name });
  } catch (e) { return handleApiError(e); }
}