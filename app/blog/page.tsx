import type { Metadata } from "next";
import { BlogList } from "@/components/blog-list";
import { Footer } from "@/components/footer";
import { Navbar } from "@/components/navbar";
import { JungleBackdrop } from "@/components/ui";
import { getPublishedPosts } from "@/lib/server/blog-store";

export const metadata: Metadata = {
  title: "Blog — Casino guides, sports tips & bonus news | Secure 97",
  description:
    "Guides to live roulette, teen patti and andar bahar, cricket and football betting tips, and the latest Secure 97 bonus news.",
  alternates: { canonical: "/blog" },
  openGraph: { title: "Secure 97 Blog", url: "/blog", type: "website" },
};

export default async function BlogPage() {
  const sortedPosts = await getPublishedPosts();
  return (
    <>
      <Navbar />
      <main className="relative isolate pt-[72px]">
        <section className="relative isolate overflow-hidden">
          <JungleBackdrop />
          <div className="mx-auto max-w-7xl px-5 pb-12 pt-16 sm:px-8 sm:pt-24">
            <p className="text-sm font-medium uppercase tracking-[0.18em] text-lime">Secure 97 blog</p>
            <h1 className="mt-4 max-w-3xl text-[clamp(34px,5vw,60px)] font-medium leading-[1.05] tracking-[-0.03em] text-white">
              Guides, tips &amp; news from the tables
            </h1>
            <p className="mt-5 max-w-xl text-base text-muted">
              Learn the games, follow the sports and stay up to date with the latest offers.
            </p>
          </div>
        </section>

        <section className="mx-auto max-w-7xl px-5 pb-24 sm:px-8" aria-label="Articles">
          <BlogList posts={sortedPosts} />
        </section>
      </main>
      <Footer />
    </>
  );
}
