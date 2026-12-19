"use client";

import { useEffect, useRef, useState } from "react";
import { MessageCircle, Send, Sparkles, X, RotateCcw } from "lucide-react";

type Msg = { role: "user" | "assistant"; content: string };

const SUGGESTIONS = [
  "Admission kese lun?",
  "Bootcamps konsay hain?",
  "Fees kitni hai?",
  "Timings kya hain?",
];

const WELCOME: Msg = {
  role: "assistant",
  content:
    "Assalam-o-Alaikum! Main SMIT BOOTCAMP ka AI assistant hun. Admission, bootcamps, fees ya timings ke baray mein kuch bhi poochein.",
};

export function AiChatWidget() {
  const [open, setOpen] = useState(false);
  const [messages, setMessages] = useState<Msg[]>([WELCOME]);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const lastQuestion = useRef<string>("");
  const scrollRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: "smooth" });
  }, [messages, busy, open]);

  useEffect(() => {
    if (open) inputRef.current?.focus();
  }, [open]);

  async function ask(question: string) {
    const q = question.trim();
    if (!q || busy) return;
    lastQuestion.current = q;
    setError(null);
    setInput("");
    const history = messages.slice(-10);
    setMessages((prev) => [...prev, { role: "user", content: q }]);
    setBusy(true);
    try {
      const res = await fetch("/api/ai/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message: q, history }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok || !data?.success) {
        throw new Error(data?.error || "Jawab nahi mil saka. Dobara try karein.");
      }
      setMessages((prev) => [...prev, { role: "assistant", content: data.data.reply }]);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Jawab nahi mil saka. Dobara try karein.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="fixed bottom-4 right-4 z-50 sm:bottom-6 sm:right-6">
      {open && (
        <section
          aria-label="SMIT BOOTCAMP AI assistant"
          className="mb-3 flex h-[min(34rem,calc(100dvh-7rem))] w-[min(24rem,calc(100vw-2rem))] flex-col overflow-hidden rounded-3xl border border-border bg-card shadow-2xl motion-safe:animate-[chat-in_.25s_ease-out]"
        >
          <header className="flex items-center gap-3 bg-gradient-to-r from-primary to-royal px-4 py-3 text-white">
            <span className="flex h-9 w-9 items-center justify-center rounded-full bg-white/15">
              <Sparkles className="h-5 w-5" aria-hidden />
            </span>
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-bold">SMIT AI Assistant</p>
              <p className="text-xs text-white/80">Koi bhi sawal poochein</p>
            </div>
            <button
              type="button"
              onClick={() => setOpen(false)}
              aria-label="Chat band karein"
              className="rounded-full p-1.5 transition hover:bg-white/15 focus:outline-none focus-visible:ring-2 focus-visible:ring-white"
            >
              <X className="h-5 w-5" aria-hidden />
            </button>
          </header>

          <div ref={scrollRef} className="flex-1 space-y-3 overflow-y-auto px-4 py-4" aria-live="polite">
            {messages.map((m, i) => (
              <div key={i} className={m.role === "user" ? "flex justify-end" : "flex justify-start"}>
                <p
                  className={
                    m.role === "user"
                      ? "max-w-[85%] whitespace-pre-wrap rounded-2xl rounded-br-md bg-royal px-3.5 py-2.5 text-sm leading-relaxed text-white"
                      : "max-w-[85%] whitespace-pre-wrap rounded-2xl rounded-bl-md bg-light-blue px-3.5 py-2.5 text-sm leading-relaxed text-primary"
                  }
                >
                  {m.content}
                </p>
              </div>
            ))}
            {busy && (
              <div className="flex justify-start" aria-label="Jawab likha ja raha hai">
                <p className="flex gap-1 rounded-2xl rounded-bl-md bg-light-blue px-4 py-3">
                  {[0, 1, 2].map((d) => (
                    <span
                      key={d}
                      className="h-2 w-2 rounded-full bg-royal motion-safe:animate-bounce"
                      style={{ animationDelay: `${d * 0.15}s` }}
                    />
                  ))}
                </p>
              </div>
            )}
            {error && (
              <div className="rounded-2xl border border-danger/30 bg-danger/5 px-3.5 py-2.5 text-sm text-danger">
                <p>{error}</p>
                <button
                  type="button"
                  onClick={() => ask(lastQuestion.current)}
                  className="mt-1.5 inline-flex items-center gap-1 font-semibold underline underline-offset-2"
                >
                  <RotateCcw className="h-3.5 w-3.5" aria-hidden /> Dobara try karein
                </button>
              </div>
            )}
            {messages.length <= 1 && !busy && (
              <div className="flex flex-wrap gap-2 pt-1">
                {SUGGESTIONS.map((s) => (
                  <button
                    key={s}
                    type="button"
                    onClick={() => ask(s)}
                    className="rounded-full border border-royal/30 bg-card px-3 py-1.5 text-xs font-semibold text-royal transition hover:bg-light-blue focus:outline-none focus-visible:ring-2 focus-visible:ring-royal"
                  >
                    {s}
                  </button>
                ))}
              </div>
            )}
          </div>

          <form
            className="flex items-center gap-2 border-t border-border px-3 py-3"
            onSubmit={(e) => {
              e.preventDefault();
              ask(input);
            }}
          >
            <label htmlFor="ai-chat-input" className="sr-only">
              Apna sawal likhein
            </label>
            <input
              id="ai-chat-input"
              ref={inputRef}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              maxLength={1000}
              placeholder="Apna sawal likhein…"
              className="min-w-0 flex-1 rounded-full border border-border bg-bg px-4 py-2.5 text-sm text-primary outline-none transition placeholder:text-muted focus:border-royal focus:ring-2 focus:ring-royal/25"
            />
            <button
              type="submit"
              disabled={busy || !input.trim()}
              aria-label="Sawal bhejein"
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-royal text-white transition hover:bg-royal-dark disabled:cursor-not-allowed disabled:opacity-40 focus:outline-none focus-visible:ring-2 focus-visible:ring-royal"
            >
              <Send className="h-4.5 w-4.5" aria-hidden />
            </button>
          </form>
        </section>
      )}

      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        aria-label={open ? "AI chat band karein" : "AI assistant se sawal poochein"}
        className="ml-auto flex items-center gap-2 rounded-full bg-gradient-to-r from-primary to-royal py-3 pl-4 pr-5 text-sm font-bold text-white shadow-xl transition hover:shadow-2xl focus:outline-none focus-visible:ring-2 focus-visible:ring-royal focus-visible:ring-offset-2 motion-safe:hover:-translate-y-0.5"
      >
        {open ? <X className="h-5 w-5" aria-hidden /> : <MessageCircle className="h-5 w-5" aria-hidden />}
        {open ? "Band karein" : "AI se poochein"}
      </button>

      <style>{`@keyframes chat-in { from { opacity: 0; transform: translateY(12px) scale(.98); } to { opacity: 1; transform: none; } }`}</style>
    </div>
  );
}
