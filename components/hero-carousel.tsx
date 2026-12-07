"use client";

import Image from "next/image";
import { Play, Users } from "lucide-react";
import {
  animate,
  motion,
  useMotionValue,
  useMotionValueEvent,
  useReducedMotion,
  useTransform,
  type AnimationPlaybackControls,
  type MotionValue,
} from "motion/react";
import { useCallback, useEffect, useRef, useState } from "react";
import { casinoGames, links, sports } from "@/lib/content";
import { GameTag } from "./ui";

type Slide = {
  name: string;
  sub: string;
  img: string;
  href: string;
  players?: number;
  tag?: string;
  wide?: boolean;
};

const slides: Slide[] = [
  ...casinoGames.map((g) => ({
    name: g.name,
    sub: g.provider,
    img: g.img,
    href: links.casino,
    players: g.players,
    tag: g.tag,
  })),
  ...sports.slice(0, 2).map((s) => ({
    name: s.name,
    sub: "Sports betting",
    img: s.img,
    href: links.site("hero-sports"),
    tag: "LIVE",
    wide: true,
  })),
];

const N = slides.length;

/** Signed distance of card i from the (fractional) progress, wrapped so the ring loops. */
function offsetOf(i: number, p: number) {
  let d = (((i - p) % N) + N) % N;
  if (d > N / 2) d -= N;
  return d;
}
const mod = (v: number) => ((v % N) + N) % N;
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

/** Spacing, tilt and how many cards each side stay visible, per breakpoint. */
type Layout = { spacing: number; tilt: number; visible: number };
const layoutFor = (w: number): Layout =>
  w < 640 ? { spacing: 132, tilt: 12, visible: 1.25 } : w < 1024 ? { spacing: 200, tilt: 16, visible: 1.6 } : { spacing: 260, tilt: 18, visible: 3.4 };

/** translateX for an offset: full spacing to the first neighbour, tighter further out. */
function xFor(o: number, spacing: number) {
  const a = Math.abs(o);
  const x = a <= 1 ? a * spacing : spacing + (a - 1) * spacing * 0.72;
  return Math.sign(o) * x;
}

const SPRING = { type: "spring", stiffness: 260, damping: 30 } as const;
const AUTOPLAY_MS = 4000;
const CLICK_SLOP = 6; // px of movement after which a press is a drag, never a click
const SMALL_DRAG = 30; // px; shorter, slow drags snap back

function Card({
  slide,
  index,
  progress,
  layout,
  activeIndex,
  draggedRef,
  onSelect,
}: {
  slide: Slide;
  index: number;
  progress: MotionValue<number>;
  layout: MotionValue<Layout>;
  activeIndex: number;
  draggedRef: React.RefObject<boolean>;
  onSelect: (i: number) => void;
}) {
  const offset = useTransform(() => offsetOf(index, progress.get()));
  const x = useTransform(() => xFor(offset.get(), layout.get().spacing));
  const rotateY = useTransform(() => clamp(-offset.get() * layout.get().tilt, -3 * layout.get().tilt, 3 * layout.get().tilt));
  const z = useTransform(() => -Math.abs(offset.get()) * 60);
  const scale = useTransform(() => Math.max(0.5, 1 - Math.abs(offset.get()) * 0.12));
  const opacity = useTransform(() => {
    const a = Math.abs(offset.get());
    return clamp(1 - a * 0.18, 0, 1) * clamp(layout.get().visible + 0.5 - a, 0, 1);
  });
  const zIndex = useTransform(() => 100 - Math.round(Math.abs(offset.get()) * 10));
  const glow = useTransform(() => clamp(1 - Math.abs(offset.get()), 0, 1)); // neon border + LIVE pill
  const shade = useTransform(() => Math.min(Math.abs(offset.get()) * 0.2, 0.7));
  const pointerEvents = useTransform(() => (opacity.get() < 0.05 ? "none" : "auto"));
  const tagOpacity = useTransform(() => 0.55 + glow.get() * 0.45);
  const centered = index === activeIndex;

  return (
    <div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 [transform-style:preserve-3d]">
      <motion.div style={{ x, z, rotateY, scale, opacity, zIndex, pointerEvents }} className="will-change-transform [transform-style:preserve-3d]">
        <a
          href={slide.href}
          target="_blank"
          rel="noopener noreferrer"
          draggable={false}
          aria-label={`${slide.name}${centered ? "" : " (show)"}`}
          aria-current={centered ? "true" : undefined}
          onFocus={() => !centered && onSelect(index)}
          onClick={(e) => {
            if (draggedRef.current) {
              e.preventDefault(); // a drag is never a click
              return;
            }
            if (Math.abs(offset.get()) > 0.5) {
              e.preventDefault(); // side card: bring it to the centre
              onSelect(index);
            }
          }}
          className="block rounded-[26px] focus-visible:outline-offset-4"
        >
          <div className="relative h-[260px] w-[170px] overflow-hidden rounded-[26px] border border-white/10 bg-panel shadow-[0_30px_60px_-25px_rgba(0,0,0,0.9)] sm:h-[340px] sm:w-[220px]">
            <div className="relative h-[calc(100%-56px)]">
              <Image
                src={slide.img}
                alt=""
                fill
                sizes="(min-width:640px) 220px, 170px"
                className={slide.wide ? "object-cover object-[50%_20%]" : "object-cover object-top"}
                loading={index < 2 || index === N - 1 ? "eager" : "lazy"}
                draggable={false}
              />
              {slide.tag && (
                <motion.div style={{ opacity: tagOpacity }} className="absolute left-3 top-3">
                  <GameTag tag={slide.tag} />
                </motion.div>
              )}
            </div>
            <div className="flex h-14 items-center justify-between gap-2 border-t border-white/10 bg-gradient-to-b from-panel-2 to-panel px-3 text-left">
              <div className="min-w-0">
                <p className="truncate font-display text-[13px] font-medium leading-tight">{slide.name}</p>
                <p className="truncate text-[11px] text-subtle">{slide.sub}</p>
              </div>
              {slide.players !== undefined && (
                <span className="flex shrink-0 items-center gap-1 rounded-full bg-lime/10 px-2 py-1 text-[11px] font-medium text-lime">
                  <Users className="h-3 w-3" />
                  {slide.players}
                </span>
              )}
            </div>
            {/* darkens cards away from the centre */}
            <motion.span aria-hidden style={{ opacity: shade }} className="pointer-events-none absolute inset-0 bg-black" />
            {/* neon border + glow, fades in as the card reaches the centre */}
            <motion.span
              aria-hidden
              style={{ opacity: glow }}
              className="pointer-events-none absolute inset-0 rounded-[26px] border border-pink/60 shadow-[inset_0_0_0_1px_rgba(144,247,62,0.15)]"
            />
          </div>
          <motion.span
            aria-hidden
            style={{ opacity: glow }}
            className="pointer-events-none absolute inset-0 -z-10 rounded-[26px] shadow-[0_40px_80px_-20px_rgba(0,0,0,0.9),0_0_0_6px_rgba(144,247,62,0.12)]"
          />
        </a>
      </motion.div>
    </div>
  );
}

