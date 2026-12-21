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
  blobToken,
  buildBlobPathname,
  buildCloudinaryPublicId,
  cloudinaryConfig,
  detectAssetProvider,
  isProfileImageType,
  providerErrorInfo,
  uploadMaxBytes,
  uploadProviders,
  validateUpload,
  STORAGE_NOT_CONFIGURED_MESSAGE,
  type UploadProvider,
} from "@/lib/uploads";

interface UploadedAsset {
  url: string;
  /** Blob pathname or Cloudinary public_id; stored as avatarPublicId/Media.publicId. */
  publicId: string;
  provider: UploadProvider;
}

async function uploadToBlob(pathname: string, buffer: Buffer, contentType: string): Promise<UploadedAsset> {
  const { put } = await import("@vercel/blob");
  const token = blobToken();
  const result = await put(pathname, buffer, {
    access: "public",
    addRandomSuffix: false, // pathname already carries timestamp + crypto random
    contentType,
    ...(token ? { token } : {}),
  });
  return { url: result.url, publicId: result.pathname, provider: "vercel-blob" };
}

async function uploadToCloudinary(publicId: string, buffer: Buffer): Promise<UploadedAsset> {
  const cfg = cloudinaryConfig();
  if (!cfg) throw new Error("Cloudinary is not configured");
  const { v2: cloudinary } = await import("cloudinary");
  cloudinary.config({ ...cfg, secure: true });
  const uploaded = await new Promise<{ secure_url: string; public_id: string }>((resolve, reject) => {
    const stream = cloudinary.uploader.upload_stream(
      { folder: undefined, resource_type: "auto", public_id: publicId, overwrite: false, use_filename: false, unique_filename: false },
      (err, result) => { if (err || !result) reject(err || new Error("Upload failed")); else resolve(result as any); }
    );
    stream.end(buffer);
  });
  return { url: uploaded.secure_url, publicId: uploaded.public_id, provider: "cloudinary" };
}

/** Best-effort delete of a stored asset on whichever provider owns it. Never throws. */
async function deleteStoredAsset(identifier: string, url?: string | null): Promise<void> {
  const provider = detectAssetProvider(identifier, url);
  if (!provider || !identifier) return;
  try {
    if (provider === "vercel-blob") {
      const { del } = await import("@vercel/blob");
      const token = blobToken();
      await del(identifier, token ? { token } : undefined);
    } else {
      const cfg = cloudinaryConfig();
      if (!cfg) {
        console.error(JSON.stringify({ event: "old_asset_delete_skipped", provider, reason: "cloudinary_not_configured" }));
        return;
      }
      const { v2: cloudinary } = await import("cloudinary");
      cloudinary.config({ ...cfg, secure: true });
      await cloudinary.uploader.destroy(identifier);
    }
  } catch (e) {
    const info = providerErrorInfo(e);
    console.error(JSON.stringify({ event: "old_asset_delete_failed", provider, code: info.code, message: info.message }));
  }
}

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
    if (isProfilePhoto && !isProfileImageType(file.type)) {
      return fail("Profile photo must be a JPEG, PNG or WebP image.", 400);
    }

    const buffer = Buffer.from(await file.arrayBuffer());
    const validation = validateUpload(file.type, file.size, buffer, {
      purpose,
      maxBytes: uploadMaxBytes(),
    });
    if (!validation.ok) return fail(validation.error, validation.status);

    // Vercel Blob primary when BLOB_READ_WRITE_TOKEN is present, Cloudinary
    // fallback. Storage-not-configured only when neither provider is set up.
    const providers = uploadProviders();
    if (providers.length === 0) {
      console.error(JSON.stringify({ event: "upload_storage_not_configured", missing: ["BLOB_READ_WRITE_TOKEN", "CLOUDINARY_CLOUD_NAME", "CLOUDINARY_API_KEY", "CLOUDINARY_API_SECRET"].filter((n) => !process.env[n]?.trim()) }));
      return fail(STORAGE_NOT_CONFIGURED_MESSAGE, 503);
    }

    // Resolve the profile target before uploading so a missing user never
    // orphans an asset, and the previous photo stays untouched on failure.
    let profileUser: any = null;
    if (isProfilePhoto) {
      await connectDB();
      profileUser = await User.findById(targetUserId);
      if (!profileUser) return fail("User not found", 404);
    }

    const pathOpts = {
      isProfilePhoto,
      targetUserId,
      role: s.role,
      ext: validation.ext,
      timestamp: Date.now(),
      random: crypto.randomBytes(8).toString("hex"),
    };

    let uploaded: UploadedAsset | null = null;
    let lastError: ReturnType<typeof providerErrorInfo> | null = null;
    for (const [index, provider] of providers.entries()) {
      try {
        uploaded =
          provider === "vercel-blob"
            ? await uploadToBlob(buildBlobPathname(pathOpts), buffer, file.type)
            : await uploadToCloudinary(buildCloudinaryPublicId(pathOpts), buffer);
        break;
      } catch (e) {
        lastError = providerErrorInfo(e);
        // Structured log: provider/code/message only, never credentials.
        console.error(JSON.stringify({
          event: "upload_provider_failed",
          provider,
          code: lastError.code,
          message: lastError.message,
          willFallback: index < providers.length - 1,
        }));
      }
    }
    if (!uploaded) return fail(lastError?.userMessage || "Cloud storage rejected the upload. Try again later or contact HR.", 502);

    if (!isProfilePhoto) await connectDB();

    // Persist profile photo (URL + identifier) only after a successful
    // upload; delete the old asset only after the save succeeds.
    if (isProfilePhoto && profileUser) {
      const oldPublicId: string | undefined = profileUser.profile?.avatarPublicId;
      const oldUrl: string | undefined = profileUser.profile?.avatarUrl;
      profileUser.profile = { ...(profileUser.profile || {}), avatarUrl: uploaded.url, avatarPublicId: uploaded.publicId } as any;
      try {
        await profileUser.save();
      } catch (e) {
        // Roll back the new asset; the previous photo remains in place.
        await deleteStoredAsset(uploaded.publicId, uploaded.url);
        throw e;
      }
      if (oldPublicId && oldPublicId !== uploaded.publicId) {
        await deleteStoredAsset(oldPublicId, oldUrl);
      }
    }

    let mediaId: string | undefined;
    try {
      const media = await Media.create({
        name: String(file.name || "file").slice(0, 180),
        url: uploaded.url,
        publicId: uploaded.publicId,
        type: file.type,
        size: buffer.length,
        uploadedBy: s.id,
      });
      mediaId = media._id.toString();
    } catch (e) {
      console.error(JSON.stringify({ event: "media_record_failed", message: e instanceof Error ? e.message.slice(0, 200) : "unknown" }));
    }

    return ok({ url: uploaded.url, publicId: uploaded.publicId, provider: uploaded.provider, mediaId, name: String(file.name || "file").slice(0, 180), size: buffer.length, type: file.type }, 201);
  } catch (e) {
    return handleApiError(e);
  }
}
