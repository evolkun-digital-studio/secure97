import Image from "next/image";
import Link from "next/link";
import { getPublishedPosts } from "@/lib/server/blog-store";
import { links } from "@/lib/content";
import { InstagramIcon, TelegramIcon, WhatsAppIcon } from "./brand-icons";

const explore = [
  { href: "/#welcome", label: "Welcome bonus" },
  { href: "/#games", label: "Games" },
  { href: "/#play", label: "Play free" },
  { href: "/#faq", label: "FAQ" },
  { href: "/blog", label: "Blog" },
];

export async function Footer() {
  const sortedPosts = await getPublishedPosts();
  return (
    <footer className="relative mt-8 overflow-hidden border-t border-white/[0.06] bg-[#060906]">
      <div aria-hidden className="section-divider absolute inset-x-0 top-0" />
      <div aria-hidden className="absolute -top-40 left-1/2 h-80 w-[70%] -translate-x-1/2 rounded-full bg-lime/[0.05] blur-3xl" />

      <div className="relative mx-auto grid max-w-7xl gap-12 px-5 py-14 sm:px-8 sm:py-16 md:grid-cols-2 lg:grid-cols-[1.4fr_1fr_1.2fr_1fr] lg:px-10">
        <div className="max-w-sm">
          <Image src="/brand/secure97-logo.svg" alt="Secure 97" width={1750} height={570} className="h-14 w-auto" />
          <p className="mt-5 text-sm leading-relaxed text-subtle">
            Online casino and sportsbook with live roulette, teen patti, blackjack, andar bahar, crash games and betting
            on cricket, football, tennis and horse racing.
          </p>
          <div className="mt-6 flex gap-2">
            {[
              { href: links.telegram, Icon: TelegramIcon, label: "Telegram", tone: "text-[#2aabee] hover:bg-[#229ed9]/10" },
              { href: links.instagram, Icon: (p: { className?: string }) => <InstagramIcon {...p} gradient />, label: "Instagram", tone: "hover:bg-white/10" },
              { href: links.whatsapp, Icon: WhatsAppIcon, label: "WhatsApp", tone: "text-[#25d366] hover:bg-[#25d366]/10" },
            ].map(({ href, Icon, label, tone }) => (
              <a
                key={label}
                href={href}
                target="_blank"
                rel="noopener noreferrer"
                aria-label={`Secure 97 on ${label}`}
                className={`flex h-11 w-11 items-center justify-center rounded-full border border-white/10 transition hover:-translate-y-0.5 hover:border-lime/40 ${tone}`}
              >
                <Icon className="h-5 w-5" />
              </a>
            ))}
          </div>
        </div>

        <nav aria-label="Explore">
          <p className="text-xs uppercase tracking-[0.2em] text-subtle">Explore</p>
          <ul className="mt-5 space-y-3">
            {explore.map((l) => (
              <li key={l.href}>
                <Link href={l.href} className="text-sm text-muted transition hover:text-lime">
                  {l.label}
                </Link>
              </li>
            ))}
          </ul>
        </nav>

        <nav aria-label="Latest articles">
          <p className="text-xs uppercase tracking-[0.2em] text-subtle">Latest articles</p>
          <ul className="mt-5 space-y-3">
            {sortedPosts.slice(0, 3).map((p) => (
              <li key={p.slug}>
                <Link href={`/blog/${p.slug}`} className="line-clamp-1 text-sm text-muted transition hover:text-lime">
                  {p.title}
                </Link>
              </li>
            ))}
          </ul>
        </nav>

        <div>
          <p className="text-xs uppercase tracking-[0.2em] text-subtle">Play responsibly</p>
          <a
            href={links.responsibleGaming}
            target="_blank"
            rel="noopener noreferrer"
            className="mt-5 flex items-center gap-3 text-sm text-muted transition hover:text-text"
          >
            <span className="rounded-full border-2 border-gold px-2 py-0.5 text-xs font-semibold text-gold">18+</span>
            Responsible gaming
          </a>
          <p className="mt-4 text-xs leading-relaxed text-subtle">Gambling can be addictive. Bonus terms apply.</p>
        </div>
      </div>

      <div className="relative border-t border-white/[0.06]">
        <div className="mx-auto flex max-w-7xl flex-col items-center justify-between gap-2 px-5 py-6 text-xs text-subtle sm:flex-row sm:px-8 lg:px-10">
          <p>© 2026 Secure 97. All rights reserved.</p>
          <p>Made for players, with care.</p>
        </div>
      </div>
    </footer>
  );
}
