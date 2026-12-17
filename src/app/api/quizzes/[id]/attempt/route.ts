import { NextRequest } from "next/server";
import { z } from "zod";
import { isValidObjectId } from "mongoose";
import { connectDB } from "@/lib/db";
import { Quiz, QuizAttempt, Result } from "@/lib/models/Quizzes";
import { Enrollment } from "@/lib/models/Academic";
import { getSession } from "@/lib/auth/session";
import { hasPermission } from "@/lib/auth/permissions";
import { fail, ok, handleApiError } from "@/lib/api";
import { audit } from "@/lib/audit";

const submitSchema = z.object({
  answers: z.array(z.object({ questionId: z.string(), index: z.number().int().optional(), text: z.string().max(1000).optional() })).min(1).max(200),
});

/** Student submits a quiz attempt. Scoring happens only on the server. */
export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const s = await getSession();
    if (!s) return fail("Unauthenticated", 401);
    if (s.role !== "student") return fail("Only students can submit quiz attempts.", 403);
    const { id } = await params;
    if (!isValidObjectId(id)) return fail("Quiz not found", 404);
    const parsed = submitSchema.safeParse(await req.json());
    if (!parsed.success) return fail("Invalid answers.", 400);

    await connectDB();
    const quiz = await Quiz.findById(id);
    if (!quiz) return fail("Quiz not found", 404);
    if (quiz.status !== "published") return fail("This assessment is not open for attempts.", 409);
    const enrollment = await Enrollment.findOne({ studentId: s.id, batchId: quiz.batchId, status: "active" }).lean();
    if (!enrollment) return fail("Forbidden", 403);

    const now = new Date();
    if (quiz.availableFrom && now < new Date(quiz.availableFrom)) return fail("This assessment is not available yet.", 409);
    if (quiz.availableUntil && now > new Date(quiz.availableUntil)) return fail("This assessment window has closed.", 409);

    const used = await QuizAttempt.countDocuments({ quizId: quiz._id, studentId: s.id });
    if (used >= (quiz.maxAttempts || 1)) return fail("You have no attempts left for this assessment.", 409);

    const answerMap = new Map(parsed.data.answers.map((a) => [a.questionId, a]));
    let score = 0;
    let maxScore = 0;
    const normalized: { questionId?: any; index?: number; text?: string }[] = [];
    for (const q of quiz.questions as any[]) {
      const marks = Number(q.marks) || 1;
      maxScore += marks;
      const a = answerMap.get(String(q._id));
      if (!a) continue;
      if (q.type === "mcq") {
        if (typeof a.index === "number" && a.index === q.correctIndex) score += marks;
        normalized.push({ questionId: q._id, index: a.index });
      } else {
        const expected = String(q.correctText || "").trim().toLowerCase().replace(/\s+/g, " ");
        const got = String(a.text || "").trim().toLowerCase().replace(/\s+/g, " ");
        if (got && got === expected) score += marks;
        normalized.push({ questionId: q._id, text: String(a.text || "").slice(0, 1000) });
      }
    }

    const attemptNo = used + 1;
    let attempt;
    try {
      attempt = await QuizAttempt.create({ quizId: quiz._id, studentId: s.id, attemptNo, answers: normalized, score, maxScore, submittedAt: now });
    } catch (e: any) {
      if (e?.code === 11000) return fail("An attempt was just submitted. Refresh and check your attempts.", 409);
      throw e;
    }
    await Result.create({ studentId: s.id, batchId: quiz.batchId, quizId: quiz._id, score, maxScore, type: "quiz" });
    await audit(s, "quiz.attempt_submitted", "Quiz", quiz._id.toString(), { attemptNo, score, maxScore });

    // The score is revealed only when HR/mentor releases results (or the quiz is closed with release allowed).
    const released = !!quiz.resultsPublished;
    return ok(
      {
        attemptId: attempt._id.toString(),
        attemptNo,
        submitted: true,
        result: released ? { score, maxScore, submittedAt: now } : null,
        message: released ? "Attempt submitted. Your score is available." : "Attempt submitted. Your result will appear after HR or your mentor releases it.",
      },
      201
    );
  } catch (e) {
    return handleApiError(e);
  }
}

/** HR / authorised mentor views attempts and releases results. */
export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const s = await getSession();
    if (!s) return fail("Unauthenticated", 401);
    if (s.role === "student" || (s.role !== "hr" && !hasPermission(s, "grading.manage") && s.role !== "mentor")) return fail("Forbidden", 403);
    const { id } = await params;
    await connectDB();
    const quiz = await Quiz.findById(id).lean();
    if (!quiz) return fail("Quiz not found", 404);
    const attempts = await QuizAttempt.find({ quizId: id }).populate("studentId", "name email").sort({ submittedAt: -1 }).lean();
    return ok({ items: attempts, resultsPublished: !!quiz.resultsPublished });
  } catch (e) {
    return handleApiError(e);
  }
}
