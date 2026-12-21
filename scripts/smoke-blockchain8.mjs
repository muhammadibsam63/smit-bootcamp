/** Smoke test for the Blockchain 8.0 upgrade. Requires the dev server on 127.0.0.1:3000. */
import fs from "node:fs";
import mongoose from "mongoose";
const BASE = process.env.SMOKE_BASE || "http://127.0.0.1:3000";
const out = [];
const rec = (n, ok, d = "") => { out.push(ok); console.log(`${ok ? "PASS" : "FAIL"}  ${n}${d ? " — " + d : ""}`); };
const login = await fetch(`${BASE}/api/auth/login`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email: "muhammadibsam63@gmail.com", password: process.env.ACCOUNT_PASSWORD }) });
const cookie = (login.headers.getSetCookie?.() || []).map((c) => c.split(";")[0]).join("; ");
rec("HR login", login.status === 200 && !!cookie, `HTTP ${login.status}`);
const api = async (p, opt = {}) => { const r = await fetch(BASE + p, { method: opt.method || "GET", headers: { Cookie: cookie, ...(opt.body ? { "Content-Type": "application/json" } : {}) }, body: opt.body ? JSON.stringify(opt.body) : undefined }); const t = await r.text(); let j = null; try { j = JSON.parse(t); } catch {} return { status: r.status, json: j, text: t }; };
const bc = await api("/api/bootcamps");
rec("Single canonical bootcamp", bc.status === 200 && bc.json?.data?.items?.length === 1 && bc.json.data.items[0].slug === "blockchain-8-0", `items ${bc.json?.data?.items?.length}`);
const newBc = await api("/api/bootcamps", { method: "POST", body: { name: "X", slug: "x" } });
rec("Extra bootcamp creation blocked", newBc.status === 405, `HTTP ${newBc.status}`);
const tag = Date.now();
const campuses = await api("/api/campuses");
const bootcampId = bc.json?.data?.items?.[0]?._id;
const campusId = campuses.json?.data?.items?.[0]?._id || campuses.json?.data?.[0]?._id;
const b = await api("/api/batches", { method: "POST", body: { name: "Smoke Batch", code: `SMK-${tag}`, bootcampId, campusId, schedule: "Mon-Fri", shift: "05:00 PM – 11:00 PM", capacity: 5, status: "active" } });
rec("Create batch under Blockchain 8.0", b.status === 201 && !!b.json?.data?.item?._id, `HTTP ${b.status} ${b.json?.error || ""}`);
const bid = b.json?.data?.item?._id;
if (bid) {
  const list = await api("/api/batches");
  rec("Batch listed with counts", list.status === 200 && list.json?.data?.items?.some((x) => x._id === bid), `HTTP ${list.status}`);
  const roster = await api(`/api/batches/${bid}/students`);
  rec("Batch roster endpoint", roster.status === 200 && Array.isArray(roster.json?.data?.enrolled), `HTTP ${roster.status}`);
  const q = await api("/api/quizzes", { method: "POST", body: { batchId: bid, title: "Smoke Quiz", status: "draft", questions: [{ type: "mcq", prompt: "2+2?", options: ["3", "4"], correctIndex: 1, marks: 2 }] } });
  rec("Create quiz for batch", q.status === 201 && !!q.json?.data?.item?._id, `HTTP ${q.status} ${q.json?.error || ""}`);
  const qid = q.json?.data?.item?._id;
  if (qid) { const qd = await api(`/api/quizzes/${qid}`, { method: "DELETE" }); rec("Delete draft quiz without attempts", qd.status === 200, `HTTP ${qd.status}`); }
  const del = await api(`/api/batches/${bid}`, { method: "DELETE" });
  rec("Batch archive (not hard delete)", del.status === 200 && del.json?.data?.archived === true, `HTTP ${del.status}`);
}
const form = new FormData(); form.append("file", new Blob([Buffer.from("not a real png")], { type: "image/png" }), "fake.png");
const badUp = await fetch(`${BASE}/api/uploads`, { method: "POST", headers: { Cookie: cookie }, body: form });
rec("Upload rejects fake file content", badUp.status === 400, `HTTP ${badUp.status}`);
const png = Buffer.from("89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c4890000000d4944415478da63f8ffff3f0005fe02fea7d6a4d40000000049454e44ae426082", "hex");
const form2 = new FormData(); form2.append("file", new Blob([png], { type: "image/png" }), "pixel.png");
const up = await fetch(`${BASE}/api/uploads`, { method: "POST", headers: { Cookie: cookie }, body: form2 });
const upj = await up.json().catch(() => ({}));
rec("Cloudinary upload attempt", up.status === 201, `HTTP ${up.status} ${upj.error || "uploaded"}`);
const um = await api("/api/users", { method: "POST", body: { name: "Smoke Mail", email: "muhammadibsam63@gmail.com", role: "student" } });
rec("HR create account triggers real Brevo email", um.status === 201 && um.json?.data?.emailSent === true, `HTTP ${um.status}, emailSent=${um.json?.data?.emailSent} ${um.json?.data?.emailError || ""}`);
const raw = fs.readFileSync(".env.local", "utf8"); const env = {}; for (const l of raw.split(/\r?\n/)) { const m = l.match(/^([A-Z0-9_]+)=(.*)$/); if (m) env[m[1]] = m[2].replace(/^["']|["']$/g, ""); }
await mongoose.connect(env.MONGODB_URI);
const db = mongoose.connection.db;
await db.collection("batches").deleteMany({ code: { $regex: `^SMK-${tag}$` } });
await db.collection("quizzes").deleteMany({ title: "Smoke Quiz" });
await db.collection("users").deleteMany({ name: "Smoke Mail", email: "muhammadibsam63@gmail.com", role: "student" });
await db.collection("emailverifications").deleteMany({ email: "muhammadibsam63@gmail.com" });
await mongoose.disconnect();
console.log(`\n${out.filter(Boolean).length}/${out.length} checks passed`);
