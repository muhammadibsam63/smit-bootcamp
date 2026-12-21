import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  session: vi.fn(),
  uploadStream: vi.fn(),
  destroy: vi.fn(async () => ({ result: "ok" })),
  config: vi.fn(),
  userFindById: vi.fn(),
  mediaCreate: vi.fn(async () => ({ _id: "media1" })),
}));

vi.mock("@/lib/db", () => ({ connectDB: vi.fn(async () => ({})) }));
vi.mock("@/lib/models/CmsMedia", () => ({ Media: { create: mocks.mediaCreate } }));
vi.mock("@/lib/models/User", () => ({ User: { findById: mocks.userFindById } }));
vi.mock("@/lib/auth/session", () => ({ getSession: mocks.session }));
vi.mock("@/lib/rate-limit", () => ({ consumeRateLimit: () => ({ allowed: true }), clientIp: () => "127.0.0.1" }));
vi.mock("cloudinary", () => ({
  v2: { config: mocks.config, uploader: { upload_stream: mocks.uploadStream, destroy: mocks.destroy } },
}));

import {
  cloudinaryConfig,
  extractProfileRecord,
  mergeProfilePatch,
  profileDisplayFields,
  providerErrorInfo,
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
  mocks.uploadStream.mockImplementation((_opts: unknown, cb: any) => ({
    end: () => cb(null, { secure_url: "https://res.example/new.png", public_id: "smit-bootcamp/avatars/u/new" }),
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
