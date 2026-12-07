import Link from "next/link";
import { getPublishedPosts } from "@/lib/server/blog-store";
import { BlogCard } from "./blog-card";
import { Reveal, SectionTitle } from "./ui";

export async function BlogTeaser() {
  const sortedPosts = await getPublishedPosts();
  return (
    <section id="blog" className="relative scroll-mt-20 py-16 sm:py-24 lg:py-28" aria-labelledby="blog-title">
      <div className="mx-auto max-w-7xl px-5 sm:px-8 lg:px-10">
        <div className="flex flex-wrap items-end justify-between gap-6">
          <Reveal>
            <SectionTitle eyebrow="From the blog">
              <span id="blog-title">Guides &amp; tips</span>
            </SectionTitle>
          </Reveal>
          <Link href="/blog" className="text-sm text-lime transition hover:text-pink-soft">
            View all articles →
          </Link>
        </div>
        <ul className="mt-10 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {sortedPosts.slice(0, 3).map((p, i) => (
            <li key={p.slug}>
              <Reveal delay={i * 0.08} className="h-full">
                <BlogCard post={p} />
              </Reveal>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
