"use client";

import { motion, useReducedMotion, useScroll, useTransform, type MotionValue } from "motion/react";
import { useMemo, type CSSProperties } from "react";

/* A layered, illustrated jungle drawn in SVG so it stays crisp and light:
   back canopy (blurred) → tree trunks + vines → light rays → front fronds → fog → fireflies.
   Each layer drifts at its own speed with the scroll and pointer for depth. */

const svgNumber = (v: number) => v.toFixed(2).replace(/\.?0+$/, "");

/** A single palm/fern frond: curved stem with leaflets on both sides. */
function Frond({
  len = 320,
  leaves = 14,
  curve = 0.25,
  color = "#0f2a14",
  vein = "#1b4422",
}: {
  len?: number;
  leaves?: number;
  curve?: number;
  color?: string;
  vein?: string;
}) {
  const parts = useMemo(() => {
    const out: { x: number; y: number; a: number; l: number }[] = [];
    for (let i = 1; i <= leaves; i++) {
      const t = i / (leaves + 1);
      const x = t * len;
      const y = Math.sin(t * Math.PI) * -len * curve * 0.35 + t * t * len * curve;
      const l = (1 - Math.abs(t - 0.45) * 1.3) * len * 0.34 + 18;
      out.push({ x, y, a: 50 - t * 15, l });
    }
    return out;
  }, [len, leaves, curve]);

  const end = parts[parts.length - 1];
  return (
    <g>
      <path
        d={`M0 0 Q ${svgNumber(len * 0.5)} ${svgNumber(-len * curve * 0.35)} ${svgNumber(end.x + 20)} ${svgNumber(end.y + 6)}`}
        stroke={vein}
        strokeWidth="3"
        fill="none"
      />
      {parts.map((p, i) =>
        [-1, 1].map((s) => (
          <path
            key={`${i}${s}`}
            transform={`translate(${svgNumber(p.x)} ${svgNumber(p.y)}) rotate(${svgNumber(s * p.a)})`}
            d={`M0 0 C ${svgNumber(p.l * 0.3)} ${svgNumber(-s * p.l * 0.16)}, ${svgNumber(p.l * 0.75)} ${svgNumber(-s * p.l * 0.12)}, ${svgNumber(p.l)} 0 C ${svgNumber(p.l * 0.7)} ${svgNumber(s * p.l * 0.05)}, ${svgNumber(p.l * 0.3)} ${svgNumber(s * p.l * 0.06)}, 0 0Z`}
            fill={color}
          />
        )),
      )}
    </g>
  );
}

/** Broad tropical leaf (monstera-like silhouette). */
function BroadLeaf({ color = "#0c2311", vein = "#163a1d" }: { color?: string; vein?: string }) {
  return (
    <g>
      <path d="M0 0 C 40 -90, 170 -120, 240 -40 C 200 40, 80 70, 0 0Z" fill={color} />
      <path d="M0 0 C 70 -30, 150 -50, 236 -40" stroke={vein} strokeWidth="2.5" fill="none" />
      {[0.3, 0.5, 0.7].map((t) => (
        <path
          key={t}
          d={`M${svgNumber(t * 236)} ${svgNumber(-t * 46)} l ${svgNumber(18 + t * 10)} -40 M${svgNumber(t * 236)} ${svgNumber(-t * 46)} l ${svgNumber(12)} 36`}
          stroke={vein}
          strokeWidth="1.5"
        />
      ))}
    </g>
  );
}

function Layer({
  children,
  depth,
  scrollY,
  px,
  py,
  className = "",
}: {
  children: React.ReactNode;
  depth: number;
  scrollY: MotionValue<number>;
  px?: MotionValue<number>;
  py?: MotionValue<number>;
  className?: string;
}) {
  const y = useTransform(scrollY, (v) => v * depth * 0.35);
  const mx = useTransform(px ?? scrollY, (v) => (px ? v * depth * 18 : 0));
  const my = useTransform(py ?? scrollY, (v) => (py ? v * depth * 10 : 0));
  const ty = useTransform([y, my] as MotionValue<number>[], ([a, b]: number[]) => a + b);
  return (
    <motion.div aria-hidden className={`absolute inset-0 ${className}`} style={{ y: ty, x: mx }}>
      {children}
    </motion.div>
  );
}

