"use client";

import { AnimatePresence, animate, motion, useMotionValue, useReducedMotion, type AnimationPlaybackControls } from "motion/react";
import { useEffect, useRef, useState } from "react";

const SEG = 10;
const C = 250;
const prizes = ["200% bonus", "50 FS", "$300", "100 FS", "$500", "Gift", "$750", "25 FS", "$2,000", "200 FS"];

const n = (v: number) => v.toFixed(3).replace(/\.?0+$/, "");
const polar = (r: number, deg: number) => {
  const a = ((deg - 90) * Math.PI) / 180;
  return [C + r * Math.cos(a), C + r * Math.sin(a)] as const;
};

function segPath(i: number, r: number) {
  const step = 360 / SEG;
  const [x0, y0] = polar(r, i * step);
  const [x1, y1] = polar(r, (i + 1) * step);
  return `M${C} ${C} L${n(x0)} ${n(y0)} A${r} ${r} 0 0 1 ${n(x1)} ${n(y1)}Z`;
}

function DollarIcon() {
  return (
    <g>
      <circle r="22" fill="none" stroke="#b8955a" strokeOpacity=".55" strokeWidth="3" />
      <text y="2" textAnchor="middle" dominantBaseline="central" fontSize="30" fontWeight="600" fill="#b8955a" fillOpacity=".75" fontFamily="Inter, sans-serif">
        $
      </text>
    </g>
  );
}

function GiftIcon() {
  return (
    <g fill="#b8955a" fillOpacity=".7">
      <rect x="-20" y="-6" width="40" height="26" rx="3" />
      <rect x="-23" y="-14" width="46" height="10" rx="2" />
      <rect x="-3" y="-14" width="6" height="34" fill="#e9d3a1" />
      <path d="M0 -14 C -14 -30, -24 -18, -6 -14Z M0 -14 C 14 -30, 24 -18, 6 -14Z" />
    </g>
  );
}

function WheelFace() {
  const step = 360 / SEG;
  return (
    <svg viewBox="0 0 500 500" className="h-full w-full" aria-hidden>
      <defs>
        <linearGradient id="bw-gold" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#fff1c2" />
          <stop offset=".28" stopColor="#d9a441" />
          <stop offset=".55" stopColor="#7a4d10" />
          <stop offset=".8" stopColor="#efc565" />
          <stop offset="1" stopColor="#8f5d12" />
        </linearGradient>
        <linearGradient id="bw-teal" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#2d8d93" />
          <stop offset="1" stopColor="#13525a" />
        </linearGradient>
        <radialGradient id="bw-face" cx=".5" cy=".5" r=".5">
          <stop offset=".55" stopColor="#000" stopOpacity="0" />
          <stop offset="1" stopColor="#000" stopOpacity=".28" />
        </radialGradient>
      </defs>

      {/* outer gold rim + teal ornament ring */}
      <circle cx={C} cy={C} r="248" fill="url(#bw-gold)" />
      <circle cx={C} cy={C} r="236" fill="url(#bw-teal)" />
      {Array.from({ length: 20 }, (_, i) => {
        const [x, y] = polar(222, i * 18 + 9);
        return (
          <g key={i} transform={`translate(${n(x)} ${n(y)}) rotate(${i * 18 + 9})`}>
            <rect x="-14" y="-7" width="28" height="14" rx="3" fill="#0e3d44" stroke="#d9a441" strokeOpacity=".7" />
            <rect x="-8" y="-3" width="16" height="6" rx="2" fill="#3fb3b8" opacity=".5" />
          </g>
        );
      })}
      {Array.from({ length: 20 }, (_, i) => {
        const [x, y] = polar(222, i * 18);
        return <circle key={`s${i}`} cx={n(x)} cy={n(y)} r="4.5" fill="url(#bw-gold)" />;
      })}
      <circle cx={C} cy={C} r="206" fill="url(#bw-gold)" />

      {/* segments */}
      {Array.from({ length: SEG }, (_, i) => (
        <path key={i} d={segPath(i, 200)} fill={i % 2 ? "#e3c995" : "#efdcb0"} stroke="#c9a563" strokeOpacity=".6" />
      ))}
      {Array.from({ length: SEG }, (_, i) => {
        const [x, y] = polar(140, i * step + step / 2);
        return (
          <g key={`i${i}`} transform={`translate(${n(x)} ${n(y)}) rotate(${n(i * step + step / 2)})`}>
            {i % 2 ? <GiftIcon /> : <DollarIcon />}
          </g>
        );
      })}
      <circle cx={C} cy={C} r="200" fill="url(#bw-face)" />

      {/* hub */}
      <circle cx={C} cy={C} r="58" fill="url(#bw-gold)" />
      <circle cx={C} cy={C} r="48" fill="#0d1a10" stroke="#d9a441" strokeOpacity=".6" strokeWidth="2" />
      <circle cx={C} cy={C} r="24" fill="#90f73e" opacity=".9" />
      <circle cx={C - 7} cy={C - 8} r="7" fill="#fff" opacity=".55" />
    </svg>
  );
}

