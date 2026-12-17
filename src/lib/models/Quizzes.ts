import mongoose, { Schema, Document, Model } from "mongoose";

export interface IQuizQuestion {
  _id?: mongoose.Types.ObjectId;
  type: "mcq" | "short";
  prompt: string;
  options?: string[];
  correctIndex?: number;
  correctText?: string;
  marks: number;
}

export interface IQuiz extends Document {
  batchId: mongoose.Types.ObjectId;
  title: string;
  description?: string;
  questions: IQuizQuestion[];
  timeLimitMinutes?: number;
  availableFrom?: Date;
  availableUntil?: Date;
  maxAttempts: number;
  resultsPublished: boolean;
  status: "draft" | "published" | "closed";
  createdBy: mongoose.Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

const QuestionSchema = new Schema<IQuizQuestion>(
  {
    type: { type: String, enum: ["mcq", "short"], default: "mcq" },
    prompt: { type: String, required: true },
    options: { type: [String], default: [] },
    correctIndex: Number,
    correctText: String,
    marks: { type: Number, default: 1, min: 0 },
  },
  { _id: true }
);

const QuizSchema = new Schema<IQuiz>(
  {
    batchId: { type: Schema.Types.ObjectId, ref: "Batch", required: true, index: true },
    title: { type: String, required: true, trim: true },
    description: String,
    questions: { type: [QuestionSchema], default: [] },
    timeLimitMinutes: { type: Number, min: 1, max: 600 },
    availableFrom: Date,
    availableUntil: Date,
    maxAttempts: { type: Number, default: 1, min: 1, max: 20 },
    resultsPublished: { type: Boolean, default: false },
    status: { type: String, enum: ["draft", "published", "closed"], default: "draft", index: true },
    createdBy: { type: Schema.Types.ObjectId, ref: "User", required: true },
  },
  { timestamps: true }
);
QuizSchema.index({ batchId: 1, status: 1 });
export const Quiz: Model<IQuiz> = mongoose.models.Quiz || mongoose.model<IQuiz>("Quiz", QuizSchema);

export interface IQuizAttempt extends Document {
  quizId: mongoose.Types.ObjectId;
  studentId: mongoose.Types.ObjectId;
  attemptNo: number;
  answers: { questionId?: mongoose.Types.ObjectId; index?: number; text?: string }[];
  score: number;
  maxScore: number;
  submittedAt: Date;
  createdAt: Date;
  updatedAt: Date;
}
const QuizAttemptSchema = new Schema<IQuizAttempt>(
  {
    quizId: { type: Schema.Types.ObjectId, ref: "Quiz", required: true, index: true },
    studentId: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
    attemptNo: { type: Number, default: 1 },
    answers: [{ questionId: Schema.Types.ObjectId, index: Number, text: String }],
    score: { type: Number, required: true },
    maxScore: { type: Number, required: true },
    submittedAt: { type: Date, default: Date.now },
  },
  { timestamps: true }
);
QuizAttemptSchema.index({ quizId: 1, studentId: 1, attemptNo: 1 }, { unique: true });
export const QuizAttempt: Model<IQuizAttempt> =
  mongoose.models.QuizAttempt || mongoose.model<IQuizAttempt>("QuizAttempt", QuizAttemptSchema);

export interface IResult extends Document {
  studentId: mongoose.Types.ObjectId;
  batchId: mongoose.Types.ObjectId;
  quizId?: mongoose.Types.ObjectId;
  assignmentId?: mongoose.Types.ObjectId;
  score: number;
  maxScore: number;
  type: "quiz" | "exam" | "assignment" | "project";
  gradedBy?: mongoose.Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}
const ResultSchema = new Schema<IResult>(
  {
    studentId: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
    batchId: { type: Schema.Types.ObjectId, ref: "Batch", required: true, index: true },
    quizId: { type: Schema.Types.ObjectId, ref: "Quiz" },
    assignmentId: { type: Schema.Types.ObjectId, ref: "Assignment" },
    score: { type: Number, required: true },
    maxScore: { type: Number, required: true },
    type: { type: String, enum: ["quiz", "exam", "assignment", "project"], required: true },
    gradedBy: { type: Schema.Types.ObjectId, ref: "User" },
  },
  { timestamps: true }
);
export const Result: Model<IResult> = mongoose.models.Result || mongoose.model<IResult>("Result", ResultSchema);
