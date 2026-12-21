/**
 * Shared upload + profile-photo helpers (server validation, storage-provider
 * selection for Vercel Blob / Cloudinary, config/error mapping, profile field
 * mapping). Pure functions so they can be unit-tested without a live provider.
 *
 * Storage: Vercel Blob is primary when BLOB_READ_WRITE_TOKEN is present;
 * Cloudinary is the fallback (token absent, or Blob upload fails while
 * Cloudinary is configured). Secrets never leave the server.
 */

export const ALLOWED_UPLOAD_TYPES: Record<string, string> = {
  "image/png": "png",
  "image/jpeg": "jpg",
  "image/webp": "webp",
  "image/gif": "gif",
  "application/pdf": "pdf",
  "application/zip": "zip",
  "text/plain": "txt",
  "text/markdown": "md",
};
/** Profile photos: JPEG/PNG/WebP only (no GIF). Other purposes keep ALLOWED_UPLOAD_TYPES. */
export const PROFILE_IMAGE_TYPES: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
};

export function isProfileImageType(type: string): boolean {
  return type in PROFILE_IMAGE_TYPES;
}

export const MAX_UPLOAD_BYTES = 5 * 1024 * 1024;
export const MIN_UPLOAD_MAX_BYTES = 1 * 1024 * 1024;
export const MAX_UPLOAD_MAX_BYTES = 20 * 1024 * 1024;

/**
 * Configurable size limit via UPLOAD_MAX_BYTES (bytes). Defaults to 5 MB,
 * clamped to 1–20 MB; unset/invalid/non-positive values use the default.
 */
export function uploadMaxBytes(env: Record<string, string | undefined> = process.env): number {
  const raw = (env.UPLOAD_MAX_BYTES || "").trim();
  if (!raw) return MAX_UPLOAD_BYTES;
  const parsed = Number(raw);
  if (!Number.isFinite(parsed) || parsed <= 0) return MAX_UPLOAD_BYTES;
  return Math.min(MAX_UPLOAD_MAX_BYTES, Math.max(MIN_UPLOAD_MAX_BYTES, Math.floor(parsed)));
}

export function formatMaxSize(maxBytes: number): string {
  const mb = maxBytes / (1024 * 1024);
  return `${Number.isInteger(mb) ? mb : mb.toFixed(1)} MB`;
}

export function magicMatches(mime: string, buf: Buffer): boolean {
  const hex = buf.subarray(0, 12).toString("hex");
  if (mime === "image/png") return hex.startsWith("89504e47");
  if (mime === "image/jpeg") return hex.startsWith("ffd8ff");
  if (mime === "image/gif") return hex.startsWith("47494638");
  if (mime === "image/webp")
    return buf.subarray(0, 4).toString("ascii") === "RIFF" && buf.subarray(8, 12).toString("ascii") === "WEBP";
  if (mime === "application/pdf") return buf.subarray(0, 4).toString("ascii") === "%PDF";
  if (mime === "application/zip") return hex.startsWith("504b0304");
  if (mime === "text/plain" || mime === "text/markdown") return !buf.subarray(0, 1024).includes(0);
  return false;
}

export type UploadValidation = { ok: true; ext: string } | { ok: false; status: number; error: string };

export interface ValidateUploadOptions {
  /** "profile" restricts to JPEG/PNG/WebP; anything else uses the general allow-list. */
  purpose?: string;
  maxBytes?: number;
}

export function validateUpload(
  type: string,
  size: number,
  buffer: Buffer,
  options: ValidateUploadOptions = {}
): UploadValidation {
  const maxBytes = options.maxBytes ?? MAX_UPLOAD_BYTES;
  if (size === 0) return { ok: false, status: 400, error: "The file is empty. Choose a file and try again." };
  if (size > maxBytes)
    return { ok: false, status: 400, error: `File is too large. Maximum size is ${formatMaxSize(maxBytes)}.` };
  if (options.purpose === "profile") {
    const ext = PROFILE_IMAGE_TYPES[type];
    if (!ext)
      return { ok: false, status: 400, error: "Profile photo must be a JPEG, PNG or WebP image." };
    if (!magicMatches(type, buffer))
      return { ok: false, status: 400, error: "File content does not match its type. Choose a real file of that type." };
    return { ok: true, ext };
  }
  const ext = ALLOWED_UPLOAD_TYPES[type];
  if (!ext)
    return { ok: false, status: 400, error: "File type not allowed. Use PNG, JPG, WEBP, GIF, PDF, ZIP, TXT or MD." };
  if (!magicMatches(type, buffer))
    return { ok: false, status: 400, error: "File content does not match its type. Choose a real file of that type." };
  return { ok: true, ext };
}