export function BonusWheel() {
  const reduce = useReducedMotion();
  const rotate = useMotionValue(0);
  const idle = useRef<AnimationPlaybackControls | null>(null);
  const [spinning, setSpinning] = useState(false);
  const [prize, setPrize] = useState<string | null>(null);

  const startIdle = () => {
    if (reduce) return;
    idle.current?.stop();
    idle.current = animate(rotate, rotate.get() + 360, { duration: 60, ease: "linear", repeat: Infinity });
  };

  useEffect(() => {
    startIdle();
    return () => idle.current?.stop();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- start once; reduce is stable for the session
  }, [reduce]);

  const spin = async () => {
    if (spinning) return;
    idle.current?.stop();
    setPrize(null);
    setSpinning(true);
    const idx = Math.floor(Math.random() * SEG);
    const step = 360 / SEG;
    // land the chosen segment under the top pointer
    const base = rotate.get() - (rotate.get() % 360);
    const target = base + 360 * 5 + (360 - (idx * step + step / 2));
    await animate(rotate, target, { duration: reduce ? 0.01 : 4.2, ease: [0.12, 0.8, 0.2, 1] });
    setPrize(prizes[idx]);
    setSpinning(false);
    setTimeout(startIdle, 2400);
  };

  return (
    <div className="relative mx-auto aspect-square w-full max-w-[min(64vw,290px)] sm:max-w-[400px] lg:max-w-[520px]">
      {/* glow + pulse ring */}
      <div className="absolute inset-[-12%] rounded-full bg-[radial-gradient(circle,rgba(255,210,110,0.28),rgba(144,247,62,0.08)_45%,transparent_68%)] blur-2xl" />
      <motion.div
        className="absolute -inset-3 rounded-full ring-1 ring-[#ffd780]/25"
        animate={reduce ? undefined : { scale: [1, 1.04, 1], opacity: [0.6, 1, 0.6] }}
        transition={{ duration: 4, repeat: Infinity, ease: "easeInOut" }}
      />
      <div className="absolute inset-0 rounded-full shadow-[0_50px_90px_-30px_rgba(0,0,0,0.95),inset_0_0_0_1px_rgba(255,255,255,0.08)]" />

      <button
        type="button"
        onClick={spin}
        aria-label="Spin the bonus wheel"
        className="group absolute inset-0 rounded-full focus-visible:outline-offset-8"
      >
        <motion.div className="absolute inset-0 will-change-transform" style={{ rotate }}>
          <WheelFace />
        </motion.div>
        <span className="absolute left-1/2 top-1/2 flex h-[18%] w-[18%] -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full text-[8px] font-semibold uppercase tracking-[0.06em] sm:text-[11px] lg:text-[13px] text-ink transition group-hover:scale-110">
          {spinning ? "" : "Spin"}
        </span>
      </button>

      {/* pointer */}
      <motion.svg
        viewBox="0 0 60 70"
        className="absolute left-1/2 top-[-4%] z-10 w-[11%] -translate-x-1/2 drop-shadow-[0_6px_10px_rgba(0,0,0,0.6)]"
        animate={spinning ? { rotate: [0, -14, 0] } : { rotate: 0 }}
        transition={spinning ? { duration: 0.18, repeat: Infinity } : undefined}
        style={{ originY: 0.2 }}
        aria-hidden
      >
        <defs>
          <linearGradient id="ptr" x1="0" x2="1">
            <stop offset="0" stopColor="#fff1c2" />
            <stop offset=".5" stopColor="#d9a441" />
            <stop offset="1" stopColor="#8f5d12" />
          </linearGradient>
        </defs>
        <path d="M30 68 L6 18 A26 26 0 1 1 54 18Z" fill="url(#ptr)" />
        <circle cx="30" cy="22" r="9" fill="#90f73e" />
        <circle cx="27" cy="19" r="3" fill="#fff" opacity=".7" />
      </motion.svg>

      {/* result toast */}
      <AnimatePresence>
        {prize && (
          <motion.div
            initial={{ opacity: 0, y: 12, scale: 0.9 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -8 }}
            className="absolute bottom-[4%] left-1/2 z-20 -translate-x-1/2 whitespace-nowrap rounded-full border border-lime/40 bg-ink/90 px-4 py-2 text-xs sm:px-5 sm:py-2.5 sm:text-sm text-text shadow-xl backdrop-blur"
            role="status"
          >
            Lucky pick: <span className="text-lime">{prize}</span>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
