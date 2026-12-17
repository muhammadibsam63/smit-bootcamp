import { NextRequest } from "next/server";
import crypto from "crypto";
import { connectDB } from "@/lib/db";
import { Media } from "@/lib/models/CmsMedia";
import { getSession } from "@/lib/auth/session";
import { fail, ok, handleApiError } from "@/lib/api";
import { consumeRateLimit } from "@/lib/rate-limit";

/** Allowed uploads: type -> extension. Content is also checked by magic bytes. */
const ALLOWED: Record<string, string> = {
  "image/png": "png",
  "image/jpeg": "jpg",
  "image/webp": "webp",
  "image/gif": "gif",
  "application/pdf": "pdf",
  "application/zip": "zip",
  "text/plain": "txt",
  "text/markdown": "md",
};
const MAX_BYTES = 5 * 1024 * 1024;

function magicMatches(mime: string, buf: Buffer): boolean {
  const hex = buf.subarray(0, 12).toString("hex");
  if (mime === "image/png") return hex.startsWith("89504e47");
  if (mime === "image/jpeg") return hex.startsWith("ffd8ff");
  if (mime === "image/gif") return hex.startsWith("47494638");
  if (mime === "image/webp") return buf.subarray(0, 4).toString("ascii") === "RIFF" && buf.subarray(8, 12).toString("ascii") === "WEBP";
  if (mime === "application/pdf") return buf.subarray(0, 4).toString("ascii") === "%PDF";
  if (mime === "application/zip") return hex.startsWith("504b0304");
  if (mime === "text/plain" || mime === "text/markdown") return !buf.subarray(0, 1024).includes(0);
  return false;
}

/** Server-side Cloudinary configuration. Secrets never leave the server. */
function cloudinaryConfig() {
  const cloud_name = process.env.CLOUDINARY_CLOUD_NAME;
  const api_key = process.env.CLOUDINARY_API_KEY;
  const api_secret = process.env.CLOUDINARY_API_SECRET;
  if (!cloud_name || !api_key || !api_secret) return null;
  return { cloud_name, api_key, api_secret };
}

export async function POST(req: NextRequest) {
  try {
    const s = await getSession();
    if (!s) return fail("Unauthenticated", 401);
    const rl = consumeRateLimit(`upload:${s.id}`, 30, 60_000);
    if (!rl.allowed) return fail("Too many uploads. Please wait and try again.", 429);

    const form = await req.formData();
    const file = form.get("file");
    if (!(file instanceof File)) return fail("No file received", 400);
    if (file.size === 0) return fail("The file is empty", 400);
    if (file.size > MAX_BYTES) return fail("File is too large. Maximum size is 5 MB.", 400);
    const ext = ALLOWED[file.type];
    if (!ext) return fail("File type not allowed. Use PNG, JPG, WEBP, GIF, PDF, ZIP, TXT or MD.", 400);
    const buffer = Buffer.from(await file.arrayBuffer());
    if (!magicMatches(file.type, buffer)) return fail("File content does not match its type.", 400);

    const cfg = cloudinaryConfig();
    if (!cfg) {
      return fail("File storage is not configured. Set CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY and CLOUDINARY_API_SECRET on the server.", 503);
    }

    const { v2: cloudinary } = await import("cloudinary");
    cloudinary.config({ ...cfg, secure: true });
    const publicId = `smit-bootcamp/${s.role}/${Date.now()}-${crypto.randomBytes(6).toString("hex")}`;
    let uploaded: { secure_url: string; public_id: string; bytes?: number };
    try {
      uploaded = await new Promise((resolve, reject) => {
        const stream = cloudinary.uploader.upload_stream(
          { folder: undefined, resource_type: "auto", public_id: publicId, overwrite: false, use_filename: false, unique_filename: false },
          (err, result) => { if (err || !result) reject(err || new Error("Upload failed")); else resolve(result as any); }
        );
        stream.end(buffer);
      });
    } catch (e: any) {
      const providerMessage = e?.error?.message || e?.message || "Upload provider error";
      console.error("cloudinary upload failed:", providerMessage);
      return fail("Cloud storage rejected the upload. Try again later or contact HR.", 502);
    }

    await connectDB();
    const media = await Media.create({
      name: String(file.name || "file").slice(0, 180),
      url: uploaded.secure_url,
      publicId: uploaded.public_id,
      type: file.type,
      size: buffer.length,
      uploadedBy: s.id,
    });

    return ok({ url: uploaded.secure_url, publicId: uploaded.public_id, mediaId: media._id.toString(), name: media.name, size: buffer.length, type: file.type }, 201);
  } catch (e) {
    return handleApiError(e);
  }
}
