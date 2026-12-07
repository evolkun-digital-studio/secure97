"use client";

import { animate, motion, useInView, useReducedMotion } from "motion/react";
import { useEffect, useRef, type ReactNode } from "react";

export function Reveal({
  children,
  delay = 0,
  y = 24,
  className,
}: {
  children: ReactNode;
  delay?: number;
  y?: number;
  className?: string;
}) {
  const reduce = useReducedMotion();
  return (
    <motion.div
      className={className}
      initial={reduce ? false : { opacity: 0, y }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, margin: "-80px" }}
      transition={{ duration: 0.8, delay, ease: [0.22, 1, 0.36, 1] }}
    >
      {children}
    </motion.div>
  );
}

export function SectionTitle({
  eyebrow,
  children,
  className = "",
  eyebrowClassName = "",
}: {
  eyebrow?: string;
  children: ReactNode;
  className?: string;
  eyebrowClassName?: string;
}) {
  return (
    <div className={className}>
      {eyebrow && (
        <p className={`font-display text-xs font-medium uppercase tracking-[0.2em] text-lime ${eyebrowClassName}`}>
          {eyebrow}
        </p>
      )}
      <h2 className="text-chrome mt-3 font-display text-3xl font-medium leading-[1.1] tracking-[-0.02em] sm:text-4xl lg:text-[44px]">
        {children}
      </h2>
    </div>
  );
}

/** Counts up from 0 once the number scrolls into view. */
export function CountUp({ to, duration = 1.6 }: { to: number; duration?: number }) {
  const ref = useRef<HTMLSpanElement>(null);
  const inView = useInView(ref, { once: true, margin: "-60px" });
  const reduce = useReducedMotion();
  useEffect(() => {
    const el = ref.current;
    if (!el || !inView) return;
    if (reduce) {
      el.textContent = to.toLocaleString("en-US");
      return;
    }
    const controls = animate(0, to, {
      duration,
      ease: [0.22, 1, 0.36, 1],
      onUpdate: (v) => (el.textContent = Math.round(v).toLocaleString("en-US")),
    });
    return () => controls.stop();
  }, [inView, to, duration, reduce]);
  return (
    <span ref={ref} className="tabular-nums">
      0
    </span>
  );
}

/** Centered section heading used across the landing page. */
export function SectionHeading({ eyebrow, title, id, sub }: { eyebrow?: string; title: ReactNode; id?: string; sub?: string }) {
  return (
    <Reveal className="mx-auto max-w-2xl text-center">
      {eyebrow && <p className="text-xs font-medium uppercase tracking-[0.22em] text-lime">{eyebrow}</p>}
      <h2 id={id} className="mt-3 text-[clamp(28px,4vw,44px)] font-medium leading-[1.1] tracking-[-0.025em] text-white">
        {title}
      </h2>
      {sub && <p className="mt-4 text-[15px] leading-relaxed text-muted sm:text-base">{sub}</p>}
    </Reveal>
  );
}

/** Lime pill CTA used across the page ("Get bonus"). */
export function PillButton({
  href,
  children,
  className = "",
  external = true,
}: {
  href: string;
  children: ReactNode;
  className?: string;
  external?: boolean;
}) {
  return (
    <a
      href={href}
      {...(external ? { target: "_blank", rel: "noopener noreferrer" } : {})}
      className={`inline-flex h-[52px] min-w-[200px] items-center justify-center rounded-full bg-lime px-8 text-sm font-medium uppercase tracking-[0.08em] text-ink shadow-[0_14px_40px_-14px_rgba(144,247,62,0.8)] transition hover:-translate-y-0.5 hover:bg-[#a6ff5c] ${className}`}
    >
      {children}
    </a>
  );
}

/** Deep-jungle background: layered green glows, vignette and soft sparkles. */
export function JungleBackdrop() {
  const sparkles = [
    [12, 22], [28, 64], [46, 14], [58, 48], [74, 26], [86, 58], [92, 12], [38, 82], [66, 76], [8, 70],
  ];
  return (
    <div aria-hidden className="absolute inset-0 -z-10 overflow-hidden">
      <div className="absolute inset-0 bg-[radial-gradient(ellipse_70%_60%_at_70%_35%,#1d4a26_0%,transparent_70%),radial-gradient(ellipse_50%_50%_at_10%_80%,#163a1d_0%,transparent_70%),radial-gradient(ellipse_60%_40%_at_50%_100%,#0f2a14_0%,transparent_70%),linear-gradient(180deg,#0b140c_0%,#080a07_100%)]" />
      {/* faint foliage texture */}
      <div className="absolute inset-0 opacity-[0.07] [background-image:radial-gradient(ellipse_at_center,#90f73e_0.5px,transparent_1.5px)] [background-size:34px_28px] [mask-image:radial-gradient(ellipse_at_70%_40%,#000_10%,transparent_65%)]" />
      {sparkles.map(([x, y], i) => (
        <span
          key={i}
          className="absolute h-1 w-1 animate-pulse rounded-full bg-[#ffe9a8] shadow-[0_0_10px_3px_rgba(255,220,130,0.55)]"
          style={{ left: `${x}%`, top: `${y}%`, animationDelay: `${(i % 5) * 0.6}s`, animationDuration: `${2.4 + (i % 3)}s` }}
        />
      ))}
      <div className="absolute inset-x-0 bottom-0 h-40 bg-gradient-to-b from-transparent to-ink" />
    </div>
  );
}

const tagStyles: Record<string, string> = {
  NEW: "bg-lime text-[#08210a]",
  HOT: "bg-orange text-[#2a0c00]",
  EXCLUSIVE: "bg-cyan text-[#03252a]",
  LIVE: "bg-pink text-ink",
};

export function GameTag({ tag }: { tag: string }) {
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 font-display text-[10px] font-medium tracking-wider ${tagStyles[tag]}`}
    >
      {tag === "LIVE" && <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-white" />}
      {tag}
    </span>
  );
}
