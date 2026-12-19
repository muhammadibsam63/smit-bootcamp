import { NextRequest } from "next/server";
import { isValidObjectId } from "mongoose";
import { connectDB } from "@/lib/db";
import { Quiz, QuizAttempt } from "@/lib/models/Quizzes";
import { Batch } from "@/lib/models/Academic";
import { getSession } from "@/lib/auth/session";
import { hasPermission } from "@/lib/auth/permissions";
import { fail, ok, handleApiError } from "@/lib/api";
import { audit } from "@/lib/audit";
import { studentQuiz } from "@/lib/quiz-helpers";

async function loadQuiz(id: string) {
  if (!isValidObjectId(id)) return null;
  return Quiz.findById(id);
}

async function canManage(s: any, quiz: any) {
  if (s.role === "hr" || hasPermission(s, "assignments.manage")) return s.role !== "student";
  if (s.role === "mentor") {
    const batch = await Batch.findById(quiz.batchId).select("mentorIds").lean();
    return !!batch && (batch.mentorIds || []).some((m) => String(m) === s.id);
  }
  return false;
}

export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const s = await getSession();
    if (!s) return fail("Unauthenticated", 401);
    const { id } = await params;
    await connectDB();
    const quiz = await loadQuiz(id);
    if (!quiz) return fail("Quiz not found", 404);
    if (s.role !== "student") {
      if (!(await canManage(s, quiz))) return fail("Forbidden", 403);
      return ok({ item: quiz });
    }
    // Student access: only published/closed quizzes for their active batch.
    if (quiz.status === "draft") return fail("Quiz not available", 404);
    const { Enrollment } = await import("@/lib/models/Academic");
    const enrolled = await Enrollment.findOne({ studentId: s.id, batchId: quiz.batchId, status: "active" }).lean();
    if (!enrolled) return fail("Forbidden", 403);
    const attempts = await QuizAttempt.find({ quizId: quiz._id, studentId: s.id }).sort({ attemptNo: 1 }).lean();
    const best = attempts.reduce((m: any, a: any) => (!m || a.score > m.score ? a : m), null);
    return ok({
      item: studentQuiz(quiz),
      attemptsUsed: attempts.length,
      attemptsLeft: Math.max(0, (quiz.maxAttempts || 1) - attempts.length),
      result: quiz.resultsPublished && quiz.status !== "published" && best ? { score: best.score, maxScore: best.maxScore, submittedAt: best.submittedAt } : null,
    });
  } catch (e) {
    return handleApiError(e);
  }
}

export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const s = await getSession();
    if (!s) return fail("Unauthenticated", 401);
    const { id } = await params;
    await connectDB();
    const quiz = await loadQuiz(id);
    if (!quiz) return fail("Quiz not found", 404);
    if (!(await canManage(s, quiz))) return fail("Forbidden", 403);
    const body = await req.json();
    const set: Record<string, unknown> = {};
    if (body.status && ["draft", "published", "closed"].includes(body.status)) set.status = body.status;
    if (typeof body.resultsPublished === "boolean") set.resultsPublished = body.resultsPublished;
    if (typeof body.title === "string" && body.title.trim().length >= 2) set.title = body.title.trim();
    if (typeof body.description === "string") set.description = body.description.slice(0, 2000);
    if (Number.isInteger(body.maxAttempts) && body.maxAttempts >= 1 && body.maxAttempts <= 20) set.maxAttempts = body.maxAttempts;
    if (Number.isInteger(body.timeLimitMinutes) && body.timeLimitMinutes >= 1 && body.timeLimitMinutes <= 600) set.timeLimitMinutes = body.timeLimitMinutes;
    if (Object.keys(set).length === 0) return fail("No valid changes supplied.", 400);
    const updated = await Quiz.findByIdAndUpdate(id, { $set: set }, { returnDocument: "after" });
    await audit(s, "quiz.updated", "Quiz", id, { fields: Object.keys(set) });
    return ok({ item: updated });
  } catch (e) {
    return handleApiError(e);
  }
}

export async function DELETE(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const s = await getSession();
    if (!s) return fail("Unauthenticated", 401);
    const { id } = await params;
    await connectDB();
    const quiz = await loadQuiz(id);
    if (!quiz) return fail("Quiz not found", 404);
    if (!(await canManage(s, quiz))) return fail("Forbidden", 403);
    const attempts = await QuizAttempt.countDocuments({ quizId: quiz._id });
    if (attempts > 0) return fail("This quiz already has student attempts. Close it instead of deleting.", 409);
    await Quiz.deleteOne({ _id: quiz._id });
    await audit(s, "quiz.deleted", "Quiz", id, { title: quiz.title });
    return ok({ deleted: true });
  } catch (e) {
    return handleApiError(e);
  }
}
