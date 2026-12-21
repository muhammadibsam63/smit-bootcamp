import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  session: vi.fn(),
  uploadStream: vi.fn(),
  destroy: vi.fn(async () => ({ result: "ok" })),
  config: vi.fn(),
  userFindById: vi.fn(),
  mediaCreate: vi.fn(async () => ({ _id: "media1" })),
  blobPut: vi.fn(),
  blobDel: vi.fn(async () => undefined),
}));

vi.mock("@/lib/db", () => ({ connectDB: vi.fn(async () => ({})) }));
vi.mock("@/lib/models/CmsMedia", () => ({ Media: { create: mocks.mediaCreate } }));
vi.mock("@/lib/models/User", () => ({ User: { findById: mocks.userFindById } }));
vi.mock("@/lib/auth/session", () => ({ getSession: mocks.session }));
vi.mock("@/lib/rate-limit", () => ({ consumeRateLimit: () => ({ allowed: true }), clientIp: () => "127.0.0.1" }));
vi.mock("cloudinary", () => ({
  v2: { config: mocks.config, uploader: { upload_stream: mocks.uploadStream, destroy: mocks.destroy } },
}));
vi.mock("@vercel/blob", () => ({ put: mocks.blobPut, del: mocks.blobDel }));

import {
  buildBlobPathname,
  buildCloudinaryPublicId,
  cloudinaryConfig,
  detectAssetProvider,
  extractProfileRecord,
  isProfileImageType,
  mergeProfilePatch,
  profileDisplayFields,
  providerErrorInfo,
  selectUploadProvider,
  uploadMaxBytes,
  uploadProviders,
  validateUpload,
} from "@/lib/uploads";
import { POST as upload } from "@/app/api/uploads/route";

const PNG = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(32)]);

function uploadReq(file: File, extra: Record<string, string> = {}) {
  const fd = new FormData();
  fd.append("file", file);
  for (const [k, v] of Object.entries(extra)) fd.append(k, v);
  return { formData: async () => fd } as never;
}
const pngFile = () => new File([new Uint8Array(PNG)], "photo.png", { type: "image/png" });

beforeEach(() => {
  vi.clearAllMocks();
  mocks.session.mockResolvedValue({ id: "507f1f77bcf86cd799439011", role: "student", permissions: [] });
  process.env.CLOUDINARY_CLOUD_NAME = " testcloud ";
  process.env.CLOUDINARY_API_KEY = "key123";
  process.env.CLOUDINARY_API_SECRET = "secret123";
  delete process.env.BLOB_READ_WRITE_TOKEN;
  delete process.env.UPLOAD_MAX_BYTES;
  mocks.uploadStream.mockImplementation((_opts: unknown, cb: any) => ({
    end: () => cb(null, { secure_url: "https://res.example/new.png", public_id: "smit-bootcamp/avatars/u/new" }),
  }));
  mocks.blobPut.mockImplementation(async (pathname: string) => ({
    url: `https://store.public.blob.vercel-storage.com/${pathname}`,
    pathname,
    contentType: "image/png",
  }));
});

describe("upload validation", () => {
  it("accepts a real PNG", () => expect(validateUpload("image/png", PNG.length, PNG).ok).toBe(true));
  it("rejects invalid type", () => {
    const r = validateUpload("application/x-msdownload", 10, PNG);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error).toMatch(/not allowed/);
  });
  it("rejects oversized", () => {
    const r = validateUpload("image/png", 6 * 1024 * 1024, PNG);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error).toMatch(/5 MB/);
  });
  it("rejects magic-byte mismatch", () => {
    const r = validateUpload("image/png", 20, Buffer.from("not a png at all....."));
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error).toMatch(/does not match/);
  });
});

