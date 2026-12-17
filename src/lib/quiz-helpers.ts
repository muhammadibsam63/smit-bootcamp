/** Current timestamp (kept outside components so render stays pure). */
export function nowMs(): number {
  return Date.now();
}

/** Removes answer keys before a quiz is sent to a student. */
export function studentQuiz(quiz: any) {
  return {
    _id: quiz._id,
    batchId: quiz.batchId,
    title: quiz.title,
    description: quiz.description,
    timeLimitMinutes: quiz.timeLimitMinutes,
    availableFrom: quiz.availableFrom,
    availableUntil: quiz.availableUntil,
    maxAttempts: quiz.maxAttempts,
    resultsPublished: quiz.resultsPublished,
    status: quiz.status,
    questions: (quiz.questions || []).map((q: any) => ({
      _id: q._id,
      type: q.type,
      prompt: q.prompt,
      options: q.type === "mcq" ? q.options || [] : [],
      marks: q.marks,
    })),
  };
}