/**
 * 3D coverflow driven by one continuous `progress` (e.g. 3.42). Drag/swipe follows the pointer 1:1,
 * release adds flick momentum and springs to the nearest card. No React re-render while dragging;
 * state changes only when the centred card changes.
 */
export function HeroCarousel() {
  const reduce = !!useReducedMotion();
  const progress = useMotionValue(0);
  const layout = useMotionValue<Layout>(layoutFor(1280));
  const [active, setActive] = useState(0);
  const track = useRef<HTMLDivElement>(null);
  const anim = useRef<AnimationPlaybackControls | null>(null);
  const target = useRef(0);
  const dragged = useRef(false);
  const pause = useRef({ hover: false, focus: false, drag: false });
  const drag = useRef<null | { id: number; x0: number; p0: number; samples: { t: number; x: number }[]; captured: boolean }>(null);
  const wheelTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  useEffect(() => {
    const fit = () => layout.set(layoutFor(window.innerWidth));
    fit();
    window.addEventListener("resize", fit);
    return () => window.removeEventListener("resize", fit);
  }, [layout]);

  useMotionValueEvent(progress, "change", (p) => {
    const i = mod(Math.round(p));
    setActive((a) => (a === i ? a : i));
  });

  const snapTo = useCallback(
    (t: number, velocity = 0) => {
      target.current = t;
      anim.current?.stop();
      if (reduce) {
        progress.set(t);
        return;
      }
      anim.current = animate(progress, t, { ...SPRING, velocity });
    },
    [progress, reduce],
  );

  const step = useCallback((dir: number) => snapTo(Math.round(target.current) + dir), [snapTo]);

  /** Shortest way round the ring to card i. */
  const select = useCallback(
    (i: number) => {
      const base = Math.round(progress.get());
      snapTo(base + Math.round(offsetOf(i, base)));
    },
    [progress, snapTo],
  );

  // autoplay: every 4s, paused on hover/drag/focus/hidden tab, off with reduced motion
  useEffect(() => {
    if (reduce) return;
    const t = setInterval(() => {
      const p = pause.current;
      if (p.hover || p.focus || p.drag || document.hidden) return;
      step(1);
    }, AUTOPLAY_MS);
    return () => clearInterval(t);
  }, [reduce, step]);

  // horizontal trackpad scroll moves the ring; vertical scroll is left to the page
  useEffect(() => {
    const el = track.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      if (Math.abs(e.deltaX) <= Math.abs(e.deltaY)) return;
      e.preventDefault();
      e.stopPropagation(); // keep Lenis out of it
      anim.current?.stop();
      const px = e.deltaX * (e.deltaMode === 1 ? 16 : 1);
      const p = progress.get() + px / layout.get().spacing;
      progress.set(p);
      target.current = p;
      clearTimeout(wheelTimer.current);
      wheelTimer.current = setTimeout(() => snapTo(Math.round(progress.get())), 120);
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  }, [progress, layout, snapTo]);

  // ---- pointer drag (mouse, touch, pen)
  const onPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerType === "mouse" && e.button !== 0) return;
    anim.current?.stop(); // catch a moving ring exactly where it is: no jump
    dragged.current = false;
    drag.current = { id: e.pointerId, x0: e.clientX, p0: progress.get(), samples: [{ t: e.timeStamp, x: e.clientX }], captured: false };
    pause.current.drag = true;
  };
  const onPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const d = drag.current;
    if (!d || d.id !== e.pointerId) return;
    const dx = e.clientX - d.x0;
    if (!d.captured) {
      if (Math.abs(dx) <= CLICK_SLOP) return;
      // capture only once it's a real drag, so plain clicks still reach the card link
      d.captured = true;
      dragged.current = true;
      e.currentTarget.setPointerCapture(e.pointerId);
    }
    progress.set(d.p0 - dx / layout.get().spacing);
    d.samples.push({ t: e.timeStamp, x: e.clientX });
    if (d.samples.length > 5) d.samples.shift();
  };
  const onPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    const d = drag.current;
    if (!d || d.id !== e.pointerId) return;
    drag.current = null;
    pause.current.drag = false;
    if (!d.captured) {
      // no movement: if a spring was interrupted, finish it
      if (Math.abs(progress.get() - Math.round(progress.get())) > 0.001) snapTo(Math.round(progress.get()));
      return;
    }
    const spacing = layout.get().spacing;
    const first = d.samples[0];
    const last = d.samples[d.samples.length - 1];
    const vPx = e.timeStamp - last.t > 80 ? 0 : ((last.x - first.x) / Math.max(1, last.t - first.t)) * 1000; // px/s; 0 if held still
    const v = -vPx / spacing; // cards/s
    const dx = e.clientX - d.x0;
    let t: number;
    if (Math.abs(dx) < SMALL_DRAG && Math.abs(vPx) < 400) t = Math.round(d.p0);
    else t = Math.round(clamp(progress.get() + v * 0.28, d.p0 - 3, d.p0 + 3));
    snapTo(t, v);
    // the click that follows this pointerup must not open a game
    setTimeout(() => (dragged.current = false), 0);
  };

  const current = slides[active];

  return (
    <div
      className="relative z-10 mx-auto mt-8 max-w-7xl select-none px-5 sm:mt-10"
      role="region"
      aria-roledescription="carousel"
      aria-label="Featured games"
      tabIndex={0}
      onPointerEnter={(e) => e.pointerType === "mouse" && (pause.current.hover = true)}
      onPointerLeave={() => (pause.current.hover = false)}
      onFocus={() => (pause.current.focus = true)}
      onBlur={(e) => !e.currentTarget.contains(e.relatedTarget) && (pause.current.focus = false)}
      onKeyDown={(e) => {
        if (e.key === "ArrowRight") {
          e.preventDefault();
          step(1);
        } else if (e.key === "ArrowLeft") {
          e.preventDefault();
          step(-1);
        }
      }}
    >
      <p className="sr-only" aria-live="polite" aria-atomic="true">
        {current.name}, {active + 1} of {N}
      </p>

      {/* glow under the active card */}
      <div aria-hidden className="absolute left-1/2 top-1/2 h-[380px] w-[380px] -translate-x-1/2 -translate-y-1/2 rounded-full bg-[radial-gradient(circle,rgba(144,247,62,0.35),transparent_65%)] blur-2xl" />

      <div
        ref={track}
        className="relative h-[330px] cursor-grab touch-pan-y [perspective:1400px] [transform-style:preserve-3d] active:cursor-grabbing sm:h-[420px]"
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
        onDragStart={(e) => e.preventDefault()}
      >
        {slides.map((s, i) => (
          <Card key={s.name} slide={s} index={i} progress={progress} layout={layout} activeIndex={active} draggedRef={dragged} onSelect={select} />
        ))}
      </div>

      {/* play the centred game */}
      <div className="relative z-30 mt-4 flex items-center justify-center sm:mt-2">
        <a
          href={current.href}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex h-11 min-w-[200px] items-center justify-center gap-2 rounded-full border border-pink/40 bg-pink/10 px-5 font-display text-xs font-medium text-pink-soft transition hover:bg-pink/20"
        >
          <Play className="h-3.5 w-3.5 fill-current" />
          Play {current.name}
        </a>
      </div>

      <div className="mt-4 flex justify-center gap-1.5" aria-hidden>
        {slides.map((s, i) => (
          <span
            key={s.name}
            className={`h-1.5 rounded-full transition-all duration-500 ${i === active ? "w-6 bg-pink" : "w-1.5 bg-white/20"}`}
          />
        ))}
      </div>
    </div>
  );
}

/** Short section directly under the hero that hosts the carousel. */
export function FeaturedGames() {
  return (
    <section aria-labelledby="featured-title" className="relative overflow-x-clip py-16 sm:py-20">
      <p
        id="featured-title"
        className="text-center font-display text-[11px] font-medium tracking-normal text-muted"
      >
        Featured games
      </p>
      <HeroCarousel />
    </section>
  );
}
