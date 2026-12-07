"use client";

import { ChevronsDown, ChevronsRight } from "lucide-react";
import { motion, useMotionValue, useReducedMotion, useSpring, useTransform } from "motion/react";
import { Fragment, type CSSProperties, type PointerEvent } from "react";
import { bonusSteps, links, welcomeBonus } from "@/lib/content";
import { Coin, TelegramIcon } from "./brand-icons";
import { BonusWheel } from "./bonus-wheel";
import { JungleScene } from "./jungle-scene";
import { PillButton } from "./ui";

const EASE = [0.22, 1, 0.36, 1] as const;

const rise = (delay: number) => ({
  initial: { opacity: 0, y: 22 },
  animate: { opacity: 1, y: 0 },
  transition: { duration: 0.9, delay, ease: EASE },
});

export function Hero() {
  const reduce = useReducedMotion();
  const mx = useMotionValue(0);
  const my = useMotionValue(0);
  const px = useSpring(mx, { stiffness: 60, damping: 18 });
  const py = useSpring(my, { stiffness: 60, damping: 18 });
  const wheelX = useTransform(px, (v) => v * -10);
  const wheelY = useTransform(py, (v) => v * -8);

  const onMove = (e: PointerEvent<HTMLElement>) => {
    if (reduce || e.pointerType !== "mouse") return;
    const r = e.currentTarget.getBoundingClientRect();
    mx.set(((e.clientX - r.left) / r.width - 0.5) * 2);
    my.set(((e.clientY - r.top) / r.height - 0.5) * 2);
  };

  return (
    <section
      id="top"
      onPointerMove={onMove}
      className="relative isolate overflow-hidden pt-[72px]"
      aria-labelledby="hero-title"
    >
      <JungleScene px={px} py={py} />

      <div className="mx-auto grid max-w-7xl items-center gap-6 px-5 pb-10 pt-6 sm:px-8 sm:pt-10 lg:min-h-[calc(100svh-72px-150px)] lg:grid-cols-[1.08fr_1fr] lg:gap-10 lg:px-10 lg:py-12 xl:px-12">
        {/* copy */}
        <div className="order-2 text-center lg:order-1 lg:text-left">
          <h1
            id="hero-title"
            className="text-[28px] font-normal leading-[1.15] tracking-[-0.025em] text-white sm:text-[36px] lg:text-[42px] xl:text-[46px]"
          >
            {welcomeBonus.headline.map((line, i) => (
              <span key={line} className="block overflow-hidden pb-[0.06em] sm:whitespace-nowrap">
                <motion.span
                  className={`block ${i === 0 ? "text-white" : i === 1 ? "text-white/95" : "bg-gradient-to-r from-[#ffe7a1] to-[#e8b93a] bg-clip-text text-transparent"}`}
                  initial={reduce ? false : { y: "105%" }}
                  animate={{ y: 0 }}
                  transition={{ duration: 0.9, delay: 0.15 + i * 0.12, ease: EASE }}
                >
                  {line}
                </motion.span>
              </span>
            ))}
            <span className="sr-only"> — Secure 97 online casino and sports betting</span>
          </h1>

          <motion.p {...rise(0.55)} className="mx-auto mt-5 max-w-sm text-sm leading-relaxed text-muted lg:mx-0">
            Live tables, 3,000+ slots and sports — with a welcome package spread across your first five deposits.
          </motion.p>

          <motion.div {...rise(0.65)} className="mt-8 flex flex-col items-center gap-3 sm:flex-row sm:justify-center lg:justify-start">
            <PillButton href={links.site("hero")} className="btn-sheen w-full sm:w-auto">
              Get bonus
            </PillButton>
            <a
              href="#bonus"
              className="inline-flex h-[52px] w-full items-center justify-center gap-2 rounded-full border border-white/15 bg-white/[0.04] px-6 text-sm text-text backdrop-blur transition hover:border-[#229ed9]/60 hover:bg-[#229ed9]/10 sm:w-auto"
            >
              <TelegramIcon className="h-4 w-4 text-[#2aabee]" />
              Join Telegram for more
            </a>
          </motion.div>

          <motion.p {...rise(0.75)} className="mt-5 text-xs text-subtle">
            18+ · Bonus terms apply · Play responsibly
          </motion.p>
        </div>

        {/* wheel */}
        <motion.div
          className="relative order-1 lg:order-2"
          initial={{ opacity: 0, scale: 0.85, rotate: -12 }}
          animate={{ opacity: 1, scale: 1, rotate: 0 }}
          transition={{ duration: 1.3, delay: 0.1, ease: EASE }}
          style={{ x: wheelX, y: wheelY }}
        >
          <BonusWheel />
          {/* stone ledge under the wheel */}
          <div aria-hidden className="mx-auto -mt-[6%] h-6 w-[62%] rounded-[50%] bg-black/60 blur-xl" />

          <div aria-hidden className="animate-float absolute left-[2%] top-[14%] hidden h-12 w-12 sm:block lg:-left-[4%]" style={{ "--r": "-16deg" } as CSSProperties}>
            <Coin className="h-full w-full" />
          </div>
          <div aria-hidden className="animate-float absolute bottom-[18%] right-[0%] h-10 w-10 opacity-90 sm:h-14 sm:w-14" style={{ "--r": "14deg", animationDelay: "1.6s" } as CSSProperties}>
            <Coin className="h-full w-full" />
          </div>
          <div aria-hidden className="animate-float absolute right-[10%] top-[2%] h-8 w-8 opacity-60 blur-[1.5px]" style={{ "--r": "28deg", animationDelay: "0.8s" } as CSSProperties}>
            <Coin className="h-full w-full" />
          </div>
        </motion.div>
      </div>

      {/* 3 steps */}
      <motion.ol
        initial="hidden"
        animate="show"
        variants={{ show: { transition: { staggerChildren: 0.12, delayChildren: 0.85 } } }}
        className="relative mx-auto grid max-w-6xl gap-3 px-5 pb-16 sm:px-8 md:grid-cols-[1fr_auto_1fr_auto_1fr] md:items-stretch md:gap-2 md:pb-20 lg:px-10"
      >
        {bonusSteps.map((s, i) => (
          <Fragment key={s.n}>
            <motion.li
              variants={{ hidden: { opacity: 0, y: 24 }, show: { opacity: 1, y: 0, transition: { duration: 0.7, ease: EASE } } }}
              className="group relative flex h-full items-center gap-5 overflow-hidden md:flex-col md:items-start md:gap-3 lg:flex-row lg:items-center lg:gap-5 rounded-2xl border border-[#c58a32]/30 bg-[linear-gradient(180deg,rgba(64,44,24,0.92),rgba(30,21,12,0.95))] px-6 py-5 shadow-[inset_0_1px_0_rgba(255,220,150,0.12),0_24px_50px_-24px_rgba(0,0,0,0.95)] backdrop-blur transition duration-300 hover:-translate-y-1 hover:border-[#e8b93a]/55 md:px-5 lg:px-7"
            >
              {/* wood grain */}
              <span aria-hidden className="absolute inset-0 opacity-[0.12] [background-image:repeating-linear-gradient(176deg,transparent_0px,transparent_7px,rgba(255,200,120,0.5)_8px,transparent_9px)]" />
              <span className="relative text-[44px] font-medium leading-none text-transparent [-webkit-text-stroke:0] bg-gradient-to-b from-[#ffe7a1] to-[#c98f22] bg-clip-text tabular-nums sm:text-5xl">
                {s.n}
              </span>
              <span className="relative text-[15px] uppercase leading-snug tracking-[0.04em] text-[#f6ead2]">{s.label}</span>
            </motion.li>
            {i < bonusSteps.length - 1 && (
              <motion.li
                aria-hidden
                variants={{ hidden: { opacity: 0 }, show: { opacity: 1 } }}
                className="flex items-center justify-center text-[#e8b93a]/45"
              >
                <ChevronsDown className="h-5 w-5 md:hidden" />
                <ChevronsRight className="hidden h-6 w-6 md:block" />
              </motion.li>
            )}
          </Fragment>
        ))}
      </motion.ol>
    </section>
  );
}