describe("cloudinary config + provider errors", () => {
  it("trims whitespace and quotes", () => {
    expect(cloudinaryConfig({ CLOUDINARY_CLOUD_NAME: ' "mycloud" ', CLOUDINARY_API_KEY: " k ", CLOUDINARY_API_SECRET: " s\n" }))
      .toEqual({ cloud_name: "mycloud", api_key: "k", api_secret: "s" });
  });
  it("returns null when any value missing/blank", () => {
    expect(cloudinaryConfig({ CLOUDINARY_CLOUD_NAME: "c", CLOUDINARY_API_KEY: " ", CLOUDINARY_API_SECRET: "s" })).toBeNull();
  });
  it("maps invalid cloud_name to a server-setup message", () => {
    const info = providerErrorInfo({ error: { message: "Invalid cloud_name dxcrz3yn", http_code: 400 } });
    expect(info.code).toBe("400");
    expect(info.userMessage).toMatch(/set up incorrectly/);
  });
  it("maps other provider errors to rejected message", () => {
    expect(providerErrorInfo(new Error("Rate limited")).userMessage).toMatch(/rejected the upload/);
  });
});

describe("profile mapping", () => {
  it("extracts user from the {user,...} wrapper (blank-profile root cause)", () => {
    const rec = extractProfileRecord({ success: true, data: { user: { name: "Ali", email: "a@x.com" }, sessions: [] } });
    expect(rec?.name).toBe("Ali");
  });
  it("maps populated campus/bootcamp/batch and photo", () => {
    const d = profileDisplayFields({
      name: "Ali", email: "a@x.com", status: "active", role: "student",
      profile: { phone: "0300", avatarUrl: "https://img" },
      campusId: { name: "Karachi" }, bootcampId: { name: "Web Dev" }, batchId: { name: "Batch 1", code: "B1" },
    });
    expect(d).toMatchObject({ name: "Ali", phone: "0300", avatarUrl: "https://img", campus: "Karachi", bootcamp: "Web Dev", batch: "Batch 1 (B1)" });
  });
  it("shows Not assigned instead of raw ids/blanks", () => {
    const d = profileDisplayFields({ name: "Ali", campusId: "507f1f77bcf86cd799439011" });
    expect(d.campus).toBe("Not assigned");
    expect(d.batch).toBe("Not assigned");
  });
  it("merge never overwrites with empty, null clears", () => {
    const merged = mergeProfilePatch(
      { phone: "0300", avatarUrl: "https://img", bio: "hi" },
      { phone: "", avatarUrl: undefined, bio: "new" }
    );
    expect(merged).toEqual({ phone: "0300", avatarUrl: "https://img", bio: "new" });
    expect(mergeProfilePatch({ avatarUrl: "x", avatarPublicId: "p" }, { avatarUrl: null, avatarPublicId: null })).toEqual({});
  });
});

describe("POST /api/uploads", () => {
  it("401 when unauthenticated", async () => {
    mocks.session.mockResolvedValue(null);
    const res: any = await upload(uploadReq(pngFile()));
    expect(res.status).toBe(401);
  });
  it("503 with setup message when not configured", async () => {
    delete process.env.CLOUDINARY_CLOUD_NAME;
    const res: any = await upload(uploadReq(pngFile()));
    expect(res.status).toBe(503);
    expect((await res.json()).error).toMatch(/not set up/);
  });
  it("502 with setup message on invalid cloud_name (mocked provider)", async () => {
    mocks.userFindById.mockResolvedValue({ profile: {}, save: vi.fn(async () => {}) });
    mocks.uploadStream.mockImplementation((_o: unknown, cb: any) => ({
      end: () => cb({ error: { message: "Invalid cloud_name dxcrz3yn", http_code: 400 } }),
    }));
    const res: any = await upload(uploadReq(pngFile(), { purpose: "profile" }));
    expect(res.status).toBe(502);
    expect((await res.json()).error).toMatch(/set up incorrectly/);
    // config was trimmed before use
    expect(mocks.config).toHaveBeenCalledWith(expect.objectContaining({ cloud_name: "testcloud" }));
  });
  it("403 when a student targets another user", async () => {
    const res: any = await upload(uploadReq(pngFile(), { purpose: "profile", targetUserId: "507f1f77bcf86cd799439012" }));
    expect(res.status).toBe(403);
  });
  it("profile upload persists url+publicId and destroys old asset", async () => {
    const user: any = { profile: { avatarUrl: "https://old", avatarPublicId: "old/id", phone: "0300" }, save: vi.fn(async () => {}) };
    mocks.userFindById.mockResolvedValue(user);
    const res: any = await upload(uploadReq(pngFile(), { purpose: "profile" }));
    expect(res.status).toBe(201);
    expect(user.profile.avatarUrl).toBe("https://res.example/new.png");
    expect(user.profile.avatarPublicId).toBe("smit-bootcamp/avatars/u/new");
    expect(user.profile.phone).toBe("0300");
    expect(user.save).toHaveBeenCalled();
    expect(mocks.destroy).toHaveBeenCalledWith("old/id");
  });
});