const fireflies = Array.from({ length: 22 }, (_, i) => ({
  left: (i * 37.3) % 100,
  top: 8 + ((i * 53.7) % 78),
  size: 2 + (i % 3),
  delay: (i % 7) * 0.7,
  dur: 4 + (i % 5),
}));

export function JungleScene({ px, py }: { px?: MotionValue<number>; py?: MotionValue<number> }) {
  const reduce = useReducedMotion();
  const { scrollY } = useScroll();

  return (
    <div aria-hidden className="pointer-events-none absolute inset-0 -z-10 overflow-hidden">
      {/* base: deep green, warm light source behind the wheel */}
      <div className="absolute inset-0 bg-[radial-gradient(ellipse_55%_55%_at_72%_42%,#3a6b33_0%,#1b3d1e_35%,transparent_70%),radial-gradient(ellipse_80%_60%_at_20%_10%,#10261a_0%,transparent_60%),linear-gradient(180deg,#0b1a0f_0%,#0f2213_45%,#070b07_100%)]" />

      {/* back canopy — blurred, low contrast */}
      <Layer depth={0.15} scrollY={scrollY} px={px} py={py} className="opacity-90 blur-[5px]">
        <svg viewBox="0 0 1440 900" preserveAspectRatio="xMidYMid slice" className="h-full w-full">
          <g transform="translate(-40 120) rotate(-20)"><Frond len={520} color="#1d4626" vein="#25552e" /></g>
          <g transform="translate(1480 80) rotate(200) scale(1 -1)"><Frond len={560} color="#1d4626" vein="#25552e" /></g>
          <g transform="translate(560 -40) rotate(70)"><Frond len={380} color="#1a3f22" vein="#224d2a" curve={0.15} /></g>
          <g transform="translate(980 -30) rotate(110)"><Frond len={420} color="#1a3f22" vein="#224d2a" curve={0.2} /></g>
        </svg>
      </Layer>

      {/* trunks + hanging vines */}
      <Layer depth={0.25} scrollY={scrollY} px={px} py={py} className="opacity-80 blur-[2px]">
        <svg viewBox="0 0 1440 900" preserveAspectRatio="xMidYMid slice" className="h-full w-full">
          <defs>
            <linearGradient id="trunk" x1="0" x2="1">
              <stop offset="0" stopColor="#0a140b" />
              <stop offset=".5" stopColor="#1f3a22" />
              <stop offset="1" stopColor="#081008" />
            </linearGradient>
          </defs>
          <path d="M120 900 C 150 600, 90 380, 170 0 L 250 0 C 190 360, 250 600, 230 900Z" fill="url(#trunk)" />
          <path d="M1250 900 C 1230 640, 1300 380, 1240 0 L 1310 0 C 1360 380, 1300 640, 1340 900Z" fill="url(#trunk)" opacity=".85" />
          {[
            [300, 0, 260],
            [380, 0, 180],
            [1120, 0, 300],
            [1190, 0, 200],
            [820, 0, 140],
          ].map(([x, y, l], i) => (
            <path
              key={i}
              d={`M${x} ${y} C ${x + 20} ${l * 0.3}, ${x - 20} ${l * 0.6}, ${x + 6} ${l}`}
              stroke="#2a5a2c"
              strokeWidth="3"
              fill="none"
            />
          ))}
        </svg>
      </Layer>

      {/* mid foliage — lighter greens, slight blur */}
      <Layer depth={0.4} scrollY={scrollY} px={px} py={py} className="blur-[2.5px]">
        <svg viewBox="0 0 1440 900" preserveAspectRatio="xMidYMid slice" className="h-full w-full">
          <g transform="translate(60 980) rotate(-75)"><Frond len={420} color="#244f27" vein="#2f6232" /></g>
          <g transform="translate(470 960) rotate(-100)"><Frond len={300} color="#1f4522" vein="#2a5a2c" curve={0.3} /></g>
          <g transform="translate(1380 990) rotate(255) scale(1 -1)"><Frond len={440} color="#244f27" vein="#2f6232" /></g>
          <g transform="translate(980 960) rotate(-80)"><Frond len={260} color="#1f4522" vein="#2a5a2c" curve={0.3} /></g>
          <g transform="translate(260 -10) rotate(60)"><Frond len={300} color="#1c4021" vein="#285628" curve={0.18} /></g>
        </svg>
      </Layer>

      {/* god rays from the top right */}
      <div
        className={`absolute -top-1/4 right-[8%] h-[140%] w-[70%] origin-top rotate-[18deg] bg-[repeating-linear-gradient(90deg,rgba(255,236,170,0.10)_0px,rgba(255,236,170,0.10)_38px,transparent_38px,transparent_110px)] blur-2xl [mask-image:linear-gradient(180deg,#000,transparent_75%)] ${reduce ? "" : "animate-rays"}`}
      />

      {/* soft halo where the wheel sits */}
      <div className="absolute right-[4%] top-[18%] h-[60%] w-[46%] rounded-full bg-[radial-gradient(circle,rgba(255,214,120,0.16),transparent_62%)] blur-xl max-lg:inset-x-0 max-lg:top-[6%] max-lg:mx-auto max-lg:h-[42%] max-lg:w-[90%]" />

      {/* front fronds — crisp, darkest, they frame the scene */}
      <Layer depth={0.6} scrollY={scrollY} px={px} py={py}>
        <svg viewBox="0 0 1440 900" preserveAspectRatio="xMidYMid slice" className="h-full w-full">
          <g className={reduce ? "" : "animate-sway"} style={{ transformOrigin: "0px 900px" } as CSSProperties}>
            <g transform="translate(-60 930) rotate(-55)"><Frond len={460} color="#0a1c0d" vein="#163019" /></g>
            <g transform="translate(-30 760) rotate(-15)"><BroadLeaf color="#0b1f0e" vein="#18361b" /></g>
          </g>
          <g className={reduce ? "" : "animate-sway-rev"} style={{ transformOrigin: "1440px 900px" } as CSSProperties}>
            <g transform="translate(1500 940) rotate(235) scale(1 -1)"><Frond len={500} color="#0a1c0d" vein="#163019" /></g>
            <g transform="translate(1470 800) rotate(195) scale(1 -1)"><BroadLeaf color="#0b1f0e" vein="#18361b" /></g>
          </g>
          <g transform="translate(-40 -20) rotate(30)"><Frond len={300} color="#0c210f" vein="#17331a" curve={0.1} /></g>
          <g transform="translate(1480 -30) rotate(150) scale(1 -1)"><Frond len={280} color="#0c210f" vein="#17331a" curve={0.1} /></g>
        </svg>
      </Layer>

      {/* ground fog */}
      <div className="absolute inset-x-0 bottom-0 h-[38%] bg-gradient-to-t from-ink via-ink/70 to-transparent" />
      <div className={`absolute inset-x-[-10%] bottom-[8%] h-32 rounded-[50%] bg-[#9fd49a]/[0.05] blur-3xl ${reduce ? "" : "animate-fog"}`} />

      {/* fireflies */}
      {fireflies.map((f, i) => (
        <span
          key={i}
          className={`absolute rounded-full bg-[#ffe7a1] shadow-[0_0_12px_4px_rgba(255,214,120,0.55)] ${reduce ? "opacity-60" : "animate-firefly"}`}
          style={
            {
              left: `${f.left}%`,
              top: `${f.top}%`,
              width: f.size,
              height: f.size,
              animationDelay: `${f.delay}s`,
              animationDuration: `${f.dur}s`,
            } as CSSProperties
          }
        />
      ))}

      {/* vignette */}
      <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_center,transparent_45%,rgba(0,0,0,0.55)_100%)]" />
      <div className="absolute inset-x-0 bottom-0 h-32 bg-gradient-to-t from-ink to-transparent" />
    </div>
  );
}
