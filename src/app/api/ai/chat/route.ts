import { NextRequest } from "next/server";
import { connectDB, isDBConfigured } from "@/lib/db";
import { Bootcamp, Batch } from "@/lib/models/Academic";
import { Project, Certificate } from "@/lib/models/ProjectsCertificates";
import { User } from "@/lib/models/User";
import { ok, fail } from "@/lib/api";
import { clientIp, consumeRateLimit } from "@/lib/rate-limit";
import { answerChat, chatRequestSchema, EMPTY_CONTEXT, type SiteContext } from "@/lib/ai-chat";

/**
 * Public AI assistant. Anyone can ask; answers are grounded in live site data
 * via OpenRouter (OPENROUTER_API_KEY) or Groq (GROQ_API_KEY) when set,
 * with a grounded fallback otherwise.
 * The key never leaves the server and user messages are never logged.
 */

/** Free AI models can take ~25s; allow the full function window. */
export const maxDuration = 60;

let contextCache: { at: number; ctx: SiteContext } | null = null;
const CONTEXT_TTL_MS = 5 * 60_000;

async function loadSiteContext(): Promise<SiteContext> {
  if (contextCache && Date.now() - contextCache.at < CONTEXT_TTL_MS) return contextCache.ctx;
  if (!isDBConfigured()) return EMPTY_CONTEXT;
  try {
    await connectDB();
    const [bootcamps, batches, projects, mentors, students, certificates] = await Promise.all([
      Bootcamp.find({ status: "published" })
        .select("name tagline durationWeeks topics technologies eligibility")
        .limit(12)
        .lean(),
      Batch.find({ status: "active" }).select("name schedule shift").limit(8).lean(),
      Project.find({ status: "completed" }).select("title").sort({ createdAt: -1 }).limit(10).lean(),
      User.countDocuments({ role: "mentor", status: "active" }),
      User.countDocuments({ role: "student", status: "active" }),
      Certificate.countDocuments({ revoked: false }),
    ]);
    const ctx: SiteContext = {
      bootcamps: bootcamps.map((b) => ({
        name: b.name,
        tagline: b.tagline,
        durationWeeks: b.durationWeeks,
        topics: b.topics,
        technologies: b.technologies,
        eligibility: b.eligibility,
      })),
      batches: batches.map((b) => ({ name: b.name, schedule: b.schedule, shift: b.shift })),
      stats: {
        bootcamps: bootcamps.length,
        mentors,
        students,
        batches: batches.length,
        projects: projects.length,
        certificates,
      },
      projects: projects.map((p) => p.title),
    };
    contextCache = { at: Date.now(), ctx };
    return ctx;
  } catch {
    return EMPTY_CONTEXT;
  }
}

export async function POST(req: NextRequest) {
  const rl = consumeRateLimit(`ai-chat:${clientIp(req)}`, 20, 5 * 60_000);
  if (!rl.allowed) {
    return fail(`Too many questions. Please try again in ${rl.retryAfterSeconds} seconds.`, 429);
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return fail("Invalid request", 400);
  }
  const parsed = chatRequestSchema.safeParse(body);
  if (!parsed.success) return fail(parsed.error.issues[0]?.message || "Invalid input", 400);

  const context = await loadSiteContext();
  const { reply, fallback } = await answerChat({
    message: parsed.data.message,
    history: parsed.data.history,
    context,
    openRouterApiKey: process.env.OPENROUTER_API_KEY,
    openRouterModel: process.env.OPENROUTER_MODEL,
    groqApiKey: process.env.GROQ_API_KEY,
    groqModel: process.env.GROQ_MODEL,
  });
  return ok({ reply, fallback });
}