const GIF = Buffer.concat([Buffer.from("GIF89a", "ascii"), Buffer.alloc(32)]);
const CLOUD_ENV = { CLOUDINARY_CLOUD_NAME: "c", CLOUDINARY_API_KEY: "k", CLOUDINARY_API_SECRET: "s" };

describe("provider selection", () => {
  it("Vercel Blob is primary when its token is present, Cloudinary fallback", () => {
    const env = { ...CLOUD_ENV, BLOB_READ_WRITE_TOKEN: "vercel_blob_rw_test" };
    expect(uploadProviders(env)).toEqual(["vercel-blob", "cloudinary"]);
    expect(selectUploadProvider(env)).toBe("vercel-blob");
  });
  it("Cloudinary only when Blob token absent/blank", () => {
    expect(uploadProviders(CLOUD_ENV)).toEqual(["cloudinary"]);
    expect(uploadProviders({ ...CLOUD_ENV, BLOB_READ_WRITE_TOKEN: "  " })).toEqual(["cloudinary"]);
  });
  it("Blob only when Cloudinary not configured", () => {
    expect(uploadProviders({ BLOB_READ_WRITE_TOKEN: "vercel_blob_rw_test" })).toEqual(["vercel-blob"]);
  });
  it("none when neither configured", () => {
    expect(uploadProviders({})).toEqual([]);
    expect(selectUploadProvider({})).toBeNull();
  });
});

describe("upload size limit env parsing", () => {
  it("defaults to 5 MB", () => {
    expect(uploadMaxBytes({})).toBe(5 * 1024 * 1024);
    expect(uploadMaxBytes({ UPLOAD_MAX_BYTES: "not-a-number" })).toBe(5 * 1024 * 1024);
    expect(uploadMaxBytes({ UPLOAD_MAX_BYTES: "-5" })).toBe(5 * 1024 * 1024);
  });
  it("honours a valid value and clamps to 1-20 MB", () => {
    expect(uploadMaxBytes({ UPLOAD_MAX_BYTES: String(10 * 1024 * 1024) })).toBe(10 * 1024 * 1024);
    expect(uploadMaxBytes({ UPLOAD_MAX_BYTES: "1024" })).toBe(1 * 1024 * 1024);
    expect(uploadMaxBytes({ UPLOAD_MAX_BYTES: String(100 * 1024 * 1024) })).toBe(20 * 1024 * 1024);
  });
  it("size error message reflects the configured limit", () => {
    const r = validateUpload("image/png", 11 * 1024 * 1024, PNG, { maxBytes: 10 * 1024 * 1024 });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error).toMatch(/10 MB/);
    expect(validateUpload("image/png", 6 * 1024 * 1024, PNG, { maxBytes: 10 * 1024 * 1024 }).ok).toBe(true);
  });
});

