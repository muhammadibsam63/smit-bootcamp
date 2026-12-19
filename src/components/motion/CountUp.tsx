"use client";
import { useEffect, useRef, useState } from "react";
import { useInView, useReducedMotion } from "framer-motion";

/**
 * Animates a real number from 0 to `value` when it scrolls into view.
 *
 * The display starts at the real target (not 0) so server-rendered/copied
 * text and any IntersectionObserver miss still show the true count instead
 * of a misleading 0. The count-up animation runs once in view, and a timed
 * fallback guarantees the target is shown even if the observer never fires.
 */
export function CountUp({ value, suffix = "", prefix = "", duration = 1300, className }: { value: number; suffix?: string; prefix?: string; duration?: number; className?: string }) {
  const ref = useRef<HTMLSpanElement>(null);
  const inView = useInView(ref, { once: true, margin: "-40px" });
  const reduce = useReducedMotion();
  const target = Number.isFinite(value) ? value : 0;
  const [display, setDisplay] = useState(target);
  const animatedRef = useRef(false);
  const doneRef = useRef(false);

  // Keep the real number visible until the animation actually starts, and
  // follow later value changes (e.g. stats loaded async) once animated.
  useEffect(() => {
    if (!animatedRef.current || doneRef.current || reduce) setDisplay(target);
  }, [target, reduce]);

  // Timed fallback: if the observer never fires, show the real target.
  useEffect(() => {
    if (inView) return;
    const t = setTimeout(() => {
      if (!animatedRef.current) setDisplay(target);
    }, 2500);
    return () => clearTimeout(t);
  }, [inView, target]);

  useEffect(() => {
    if (!inView || animatedRef.current) return;
    animatedRef.current = true;
    if (reduce || target === 0) { doneRef.current = true; setDisplay(target); return; }
    let raf = 0;
    const start = performance.now();
    const tick = (now: number) => {
      const t = Math.min(1, (now - start) / duration);
      const eased = 1 - Math.pow(1 - t, 3);
      setDisplay(Math.round(target * eased));
      if (t < 1) raf = requestAnimationFrame(tick);
      else { doneRef.current = true; setDisplay(target); }
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [inView, reduce, target, duration]);

  return <span ref={ref} className={className}>{prefix}{display.toLocaleString()}{suffix}</span>;
}
