import { NextRequest } from "next/server";
import { connectDB } from "@/lib/db";
import { Certificate } from "@/lib/models/ProjectsCertificates";
import { getSession } from "@/lib/auth/session";
import { hasPermission } from "@/lib/auth/permissions";
import { fail, ok, handleApiError } from "@/lib/api";
import { audit } from "@/lib/audit";
import crypto from "crypto";
export async function GET(req: NextRequest) { try { const s = await getSession(); if (!s) return fail("Unauthenticated", 401); await connectDB(); const { searchParams } = new URL(req.url); const studentId = searchParams.get("studentId"); const filter: any = {}; if (studentId) filter.studentId = studentId; if (s.role === "student") filter.studentId = s.id; const items = await Certificate.find(filter).sort({ createdAt: -1 }); return ok({ items }); } catch (e) { return handleApiError(e); } }
export async function POST(req: NextRequest) { try { const s = await getSession(); if (!s) return fail("Unauthenticated", 401); if (s.role !== "hr" && !hasPermission(s, "certificates.manage")) return fail("Forbidden", 403); await connectDB(); const body = await req.json(); const certId = "SMIT-" + crypto.randomBytes(6).toString("hex").toUpperCase(); const item = await Certificate.create({ studentId: body.studentId, batchId: body.batchId, certificateId: certId, title: body.title || "Certificate of Completion", issuedBy: s.id, qrCode: certId }); await audit(s, "certificate.issued", "Certificate", item._id.toString(), { certificateId: certId }); return ok(item, 201); } catch (e) { return handleApiError(e); } }