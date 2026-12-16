import { NextRequest } from "next/server";
import { mkdir, writeFile } from "fs/promises";
import path from "path";
import crypto from "crypto";
import { getSession } from "@/lib/auth/session";
import { fail, ok, handleApiError } from "@/lib/api";

const ALLOWED: Record<string, string> = {
  "image/png": "png", "image/jpeg": "jpg", "image/webp": "webp", "image/gif": "gif",
  "application/pdf": "pdf", "application/zip": "zip", "text/plain": "txt", "text/markdown": "md",
};
const MAX_BYTES = 5 * 1024 * 1024;

export async function POST(req: NextRequest) {
  try {
    const s = await getSession();
    if (!s) return fail("Unauthenticated", 401);
    const form = await req.formData();
    const file = form.get("file");
    if (!(file instanceof File)) return fail("No file received", 400);
    if (file.size === 0) return fail("The file is empty", 400);
    if (file.size > MAX_BYTES) return fail("File is too large. Maximum size is 5 MB.", 400);
    const ext = ALLOWED[file.type];
    if (!ext) return fail("File type not allowed. Use PNG, JPG, WEBP, GIF, PDF, ZIP, TXT or MD.", 400);
    const buffer = Buffer.from(await file.arrayBuffer());
    const name = `${Date.now()}-${crypto.randomBytes(6).toString("hex")}.${ext}`;

    if (process.env.CLOUDINARY_URL) {
      const { v2: cloudinary } = await import("cloudinary");
      const url = await new Promise<string>((resolve, reject) => {
        const stream = cloudinary.uploader.upload_stream({ folder: "smit-bootcamp", resource_type: "auto", public_id: `uploads/${name.replace(/\.[^.]+$/, "")}` }, (err, result) => {
          if (err || !result) reject(err || new Error("Upload failed")); else resolve(result.secure_url);
        });
        stream.end(buffer);
      });
      return ok({ url, name: file.name, size: file.size }, 201);
    }

    const dir = path.join(process.cwd(), "public", "uploads");
    await mkdir(dir, { recursive: true });
    await writeFile(path.join(dir, name), buffer);
    return ok({ url: `/uploads/${name}`, name: file.name, size: file.size }, 201);
  } catch (e) { return handleApiError(e); }
}
