import { NextRequest } from "next/server";
import { z } from "zod";
import { isValidObjectId } from "mongoose";
import { connectDB } from "@/lib/db";
import { Quiz, QuizAttempt } from "@/lib/models/Quizzes";
import { Enrollment, Batch } from "@/lib/models/Academic";
import { getSession } from "@/lib/auth/session";
import { hasPermission } from "@/lib/auth/permissions";
import { fail, ok, handleApiError } from "@/lib/api";
import { audit } from "@/lib/audit";
import { studentQuiz } from "@/lib/quiz-helpers";

const questionSchema = z.object({
  type: z.enum(["mcq", "short"]).default("mcq"),
  prompt: z.string().trim().min(2).max(1000),
  options: z.array(z.string().trim().max(300)).max(8).optional(),
  correctIndex: z.number().int().min(0).max(7).optional(),
  correctText: z.string().trim().max(300).optional(),
  marks: z.number().min(0).max(100).default(1),
});

const quizSchema = z.object({
  batchId: z.string(),
  title: z.string().trim().min(2).max(150),
  description: z.string().max(2000).optional(),
  questions: z.array(questionSchema).min(1).max(100),
  timeLimitMinutes: z.number().int().min(1).max(600).optional(),
  availableFrom: z.string().optional(),
  availableUntil: z.string().optional(),
  maxAttempts: z.number().int().min(1).max(20).optional(),
  status: z.enum(["draft", "published", "closed"]).optional(),
});

export async function GET(req: NextRequest) {
  try {
    const s = await getSession();
    if (!s) return fail("Unauthenticated", 401);
    await connectDB();
    const { searchParams } = new URL(req.url);
    const batchId = searchParams.get("batchId");
    const filter: Record<string, unknown> = {};
    if (batchId && isValidObjectId(batchId)) filter.batchId = batchId;

    if (s.role === "student") {
      const enrollments = await Enrollment.find({ studentId: s.id, status: "active" }).select("batchId").lean();
      const ids = enrollments.map((e) => e.batchId);
      filter.batchId = batchId ? { $in: ids.filter((id) => String(id) === batchId) } : { $in: ids };
      filter.status = { $in: ["published", "closed"] };
      const quizzes = await Quiz.find(filter).sort({ createdAt: -1 }).lean();
      const attempts = await QuizAttempt.find({ studentId: s.id }).sort({ attemptNo: 1 }).lean();
      const attemptMap = new Map<string, any[]>();
      attempts.forEach((a: any) => {
        const k = String(a.quizId);
        attemptMap.set(k, [...(attemptMap.get(k) || []), a]);
      });
      const items = quizzes.map((q: any) => {
        const mine = attemptMap.get(String(q._id)) || [];
        const best = mine.reduce((m: any, a: any) => (!m || a.score > m.score ? a : m), null);
        const showResult = !!q.resultsPublished;
        return {
          ...studentQuiz(q),
          attemptsUsed: mine.length,
          attemptsLeft: Math.max(0, (q.maxAttempts || 1) - mine.length),
          result: showResult && best ? { score: best.score, maxScore: best.maxScore, submittedAt: best.submittedAt } : null,
        };
      });
      return ok({ items });
    }

    if (s.role === "mentor" && !hasPermission(s, "assignments.manage")) {
      const batches = await Batch.find({ mentorIds: s.id }).select("_id").lean();
      filter.batchId = { $in: batches.map((b) => b._id) };
    }
    const items = await Quiz.find(filter).sort({ createdAt: -1 }).limit(200).lean();
    return ok({ items });
  } catch (e) {
    return handleApiError(e);
  }
}

export async function POST(req: NextRequest) {
  try {
    const s = await getSession();
    if (!s) return fail("Unauthenticated", 401);
    if (s.role !== "hr" && s.role !== "mentor" && !hasPermission(s, "assignments.manage")) return fail("Forbidden", 403);
    const parsed = quizSchema.safeParse(await req.json());
    if (!parsed.success) return fail(parsed.error.issues[0]?.message || "Invalid input", 400);
    const data = parsed.data;
    if (!isValidObjectId(data.batchId)) return fail("Select a valid batch.", 400);
    await connectDB();
    const batch = await Batch.findById(data.batchId).lean();
    if (!batch) return fail("Batch not found.", 404);
    if (s.role === "mentor" && !(batch.mentorIds || []).some((id) => String(id) === s.id)) return fail("You can only create assessments for your assigned batches.", 403);
    if (data.availableFrom && data.availableUntil && new Date(data.availableUntil) <= new Date(data.availableFrom)) return fail("Availability end must be after the start.", 400);
    for (const q of data.questions) {
      if (q.type === "mcq") {
        const opts = (q.options || []).filter((o) => o.length > 0);
        if (opts.length < 2) return fail("Each multiple-choice question needs at least two options.", 400);
        if (q.correctIndex === undefined || q.correctIndex >= opts.length) return fail("Each multiple-choice question needs a valid correct option.", 400);
      } else if (!q.correctText?.trim()) return fail("Each short-answer question needs an accepted answer.", 400);
    }
    const item = await Quiz.create({
      batchId: data.batchId,
      title: data.title,
      description: data.description,
      questions: data.questions.map((q) => ({ ...q, options: q.type === "mcq" ? (q.options || []).filter((o) => o.length > 0) : [] })),
      timeLimitMinutes: data.timeLimitMinutes,
      availableFrom: data.availableFrom ? new Date(data.availableFrom) : undefined,
      availableUntil: data.availableUntil ? new Date(data.availableUntil) : undefined,
      maxAttempts: data.maxAttempts ?? 1,
      status: data.status || "draft",
      createdBy: s.id,
    });
    await audit(s, "quiz.created", "Quiz", item._id.toString(), { batchId: data.batchId, title: data.title, status: item.status });
    return ok({ item }, 201);
  } catch (e) {
    return handleApiError(e);
  }
}
