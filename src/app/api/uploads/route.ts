import { NextRequest } from "next/server";
import crypto from "crypto";
import { isValidObjectId } from "mongoose";
import { connectDB } from "@/lib/db";
import { Media } from "@/lib/models/CmsMedia";
import { User } from "@/lib/models/User";
import { getSession } from "@/lib/auth/session";
import { hasPermission } from "@/lib/auth/permissions";
import { fail, ok, handleApiError } from "@/lib/api";
import { consumeRateLimit } from "@/lib/rate-limit";
import {
  cloudinaryConfig,
  providerErrorInfo,
  validateUpload,
  STORAGE_NOT_CONFIGURED_MESSAGE,
} from "@/lib/uploads";

export async function POST(req: NextRequest) {
  try {
    const s = await getSession();
    if (!s) return fail("Please sign in again to upload.", 401);
    const rl = consumeRateLimit(`upload:${s.id}`, 30, 60_000);
    if (!rl.allowed) return fail("Too many uploads. Please wait and try again.", 429);

    const form = await req.formData();
    const file = form.get("file");
    if (!(file instanceof File)) return fail("No file received. Choose a file and try again.", 400);

    // Profile-photo mode: persist to a user profile server-side. The target
    // is the signed-in user unless HR (users.update) names someone else;
    // a client-supplied id is never trusted for non-HR callers.
    const purpose = String(form.get("purpose") || "");
    const isProfilePhoto = purpose === "profile";
    let targetUserId = s.id;
    const requestedTarget = String(form.get("targetUserId") || "");
    if (isProfilePhoto && requestedTarget && requestedTarget !== s.id) {
      if (s.role !== "hr" || !hasPermission(s, "users.update")) {
        return fail("You can only change your own profile photo.", 403);
      }
      if (!isValidObjectId(requestedTarget)) return fail("Selected user is not valid.", 400);
      targetUserId = requestedTarget;
    }
    if (isProfilePhoto && !file.type.startsWith("image/")) {
      return fail("Profile photo must be an image. Use PNG, JPG, WEBP or GIF.", 400);
    }

    const buffer = Buffer.from(await file.arrayBuffer());
    const validation = validateUpload(file.type, file.size, buffer);
    if (!validation.ok) return fail(validation.error, validation.status);

    const cfg = cloudinaryConfig();
    if (!cfg) {
      console.error(JSON.stringify({ event: "cloudinary_not_configured", missing: ["CLOUDINARY_CLOUD_NAME", "CLOUDINARY_API_KEY", "CLOUDINARY_API_SECRET"].filter((n) => !process.env[n]?.trim()) }));
      return fail(STORAGE_NOT_CONFIGURED_MESSAGE, 503);
    }

    const { v2: cloudinary } = await import("cloudinary");
    cloudinary.config({ ...cfg, secure: true });
    const publicId = isProfilePhoto
      ? `smit-bootcamp/avatars/${targetUserId}/${Date.now()}-${crypto.randomBytes(6).toString("hex")}`
      : `smit-bootcamp/${s.role}/${Date.now()}-${crypto.randomBytes(6).toString("hex")}`;
    let uploaded: { secure_url: string; public_id: string; bytes?: number };
    try {
      uploaded = await new Promise((resolve, reject) => {
        const stream = cloudinary.uploader.upload_stream(
          { folder: undefined, resource_type: "auto", public_id: publicId, overwrite: false, use_filename: false, unique_filename: false },
          (err, result) => { if (err || !result) reject(err || new Error("Upload failed")); else resolve(result as any); }
        );
        stream.end(buffer);
      });
    } catch (e) {
      const info = providerErrorInfo(e);
      // Structured log: provider code/message only, never credentials.
      console.error(JSON.stringify({ event: "cloudinary_upload_failed", code: info.code, message: info.message }));
      return fail(info.userMessage, 502);
    }

    await connectDB();

    // Persist profile photo (URL + publicId) and best-effort delete the old asset.
    if (isProfilePhoto) {
      const user = await User.findById(targetUserId);
      if (!user) return fail("User not found", 404);
      const oldPublicId = user.profile?.avatarPublicId;
      user.profile = { ...(user.profile || {}), avatarUrl: uploaded.secure_url, avatarPublicId: uploaded.public_id } as any;
      await user.save();
      if (oldPublicId && oldPublicId !== uploaded.public_id) {
        try {
          await cloudinary.uploader.destroy(oldPublicId);
        } catch (e) {
          const info = providerErrorInfo(e);
          console.error(JSON.stringify({ event: "cloudinary_destroy_old_avatar_failed", code: info.code, message: info.message }));
        }
      }
    }

    let mediaId: string | undefined;
    try {
      const media = await Media.create({
        name: String(file.name || "file").slice(0, 180),
        url: uploaded.secure_url,
        publicId: uploaded.public_id,
        type: file.type,
        size: buffer.length,
        uploadedBy: s.id,
      });
      mediaId = media._id.toString();
    } catch (e) {
      console.error(JSON.stringify({ event: "media_record_failed", message: e instanceof Error ? e.message.slice(0, 200) : "unknown" }));
    }

    return ok({ url: uploaded.secure_url, publicId: uploaded.public_id, mediaId, name: String(file.name || "file").slice(0, 180), size: buffer.length, type: file.type }, 201);
  } catch (e) {
    return handleApiError(e);
  }
}