/** Trim whitespace and one pair of surrounding quotes (common paste errors). */
function cleanEnv(value: string | undefined): string {
  let v = (value || "").trim();
  if (v.length >= 2 && ((v.startsWith('"') && v.endsWith('"')) || (v.startsWith("'") && v.endsWith("'")))) {
    v = v.slice(1, -1).trim();
  }
  return v;
}

export interface CloudinaryConfig {
  cloud_name: string;
  api_key: string;
  api_secret: string;
}

/** Server-side Cloudinary configuration. Secrets never leave the server. */
export function cloudinaryConfig(env: Record<string, string | undefined> = process.env): CloudinaryConfig | null {
  const cloud_name = cleanEnv(env.CLOUDINARY_CLOUD_NAME);
  const api_key = cleanEnv(env.CLOUDINARY_API_KEY);
  const api_secret = cleanEnv(env.CLOUDINARY_API_SECRET);
  if (!cloud_name || !api_key || !api_secret) return null;
  return { cloud_name, api_key, api_secret };
}

export type UploadProvider = "vercel-blob" | "cloudinary";

/**
 * Cleaned Vercel Blob token, or null when absent/blank. Server-only: pass it
 * straight to the Blob SDK, never log or return it.
 */
export function blobToken(env: Record<string, string | undefined> = process.env): string | null {
  const token = cleanEnv(env.BLOB_READ_WRITE_TOKEN);
  return token || null;
}

export function blobConfigured(env: Record<string, string | undefined> = process.env): boolean {
  return blobToken(env) !== null;
}

/**
 * Ordered providers to try: Vercel Blob first when its token is present,
 * then Cloudinary when configured. Empty = storage not configured at all.
 */
export function uploadProviders(env: Record<string, string | undefined> = process.env): UploadProvider[] {
  const providers: UploadProvider[] = [];
  if (blobConfigured(env)) providers.push("vercel-blob");
  if (cloudinaryConfig(env)) providers.push("cloudinary");
  return providers;
}

/** Primary provider, or null when neither is configured. */
export function selectUploadProvider(
  env: Record<string, string | undefined> = process.env
): UploadProvider | null {
  return uploadProviders(env)[0] ?? null;
}

function safeSegment(value: string, fallback: string): string {
  const cleaned = String(value || "").replace(/[^A-Za-z0-9_-]/g, "").slice(0, 64);
  return cleaned || fallback;
}

export interface UploadPathOptions {
  isProfilePhoto: boolean;
  targetUserId?: string;
  role?: string;
  ext: string;
  timestamp: number;
  /** Random hex (caller supplies crypto randomness); keeps pathnames unique. */
  random: string;
}

/**
 * Secure unique Blob pathname, e.g.
 * smit-bootcamp/avatars/<userId>/<timestamp>-<random>.png
 * (non-profile: smit-bootcamp/<role>/<timestamp>-<random>.<ext>).
 * Segments are sanitized so no caller input can traverse or inject paths.
 */
export function buildBlobPathname(opts: UploadPathOptions): string {
  const ext = safeSegment(opts.ext.toLowerCase(), "bin");
  const random = safeSegment(opts.random, "0");
  const file = `${opts.timestamp}-${random}.${ext}`;
  return opts.isProfilePhoto
    ? `smit-bootcamp/avatars/${safeSegment(opts.targetUserId || "", "user")}/${file}`
    : `smit-bootcamp/${safeSegment(opts.role || "", "files")}/${file}`;
}

/** Cloudinary public_id: same layout, no file extension (Cloudinary convention). */
export function buildCloudinaryPublicId(opts: UploadPathOptions): string {
  return buildBlobPathname(opts).replace(/\.[A-Za-z0-9]+$/, "");
}

/**
 * Which provider owns a stored asset, from its identifier (avatarPublicId /
 * Media.publicId) and optionally its URL. Blob assets are stored as their
 * pathname (with extension) or full blob URL; Cloudinary public_ids have no
 * extension. Returns null when there is no identifier.
 */
