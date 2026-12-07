"use client";

import Image from "next/image";
import Link from "next/link";
import { Menu, X } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useEffect, useState } from "react";
import { links } from "@/lib/content";
import { TelegramIcon } from "./brand-icons";

const nav = [
  { href: "/#welcome", label: "Bonus" },
  { href: "/#games", label: "Games" },
  { href: "/#play", label: "Play free" },
  { href: "/#community", label: "Community" },
  { href: "/blog", label: "Blog" },
];

export function Navbar() {
  const [scrolled, setScrolled] = useState(false);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 24);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  return (
    <header
      className={`fixed inset-x-0 top-0 z-50 transition-all duration-500 ${
        scrolled || open
          ? "border-b border-white/[0.06] bg-[#070b07]/75 shadow-[0_10px_40px_-20px_rgba(0,0,0,0.9)] backdrop-blur-xl"
          : "border-b border-transparent"
      }`}
    >
      <nav className="mx-auto flex h-[72px] max-w-7xl items-center justify-between gap-4 px-5 sm:px-8 lg:px-10">
        <Link href="/" aria-label="Secure 97 home" className="shrink-0">
          <Image
            src="/brand/secure97-logo.svg"
            alt="Secure 97"
            width={1750}
            height={570}
            priority
            className="h-12 w-auto sm:h-14"
          />
        </Link>

        <ul className="hidden items-center gap-1 rounded-full border border-white/[0.08] bg-white/[0.03] p-1 backdrop-blur lg:flex">
          {nav.map((n) => (
            <li key={n.href}>
              <Link
                href={n.href}
                className="relative block rounded-full px-4 py-2 text-sm text-muted transition duration-300 hover:bg-white/[0.06] hover:text-white"
              >
                {n.label}
              </Link>
            </li>
          ))}
        </ul>

        <div className="flex items-center gap-2">
          <a
            href={links.telegram}
            target="_blank"
            rel="noopener noreferrer"
            aria-label="Join Secure 97 on Telegram"
            className="hidden h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[#229ed9] text-white shadow-[0_8px_20px_-8px_rgba(34,158,217,0.8)] transition hover:-translate-y-0.5 hover:bg-[#39b8ef] sm:flex"
          >
            <TelegramIcon className="h-5 w-5" />
          </a>
          <a
            href={links.site("nav")}
            target="_blank"
            rel="noopener noreferrer"
            className="btn-sheen inline-flex h-10 items-center whitespace-nowrap rounded-full bg-lime px-4 text-xs font-medium uppercase tracking-[0.08em] text-ink shadow-[0_8px_30px_-8px_rgba(144,247,62,0.7)] transition hover:-translate-y-0.5 hover:bg-[#a6ff5c] sm:h-11 sm:px-5 sm:text-sm"
          >
            Get bonus
          </a>
          <button
            type="button"
            onClick={() => setOpen((v) => !v)}
            aria-expanded={open}
            aria-label={open ? "Close menu" : "Open menu"}
            className="flex h-10 w-10 items-center justify-center rounded-full border border-white/10 bg-white/[0.04] transition hover:border-lime/40 sm:h-11 sm:w-11 lg:hidden"
          >
            {open ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
      </nav>

      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
            className="overflow-hidden border-t border-white/[0.06] px-5 sm:px-8 lg:hidden"
          >
            <ul className="space-y-1 pb-6 pt-3">
              {nav.map((n, i) => (
                <motion.li
                  key={n.href}
                  initial={{ opacity: 0, x: -12 }}
                  animate={{ opacity: 1, x: 0 }}
                  transition={{ delay: 0.05 + i * 0.05 }}
                >
                  <Link
                    href={n.href}
                    onClick={() => setOpen(false)}
                    className="flex items-center justify-between rounded-xl px-4 py-3.5 text-lg text-text transition hover:bg-white/[0.04]"
                  >
                    {n.label}
                    <span className="text-subtle">→</span>
                  </Link>
                </motion.li>
              ))}
            </ul>
          </motion.div>
        )}
      </AnimatePresence>
    </header>
  );
}