describe("profile photo type restriction", () => {
  it("JPEG/PNG/WebP only for profile purpose", () => {
    expect(isProfileImageType("image/jpeg")).toBe(true);
    expect(isProfileImageType("image/png")).toBe(true);
    expect(isProfileImageType("image/webp")).toBe(true);
    expect(isProfileImageType("image/gif")).toBe(false);
    expect(isProfileImageType("application/pdf")).toBe(false);
  });
  it("validateUpload rejects GIF for profile but allows it generally", () => {
    const profile = validateUpload("image/gif", GIF.length, GIF, { purpose: "profile" });
    expect(profile.ok).toBe(false);
    if (!profile.ok) expect(profile.error).toMatch(/JPEG, PNG or WebP/);
    expect(validateUpload("image/gif", GIF.length, GIF).ok).toBe(true);
    expect(validateUpload("image/png", PNG.length, PNG, { purpose: "profile" }).ok).toBe(true);
  });
});

describe("blob pathname", () => {
  const base = { isProfilePhoto: true, targetUserId: "507f1f77bcf86cd799439011", ext: "png", timestamp: 1700000000000, random: "abc123def456" };
  it("matches smit-bootcamp/avatars/<userId>/<timestamp>-<random>.<ext>", () => {
    expect(buildBlobPathname(base)).toBe("smit-bootcamp/avatars/507f1f77bcf86cd799439011/1700000000000-abc123def456.png");
  });
  it("is unique per random value and sanitizes segments", () => {
    expect(buildBlobPathname(base)).not.toBe(buildBlobPathname({ ...base, random: "999999999999" }));
    expect(buildBlobPathname({ ...base, targetUserId: "../../etc/passwd" })).not.toContain("..");
    expect(buildBlobPathname({ isProfilePhoto: false, role: "hr", ext: "pdf", timestamp: 1, random: "aa" }))
      .toBe("smit-bootcamp/hr/1-aa.pdf");
  });
  it("cloudinary public_id is the same layout without extension", () => {
    expect(buildCloudinaryPublicId(base)).toBe("smit-bootcamp/avatars/507f1f77bcf86cd799439011/1700000000000-abc123def456");
  });
});

describe("old-asset provider detection", () => {
  it("detects blob URL and blob pathname", () => {
    expect(detectAssetProvider("https://abc.public.blob.vercel-storage.com/smit-bootcamp/avatars/u/1-a.png")).toBe("vercel-blob");
    expect(detectAssetProvider("smit-bootcamp/avatars/u/1700000000000-abc123.png")).toBe("vercel-blob");
    expect(detectAssetProvider("smit-bootcamp/avatars/u/1700000000000-abc123", "https://abc.public.blob.vercel-storage.com/x.png")).toBe("vercel-blob");
  });
  it("detects cloudinary public_id (no extension) and legacy URL", () => {
    expect(detectAssetProvider("smit-bootcamp/avatars/u/1700000000000-abc123")).toBe("cloudinary");
    expect(detectAssetProvider("old/id")).toBe("cloudinary");
    expect(detectAssetProvider("https://res.cloudinary.com/c/image/upload/v1/x.png")).toBe("cloudinary");
  });
  it("null when no identifier", () => {
    expect(detectAssetProvider(undefined)).toBeNull();
    expect(detectAssetProvider("")).toBeNull();
  });
});