export function detectAssetProvider(
  identifier: string | null | undefined,
  url?: string | null
): UploadProvider | null {
  const id = (identifier || "").trim();
  const u = (url || "").trim();
  const isBlobUrl = (v: string) => /^https?:\/\/[^/]*\.blob\.vercel-storage\.com\//i.test(v);
  if (isBlobUrl(id) || isBlobUrl(u)) return "vercel-blob";
  if (!id) return null;
  if (/^https?:\/\//i.test(id)) return "cloudinary"; // non-Blob hosted URL (legacy Cloudinary)
  // Blob pathname carries a known file extension; Cloudinary public_id does not.
  if (/\.(png|jpe?g|webp|gif|pdf|zip|txt|md)$/i.test(id)) return "vercel-blob";
  return "cloudinary";
}

export const STORAGE_NOT_CONFIGURED_MESSAGE =
  "Photo storage is not set up on the server yet. Please contact HR.";

/**
 * Map a provider error to a safe, actionable user message. Distinguishes
 * wrong server credentials (HR must fix env values) from a transient
 * provider rejection. Never includes secret values.
 */
export function providerErrorInfo(e: unknown): { code: string; message: string; userMessage: string } {
  const err = e as { error?: { message?: string; http_code?: number }; message?: string; http_code?: number } | null;
  const message = String(err?.error?.message || err?.message || "Upload provider error").slice(0, 300);
  const code = String(err?.error?.http_code || err?.http_code || "provider_error");
  const lower = message.toLowerCase();
  const configProblem =
    lower.includes("invalid cloud_name") ||
    lower.includes("unknown api key") ||
    lower.includes("invalid api key") ||
    lower.includes("invalid signature") ||
    lower.includes("api_key mismatch") ||
    lower.includes("must supply api_key") ||
    lower.includes("must supply cloud_name") ||
    lower.includes("blob_read_write_token") ||
    lower.includes("no token found") ||
    lower.includes("invalid token") ||
    lower.includes("blob store not found") ||
    lower.includes("store not found");
  return {
    code,
    message,
    userMessage: configProblem
      ? "Photo storage is set up incorrectly on the server. Please contact HR to check the storage settings."
      : "Cloud storage rejected the upload. Try again later or contact HR.",
  };
}

/* ---------------- Profile field mapping ---------------- */

type AnyRecord = Record<string, any>;

/** GET /api/users/[id] returns { user, sessions, ... }; tolerate both shapes. */
export function extractProfileRecord(json: unknown): AnyRecord | null {
  const data = (json as AnyRecord)?.data ?? json;
  if (!data || typeof data !== "object") return null;
  const user = (data as AnyRecord).user;
  return user && typeof user === "object" ? user : (data as AnyRecord);
}

function refName(ref: unknown): string {
  if (!ref) return "Not assigned";
  if (typeof ref === "object") {
    const r = ref as AnyRecord;
    return r.name ? (r.code ? `${r.name} (${r.code})` : String(r.name)) : "Not assigned";
  }
  return "Not assigned"; // unpopulated ObjectId: never show a raw id
}

export function profileDisplayFields(user: AnyRecord | null | undefined) {
  const u = user || {};
  return {
    name: u.name || "",
    email: u.email || "",
    phone: u.profile?.phone || "",
    bio: u.profile?.bio || "",
    avatarUrl: u.profile?.avatarUrl || "",
    role: u.role || "",
    status: u.status || "",
    campus: refName(u.campusId),
    bootcamp: refName(u.bootcampId),
    batch: refName(u.batchId),
  };
}

/**
 * Merge a profile patch without wiping saved values: undefined and empty
 * strings are ignored (a blank form field never overwrites), explicit
 * null clears a field (e.g. remove photo).
 */
export function mergeProfilePatch<T extends AnyRecord>(existing: T | undefined, patch: AnyRecord): T {
  const out: AnyRecord = { ...(existing || {}) };
  for (const [key, value] of Object.entries(patch || {})) {
    if (value === undefined) continue;
    if (value === null) {
      delete out[key];
      continue;
    }
    if (typeof value === "string" && value.trim() === "") continue;
    out[key] = value;
  }
  return out as T;
}
