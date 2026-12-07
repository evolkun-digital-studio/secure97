import Image from "next/image";
import { links, stats, welcomePackage } from "@/lib/content";
import { Coin } from "./brand-icons";
import { CountUp, PillButton, Reveal, SectionHeading } from "./ui";

export function WelcomePackage() {
  return (
    <section id="welcome" className="relative scroll-mt-20 py-16 sm:py-24 lg:py-28" aria-labelledby="welcome-title">
      <div aria-hidden className="absolute left-1/2 top-24 -z-10 h-[420px] w-[80%] -translate-x-1/2 rounded-full bg-[radial-gradient(ellipse,rgba(144,247,62,0.07),transparent_65%)]" />
      <div className="mx-auto max-w-6xl px-5 sm:px-8 lg:px-10">
        <SectionHeading
          id="welcome-title"
          eyebrow="Up to $3,950 + 200 free spins"
          title="Welcome package"
          sub="Your first five deposits are each matched with a bonus. Claim them one by one, at your own pace."
        />

        <div className="mt-12 grid items-center gap-10 sm:mt-14 lg:grid-cols-[1.7fr_1fr] lg:gap-12">
          <ol className="space-y-3">
            {welcomePackage.map((row, i) => (
              <li key={row.deposit}>
                <Reveal delay={i * 0.07} y={16}>
                  <div className="card-premium group flex flex-col gap-1 rounded-2xl px-5 py-4 transition duration-300 hover:-translate-y-0.5 hover:shadow-[0_20px_50px_-24px_rgba(144,247,62,0.35)] sm:grid sm:grid-cols-[130px_1fr_auto] sm:items-center sm:gap-6 sm:rounded-full sm:px-8 sm:py-[18px]">
                    <span className="text-[15px] font-medium text-gold sm:text-lg">{row.deposit}</span>
                    <span className="text-[15px] text-text/90 sm:text-base">{row.offer}</span>
                    <span aria-hidden className="hidden text-subtle transition group-hover:translate-x-1 group-hover:text-lime sm:block">
                      →
                    </span>
                  </div>
                </Reveal>
              </li>
            ))}
          </ol>

          <Reveal delay={0.15}>
            <div className="relative mx-auto aspect-[4/5] w-full max-w-[300px] sm:max-w-[340px]">
              <div aria-hidden className="absolute inset-[-12%] -z-10 rounded-full bg-[radial-gradient(circle,rgba(144,247,62,0.25),transparent_65%)] blur-2xl" />
              <div className="group relative h-full overflow-hidden rounded-[32px] border border-[#e8b93a]/30 shadow-[0_40px_80px_-30px_rgba(0,0,0,0.95)]">
                <Image
                  src="/games/roulette.jpg"
                  alt="Live roulette on Secure 97"
                  fill
                  sizes="340px"
                  className="object-cover object-[50%_15%] transition duration-700 group-hover:scale-105"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-ink via-ink/60 to-transparent" />
                <div className="absolute inset-x-6 bottom-6">
                  <p className="text-[11px] uppercase tracking-[0.2em] text-lime">Total package</p>
                  <p className="mt-1.5 text-[28px] font-medium leading-tight text-white">$3,950 + 200 FS</p>
                </div>
              </div>
              <Coin className="animate-float absolute -left-5 top-10 h-12 w-12 sm:-left-7 sm:h-14 sm:w-14" />
              <Coin className="animate-float absolute -right-4 bottom-28 h-9 w-9 [animation-delay:1.2s] sm:h-10 sm:w-10" />
            </div>
          </Reveal>
        </div>

        <Reveal className="mt-12 flex justify-center">
          <PillButton href={links.site("welcome-package")} className="btn-sheen">
            Get bonus
          </PillButton>
        </Reveal>

        {/* stats band */}
        <Reveal className="mt-16 sm:mt-20">
          <div className="relative overflow-hidden rounded-[28px] bg-gradient-to-r from-[#0c4f5b] via-[#167f93] to-[#26a1b3] px-6 py-10 shadow-[0_40px_90px_-40px_rgba(26,138,160,0.75)] sm:px-12 sm:py-12">
            <div aria-hidden className="absolute -left-20 -top-24 h-72 w-72 rounded-full bg-white/10 blur-3xl" />
            <div aria-hidden className="absolute -bottom-24 right-0 h-72 w-72 rounded-full bg-lime/10 blur-3xl" />
            <div aria-hidden className="absolute inset-0 opacity-[0.08] [background-image:radial-gradient(#fff_1px,transparent_1px)] [background-size:18px_18px]" />
            <dl className="relative grid gap-8 text-center sm:grid-cols-3 sm:gap-4">
              {stats.map((s, i) => (
                <div key={s.label} className={`flex flex-col-reverse ${i > 0 ? "sm:border-l sm:border-white/15" : ""}`}>
                  <dt className="mt-2 text-sm text-white/80 sm:text-base">{s.label}</dt>
                  <dd className="text-[44px] font-medium leading-none tracking-[-0.03em] text-white sm:text-5xl lg:text-6xl">
                    <CountUp to={s.value} />
                    <span className="text-lime">{s.suffix}</span>
                  </dd>
                </div>
              ))}
            </dl>
          </div>
        </Reveal>
      </div>
    </section>
  );
}