describe("POST /api/uploads with Vercel Blob", () => {
  it("blob primary: put with public access, provider field, pathname stored, old cloudinary asset destroyed", async () => {
    process.env.BLOB_READ_WRITE_TOKEN = "vercel_blob_rw_test";
    const user: any = { profile: { avatarUrl: "https://old", avatarPublicId: "old/id", phone: "0300" }, save: vi.fn(async () => {}) };
    mocks.userFindById.mockResolvedValue(user);
    const res: any = await upload(uploadReq(pngFile(), { purpose: "profile" }));
    expect(res.status).toBe(201);
    const body = await res.json();
    expect(body.data.provider).toBe("vercel-blob");
    expect(body.data.publicId).toMatch(/^smit-bootcamp\/avatars\/507f1f77bcf86cd799439011\/\d+-[0-9a-f]+\.png$/);
    expect(body.data.url).toContain(".blob.vercel-storage.com/");
    expect(mocks.blobPut).toHaveBeenCalledWith(
      body.data.publicId,
      expect.any(Buffer),
      expect.objectContaining({ access: "public", addRandomSuffix: false, contentType: "image/png" })
    );
    expect(mocks.uploadStream).not.toHaveBeenCalled();
    expect(user.profile.avatarPublicId).toBe(body.data.publicId);
    expect(user.profile.avatarUrl).toBe(body.data.url);
    expect(mocks.destroy).toHaveBeenCalledWith("old/id");
    expect(mocks.blobDel).not.toHaveBeenCalled();
  });

  it("old blob asset is deleted via del after save", async () => {
    process.env.BLOB_READ_WRITE_TOKEN = "vercel_blob_rw_test";
    const oldPath = "smit-bootcamp/avatars/507f1f77bcf86cd799439011/1-old.png";
    const user: any = {
      profile: { avatarUrl: `https://store.public.blob.vercel-storage.com/${oldPath}`, avatarPublicId: oldPath },
      save: vi.fn(async () => {}),
    };
    mocks.userFindById.mockResolvedValue(user);
    const res: any = await upload(uploadReq(pngFile(), { purpose: "profile" }));
    expect(res.status).toBe(201);
    expect(mocks.blobDel).toHaveBeenCalledWith(oldPath, expect.objectContaining({ token: "vercel_blob_rw_test" }));
    expect(mocks.destroy).not.toHaveBeenCalled();
  });

  it("blob failure falls back to Cloudinary", async () => {
    process.env.BLOB_READ_WRITE_TOKEN = "vercel_blob_rw_test";
    mocks.blobPut.mockRejectedValue(new Error("Blob service unavailable"));
    const user: any = { profile: {}, save: vi.fn(async () => {}) };
    mocks.userFindById.mockResolvedValue(user);
    const res: any = await upload(uploadReq(pngFile(), { purpose: "profile" }));
    expect(res.status).toBe(201);
    const body = await res.json();
    expect(body.data.provider).toBe("cloudinary");
    expect(user.profile.avatarUrl).toBe("https://res.example/new.png");
  });

  it("blob-only failure returns 502 and preserves the previous photo", async () => {
    process.env.BLOB_READ_WRITE_TOKEN = "vercel_blob_rw_test";
    delete process.env.CLOUDINARY_CLOUD_NAME;
    mocks.blobPut.mockRejectedValue(new Error("Blob service unavailable"));
    const user: any = { profile: { avatarUrl: "https://old", avatarPublicId: "old/id" }, save: vi.fn(async () => {}) };
    mocks.userFindById.mockResolvedValue(user);
    const res: any = await upload(uploadReq(pngFile(), { purpose: "profile" }));
    expect(res.status).toBe(502);
    expect(user.profile.avatarUrl).toBe("https://old");
    expect(user.save).not.toHaveBeenCalled();
    expect(mocks.blobDel).not.toHaveBeenCalled();
    expect(mocks.destroy).not.toHaveBeenCalled();
  });

  it("503 only when neither provider is configured", async () => {
    delete process.env.CLOUDINARY_CLOUD_NAME;
    const res: any = await upload(uploadReq(pngFile(), { purpose: "profile" }));
    expect(res.status).toBe(503);
    // Blob alone configured is enough (no 503).
    process.env.BLOB_READ_WRITE_TOKEN = "vercel_blob_rw_test";
    mocks.userFindById.mockResolvedValue({ profile: {}, save: vi.fn(async () => {}) });
    const res2: any = await upload(uploadReq(pngFile(), { purpose: "profile" }));
    expect(res2.status).toBe(201);
  });

  it("rejects GIF profile photo with 400 before any upload", async () => {
    process.env.BLOB_READ_WRITE_TOKEN = "vercel_blob_rw_test";
    const gif = new File([new Uint8Array(GIF)], "photo.gif", { type: "image/gif" });
    const res: any = await upload(uploadReq(gif, { purpose: "profile" }));
    expect(res.status).toBe(400);
    expect((await res.json()).error).toMatch(/JPEG, PNG or WebP/);
    expect(mocks.blobPut).not.toHaveBeenCalled();
    expect(mocks.uploadStream).not.toHaveBeenCalled();
  });
});
