import { NextRequest } from "next/server";
import { connectDB } from "@/lib/db";
import { Certificate } from "@/lib/models/ProjectsCertificates";
import { User } from "@/lib/models/User";
import { Batch, Bootcamp } from "@/lib/models/Academic";
import { fail, ok, handleApiError } from "@/lib/api";
import { BOOTCAMP_SLUG } from "@/lib/bootcamp";

/** Public certificate verification. Only approved, non-sensitive fields are returned. */
export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    if (!/^SMIT-[A-Z0-9-]{4,40}$/i.test(id)) return fail("Invalid certificate ID format", 400);
    await connectDB();
    const cert = await Certificate.findOne({ certificateId: id.toUpperCase() });
    if (!cert) return fail("Certificate not found", 404);
    const [student, batch, program] = await Promise.all([
      User.findById(cert.studentId).select("name").lean(),
      Batch.findById(cert.batchId).select("name code").lean(),
      Bootcamp.findOne({ slug: BOOTCAMP_SLUG }).select("name").lean(),
    ]);
    return ok({
      certificateId: cert.certificateId,
      title: cert.title,
      issuedAt: cert.issuedAt,
      status: cert.revoked ? "revoked" : "valid",
      valid: !cert.revoked,
      studentName: student?.name || null,
      batch: batch ? { name: batch.name, code: batch.code } : null,
      program: program?.name || "Blockchain 8.0",
      verifyUrl: `${process.env.NEXT_PUBLIC_APP_URL || ""}/verify/${cert.certificateId}`.replace(/([^:]\/)\/+/g, "$1"),
    });
  } catch (e) {
    return handleApiError(e);
  }
}
