/**
 * Shared upload + profile-photo helpers (server validation, Cloudinary
 * config/error mapping, profile field mapping). Pure functions so they can
 * be unit-tested without a live provider.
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
export const MAX_UPLOAD_BYTES = 5 * 1024 * 1024;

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

export function validateUpload(type: string, size: number, buffer: Buffer): UploadValidation {
  if (size === 0) return { ok: false, status: 400, error: "The file is empty. Choose a file and try again." };
  if (size > MAX_UPLOAD_BYTES) return { ok: false, status: 400, error: "File is too large. Maximum size is 5 MB." };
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
    lower.includes("must supply cloud_name");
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
