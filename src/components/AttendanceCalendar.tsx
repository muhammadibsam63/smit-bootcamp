"use client";
import { useEffect, useMemo, useState } from "react";
import { motion, useReducedMotion } from "framer-motion";
import { ChevronLeft, ChevronRight, CalendarDays, Clock, LogIn, LogOut, Timer, Info } from "@/components/icons";
import { formatTime, durationBetween, tzDateKey } from "@/lib/attendance";

type AttItem = { _id?: string; date: string; status: string; checkInAt?: string | null; checkOutAt?: string | null; workedMinutes?: number | null };
type View = { y: number; m: number };

const WEEK = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const STATUS_STYLE: Record<string, string> = {
  present: "bg-[#16A36A] text-white hover:brightness-110",
  late: "bg-[#F5C45E] text-[#075B49] hover:brightness-105",
  absent: "bg-[#DC4545] text-white hover:brightness-110",
  excused: "bg-[#0879D5] text-white hover:brightness-110",
};

function monthLabel(y: number, m: number) {
  return new Date(y, m, 1).toLocaleDateString("en-GB", { month: "long", year: "numeric" });
}

export function AttendanceCalendar({ items, timezone = "Asia/Karachi", title = "Attendance Calendar" }: { items: AttItem[]; timezone?: string; title?: string }) {
  const reduce = useReducedMotion();
  const [todayKey, setTodayKey] = useState("");
  const [view, setView] = useState<View | null>(null);
  const [selected, setSelected] = useState<string | null>(null);

  useEffect(() => {
    const now = new Date();
    setTodayKey(tzDateKey(now, timezone));
    setView({ y: now.getFullYear(), m: now.getMonth() });
    setSelected(tzDateKey(now, timezone));
  }, [timezone]);

  const byDay = useMemo(() => {
    const map = new Map<string, AttItem>();
    items.forEach((it) => { map.set(String(it.date).slice(0, 10), it); });
    return map;
  }, [items]);

  const cells = useMemo(() => {
    if (!view) return [];
    const first = new Date(view.y, view.m, 1);
    const startPad = first.getDay();
    const daysInMonth = new Date(view.y, view.m + 1, 0).getDate();
    const out: ({ day: number; key: string; dow: number } | null)[] = [];
    for (let i = 0; i < startPad; i++) out.push(null);
    for (let d = 1; d <= daysInMonth; d++) {
      const key = `${view.y}-${String(view.m + 1).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
      out.push({ day: d, key, dow: new Date(view.y, view.m, d).getDay() });
    }
    while (out.length % 7 !== 0) out.push(null);
    return out;
  }, [view]);

  const shiftMonth = (delta: number) => {
    setView((v) => {
      if (!v) return v;
      const d = new Date(v.y, v.m + delta, 1);
      return { y: d.getFullYear(), m: d.getMonth() };
    });
  };
  const goToday = () => {
    const now = new Date();
    setView({ y: now.getFullYear(), m: now.getMonth() });
    setSelected(todayKey || tzDateKey(now, timezone));
  };

  const selectedItem = selected ? byDay.get(selected) : undefined;

  return (
    <div className="card p-5 sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <span className="icon-tile h-10 w-10 rounded-xl"><CalendarDays className="h-5 w-5" /></span>
          <div>
            <h3 className="font-display text-[16px] font-bold text-primary">{title}</h3>
            <p className="text-xs text-muted">Daily records for {timezone}</p>
          </div>
        </div>
        <div className="flex items-center gap-1.5">
          <button onClick={() => shiftMonth(-1)} aria-label="Previous month" className="rounded-xl border border-border p-2 text-muted transition hover:bg-light-blue hover:text-primary"><ChevronLeft className="h-4 w-4" /></button>
          <button onClick={goToday} className="rounded-xl border border-border px-3 py-2 text-xs font-semibold text-muted transition hover:bg-light-blue hover:text-primary">Today</button>
          <button onClick={() => shiftMonth(1)} aria-label="Next month" className="rounded-xl border border-border p-2 text-muted transition hover:bg-light-blue hover:text-primary"><ChevronRight className="h-4 w-4" /></button>
        </div>
      </div>

      {!view ? (
        <div className="mt-5 skeleton h-64" />
      ) : (
        <>
          <div className="mt-4 flex items-center justify-between">
            <p className="font-display text-base font-bold text-primary">{monthLabel(view.y, view.m)}</p>
            <div className="flex flex-wrap gap-1.5 text-[10.5px] font-semibold">
              {Object.entries({ Present: "present", Late: "late", Absent: "absent", Excused: "excused" }).map(([label, key]) => (
                <span key={key} className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 ${key === "present" ? "bg-[#16A36A]/12 text-[#08745B] dark:text-[#B9E5D5]" : key === "late" ? "bg-[#F5C45E]/20 text-[#96600F] dark:text-[#F8D488]" : key === "absent" ? "bg-[#DC4545]/12 text-[#B42323] dark:text-[#F3B4B4]" : "bg-[#0879D5]/15 text-[#065E9E] dark:text-[#BFE0F5]"}`}>
                  <span className={`h-1.5 w-1.5 rounded-full ${key === "present" ? "bg-[#16A36A]" : key === "late" ? "bg-[#F5C45E]" : key === "absent" ? "bg-[#DC4545]" : "bg-[#0879D5]"}`} />{label}
                </span>
              ))}
            </div>
          </div>

          <div className="mt-3 grid grid-cols-7 gap-1.5 text-center text-[10px] font-bold uppercase tracking-wider text-muted">
            {WEEK.map((w) => <div key={w} className="py-1">{w.slice(0, 1)}<span className="hidden sm:inline">{w.slice(1)}</span></div>)}
          </div>

          <motion.div key={`${view.y}-${view.m}`} className="mt-1 grid grid-cols-7 gap-1.5" initial={reduce ? false : { opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}>
            {cells.map((c, i) => {
              if (!c) return <div key={`b-${i}`} className="aspect-square sm:aspect-[1.15/1]" aria-hidden="true" />;
              const rec = byDay.get(c.key);
              const isToday = c.key === todayKey;
              const isFuture = !!todayKey && c.key > todayKey;
              const isSunday = c.dow === 0;
              const isSelected = selected === c.key;
              const style = rec ? STATUS_STYLE[rec.status] || "bg-light-blue text-primary" : isSunday ? "bg-light-blue/45 text-muted" : isFuture ? "bg-bg text-muted/60" : "bg-bg text-muted";
              return (
                <button
                  key={c.key} type="button" onClick={() => setSelected(c.key)}
                  aria-label={`${c.key}${rec ? `, ${rec.status}` : isSunday ? ", off day" : ", no record"}`} aria-pressed={isSelected}
                  className={`relative flex aspect-square flex-col items-center justify-center rounded-xl text-[12.5px] font-semibold transition sm:aspect-[1.15/1] sm:text-[13px] ${style} ${isSelected ? "ring-2 ring-royal ring-offset-2 ring-offset-card" : ""} ${isToday ? "font-extrabold" : ""}`}
                >
                  <span>{c.day}</span>
                  {isSunday && !rec && <span className="hidden text-[9px] font-medium opacity-70 sm:block">Off</span>}
                  {rec && <span className="hidden text-[9px] font-bold capitalize opacity-90 sm:block">{rec.status}</span>}
                  {isToday && <span className="absolute right-1 top-1 h-1.5 w-1.5 rounded-full bg-current opacity-80" aria-hidden="true" />}
                </button>
              );
            })}
          </motion.div>

          {/* Selected day detail */}
          <div className="mt-4 rounded-2xl border border-border bg-bg/60 p-4">
            {selected ? (
              selectedItem ? (
                <>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-sm font-bold text-primary">{new Date(`${selected}T00:00:00`).toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long", year: "numeric" })}</p>
                    <span className={`badge ${selectedItem.status === "present" ? "bg-[#16A36A]/12 text-[#08745B] dark:text-[#B9E5D5]" : selectedItem.status === "late" ? "bg-[#F5C45E]/20 text-[#96600F] dark:text-[#F8D488]" : selectedItem.status === "absent" ? "bg-[#DC4545]/12 text-[#B42323] dark:text-[#F3B4B4]" : "bg-[#0879D5]/15 text-[#065E9E] dark:text-[#BFE0F5]"}`}>{selectedItem.status}</span>
                  </div>
                  <div className="mt-3 grid grid-cols-3 gap-2 text-sm">
                    <div className="rounded-xl bg-card px-3 py-2.5"><p className="flex items-center gap-1 text-[10.5px] text-muted"><LogIn className="h-3 w-3" /> Check-in</p><p className="mt-0.5 font-bold tabular-nums text-primary">{formatTime(selectedItem.checkInAt, timezone)}</p></div>
                    <div className="rounded-xl bg-card px-3 py-2.5"><p className="flex items-center gap-1 text-[10.5px] text-muted"><LogOut className="h-3 w-3" /> Check-out</p><p className="mt-0.5 font-bold tabular-nums text-primary">{formatTime(selectedItem.checkOutAt, timezone)}</p></div>
                    <div className="rounded-xl bg-card px-3 py-2.5"><p className="flex items-center gap-1 text-[10.5px] text-muted"><Timer className="h-3 w-3" /> Duration</p><p className="mt-0.5 font-bold tabular-nums text-primary">{durationBetween(selectedItem.checkInAt, selectedItem.checkOutAt)}</p></div>
                  </div>
                </>
              ) : (
                <div className="flex items-center gap-2 text-sm text-muted">
                  <Info className="h-4 w-4 shrink-0 text-royal" />
                  {new Date(`${selected}T00:00:00`).toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long" })}: no attendance record.
                </div>
              )
            ) : (
              <p className="flex items-center gap-2 text-xs text-muted"><Clock className="h-3.5 w-3.5" /> Select a day to see its check-in and check-out times.</p>
            )}
          </div>
        </>
      )}
    </div>
  );
}
