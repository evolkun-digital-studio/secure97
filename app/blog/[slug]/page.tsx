import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { notFound, permanentRedirect } from "next/navigation";
import { Suspense } from "react";
import { ArrowLeft, ChevronRight } from "lucide-react";
import { BlogBody, renderInline } from "@/components/blog-body";
import { BlogCard } from "@/components/blog-card";
import { Footer } from "@/components/footer";
import { Navbar } from "@/components/navbar";
import { PillButton } from "@/components/ui";
import { DEFAULT_AUTHOR, DISCLAIMER_TEXT, formatDate, type Post } from "@/lib/blog";
import { getPublishedPost, getPublishedPosts, getRedirect } from "@/lib/server/blog-store";
import { links, SITE_URL } from "@/lib/content";

const abs = (u: string) => (u.startsWith("http") ? u : `${SITE_URL}${u}`);
const canonicalOf = (p: Post) => p.seo?.canonical || `/blog/${p.slug}`;

export async function generateStaticParams() {
  const posts = await getPublishedPosts();
  return posts.length ? posts.map((p) => ({ slug: p.slug })) : [{ slug: "_" }];
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const post = await getPublishedPost(slug);
  if (!post) return {};
  const s = post.seo ?? {};
  const title = s.title || post.title;
  const description = s.description || post.excerpt;
  const image = s.ogImage || post.cover;
  const keywords = [s.focusKeyword, ...(s.secondaryKeywords ?? []), ...(post.tags ?? [])].filter(Boolean) as string[];
  return {
    title: `${title} | Secure 97 Blog`,
    description,
    keywords: keywords.length ? keywords : undefined,
    authors: [{ name: post.author || DEFAULT_AUTHOR }],
    alternates: { canonical: canonicalOf(post) },
    robots: s.noindex ? { index: false, follow: true } : undefined,
    openGraph: {
      type: "article",
      title: s.ogTitle || title,
      description: s.ogDescription || description,
      url: `/blog/${post.slug}`,
      publishedTime: post.publishAt ?? post.date,
      modifiedTime: post.updatedAt,
      authors: [post.author || DEFAULT_AUTHOR],
      section: post.category,
      tags: post.tags,
      images: [{ url: image, alt: post.coverMeta?.alt || title, ...(!s.ogImage && post.coverMeta?.width && post.coverMeta?.height && { width: post.coverMeta.width, height: post.coverMeta.height }) }],
    },
    twitter: {
      card: s.twitterCard ?? "summary_large_image",
      title: s.ogTitle || title,
      description: s.ogDescription || description,
      images: [image],
    },
  };
}

export default function BlogPostPage({ params }: { params: Promise<{ slug: string }> }) {
  return (
    <>
      <Navbar />
      <main className="pt-[72px]">
        <Suspense fallback={<PostSkeleton />}>
          <PostContent params={params} />
        </Suspense>
      </main>
      <Footer />
    </>
  );
}

function PostSkeleton() {
  return (
    <div className="mx-auto max-w-3xl animate-pulse px-5 pt-16 sm:px-8" aria-hidden>
      <div className="h-4 w-24 rounded-full bg-white/10" />
      <div className="mt-8 h-10 w-4/5 rounded-xl bg-white/10" />
      <div className="mt-4 h-5 w-3/5 rounded-xl bg-white/5" />
      <div className="mt-10 aspect-[16/8] rounded-3xl bg-white/5" />
    </div>
  );
}

const ORG_ID = `${SITE_URL}/#organization`;

// Structured data mirrors what is visible on the page: headline, cover image, breadcrumbs and FAQs
// all render below, so nothing is described that a reader can't see.
function jsonLd(post: Post) {
  const url = `${SITE_URL}/blog/${post.slug}`;
  const e = post.enrichment ?? {};
  const cm = post.coverMeta ?? {};
  const graph: Record<string, unknown>[] = [
    {
      "@type": "Organization",
      "@id": ORG_ID,
      name: "Secure 97",
      url: `${SITE_URL}/`,
      logo: { "@type": "ImageObject", url: `${SITE_URL}/brand/secure97-logo.webp` },
      sameAs: [links.instagram, links.telegram].filter((u) => u.startsWith("https://")),
    },
    {
      "@type": post.type === "news" ? "NewsArticle" : "BlogPosting",
      "@id": `${url}#article`,
      headline: post.seo?.title || post.title,
      description: post.seo?.description || post.excerpt,
      datePublished: post.publishAt ?? post.date,
      dateModified: post.updatedAt ?? post.date,
      image: {
        "@type": "ImageObject",
        url: abs(post.cover),
        ...(cm.caption || cm.alt ? { caption: cm.caption || cm.alt } : {}),
        ...(cm.width && cm.height ? { width: cm.width, height: cm.height } : {}),
        ...(cm.photographer ? { creditText: `${cm.photographer}${cm.source && cm.source !== "upload" ? ` / ${cm.source[0].toUpperCase()}${cm.source.slice(1)}` : ""}` } : {}),
      },
      ...(post.wordCount ? { wordCount: post.wordCount } : {}),
      inLanguage: "en",
      isAccessibleForFree: true,
      author: { "@type": post.author && post.author !== DEFAULT_AUTHOR ? "Person" : "Organization", name: post.author || DEFAULT_AUTHOR },
      articleSection: post.category,
      keywords: [post.seo?.focusKeyword, ...(post.seo?.secondaryKeywords ?? []), ...(post.tags ?? [])].filter(Boolean).join(", ") || undefined,
      mainEntityOfPage: abs(canonicalOf(post)),
      publisher: { "@id": ORG_ID },
      ...(post.editorial?.references?.length ? { citation: post.editorial.references.map((r) => r.url) } : {}),
    },
  ];
  if (post.seo?.breadcrumbs !== false)
    graph.push({
      "@type": "BreadcrumbList",
      itemListElement: [
        { "@type": "ListItem", position: 1, name: "Home", item: `${SITE_URL}/` },
        { "@type": "ListItem", position: 2, name: "Blog", item: `${SITE_URL}/blog` },
        { "@type": "ListItem", position: 3, name: post.title, item: url },
      ],
    });
  if (e.faq?.length)
    graph.push({
      "@type": "FAQPage",
      mainEntity: e.faq.map((f) => ({ "@type": "Question", name: f.q, acceptedAnswer: { "@type": "Answer", text: f.a } })),
    });
  // escape "<" so article text can never close the <script> tag
  return JSON.stringify({ "@context": "https://schema.org", "@graph": graph }).replace(/</g, "\\u003c");
}

async function PostContent({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const post = await getPublishedPost(slug);
  if (!post) {
    const to = await getRedirect(slug);
    if (to) permanentRedirect(`/blog/${to}`);
    notFound();
  }

  const related = (await getPublishedPosts()).filter((p) => p.slug !== post.slug).slice(0, 3);
  const e = post.enrichment ?? {};

  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLd(post) }} />
      <article>
        <header className="mx-auto max-w-3xl px-5 pt-12 sm:px-8 sm:pt-16">
          {post.seo?.breadcrumbs !== false ? (
            <nav aria-label="Breadcrumb">
              <ol className="flex flex-wrap items-center gap-1.5 text-sm text-muted">
                <li>
                  <Link href="/" className="hover:text-lime">
                    Home
                  </Link>
                </li>
                <ChevronRight className="h-3.5 w-3.5 text-subtle" aria-hidden />
                <li>
                  <Link href="/blog" className="hover:text-lime">
                    Blog
                  </Link>
                </li>
                <ChevronRight className="h-3.5 w-3.5 text-subtle" aria-hidden />
                <li aria-current="page" className="line-clamp-1 max-w-[50vw] text-subtle">
                  {post.title}
                </li>
              </ol>
            </nav>
          ) : (
            <Link href="/blog" className="inline-flex items-center gap-2 text-sm text-muted transition hover:text-lime">
              <ArrowLeft className="h-4 w-4" /> All articles
            </Link>
          )}
          <p className="mt-8 flex flex-wrap items-center gap-3 text-xs text-subtle">
            <span className="rounded-full bg-lime/10 px-2.5 py-1 text-lime">{post.type === "news" ? `News · ${post.category}` : post.category}</span>
            <time dateTime={post.date}>{formatDate(post.date)}</time>
            <span>· {post.readMinutes} min read</span>
            <span>· By {post.author || DEFAULT_AUTHOR}</span>
          </p>
          <h1 className="mt-5 text-[clamp(28px,4vw,40px)] font-normal leading-[1.25] tracking-[-0.03em] text-white">{post.title}</h1>
          <p className="mt-5 text-lg text-muted">{post.excerpt}</p>
        </header>

        <figure className="mx-auto mt-10 max-w-5xl px-5 sm:px-8">
          <div className="overflow-hidden rounded-3xl border border-line">
            <Image
              src={post.cover}
              alt={post.coverMeta?.decorative ? "" : (post.coverMeta?.alt ?? "")}
              title={post.coverMeta?.title}
              width={0}
              height={0}
              priority
              unoptimized={post.cover.startsWith("http")}
              sizes="(min-width:1024px) 1000px, 100vw"
              style={{ width: "100%", height: "auto" }}
              className="mx-auto block max-h-[600px] object-contain"
            />
          </div>
          {(post.coverMeta?.caption || post.coverMeta?.photographer) && (
            <figcaption className="mt-2 text-center text-sm text-subtle">
              {post.coverMeta?.caption}
              {post.coverMeta?.photographer && post.coverMeta.source && post.coverMeta.source !== "upload" && (
                <>
                  {post.coverMeta.caption ? " · " : ""}Photo by{" "}
                  {post.coverMeta.photographerUrl ? (
                    <a href={post.coverMeta.photographerUrl} target="_blank" rel="noopener noreferrer" className="underline underline-offset-2 hover:text-lime">
                      {post.coverMeta.photographer}
                    </a>
                  ) : (
                    post.coverMeta.photographer
                  )}{" "}
                  on{" "}
                  {post.coverMeta.sourceUrl ? (
                    <a href={post.coverMeta.sourceUrl} target="_blank" rel="noopener noreferrer" className="underline underline-offset-2 hover:text-lime">
                      {post.coverMeta.source === "pexels" ? "Pexels" : "Unsplash"}
                    </a>
                  ) : post.coverMeta.source === "pexels" ? "Pexels" : "Unsplash"}
                </>
              )}
            </figcaption>
          )}
        </figure>

        <div className="mx-auto max-w-3xl px-5 pb-8 pt-6 text-[17px] leading-[1.8] text-text/85 sm:px-8">
          {(e.summary || e.takeaways?.length) && (
            <aside className="mt-6 rounded-3xl border border-line bg-panel p-6 text-base" aria-label="Summary">
              {e.summary && <p className="text-text/90">{renderInline(e.summary)}</p>}
              {!!e.takeaways?.length && (
                <>
                  <p className={`${e.summary ? "mt-5" : ""} text-sm font-medium tracking-normal text-lime`}>Key takeaways</p>
                  <ul className="mt-3 space-y-2">
                    {e.takeaways.map((t, i) => (
                      <li key={i} className="flex gap-3">
                        <span className="mt-[10px] h-1.5 w-1.5 shrink-0 rounded-full bg-lime" />
                        <span>{renderInline(t)}</span>
                      </li>
                    ))}
                  </ul>
                </>
              )}
            </aside>
          )}

          {post.content ? (
            // sanitized against an allow-list when the article was saved (lib/server/sanitize.ts)
            <div className="rt article-content mt-6" dangerouslySetInnerHTML={{ __html: post.content }} />
          ) : (
            <BlogBody blocks={post.body} />
          )}

          {e.expertQuote?.text && (
            <figure className="mt-12 rounded-3xl border border-lime/30 bg-lime/5 p-7">
              <blockquote className="text-xl leading-relaxed text-white">“{e.expertQuote.text}”</blockquote>
              {e.expertQuote.author && (
                <figcaption className="mt-4 text-sm text-muted">
                  — <span className="text-white">{e.expertQuote.author}</span>
                  {e.expertQuote.role && `, ${e.expertQuote.role}`}
                </figcaption>
              )}
            </figure>
          )}

          {!!e.faq?.length && (
            <section className="mt-14" aria-labelledby="faq-title">
              <h2 id="faq-title" className="text-2xl font-medium tracking-[-0.02em] text-white">
                Frequently asked questions
              </h2>
              <div className="mt-6 divide-y divide-line rounded-3xl border border-line">
                {e.faq.map((f, i) => (
                  <details key={i} className="group px-6 py-4">
                    <summary className="flex cursor-pointer list-none items-center justify-between gap-4 text-white">
                      {f.q}
                      <ChevronRight className="h-4 w-4 shrink-0 text-lime transition group-open:rotate-90" />
                    </summary>
                    <p className="mt-3 text-base">{renderInline(f.a)}</p>
                  </details>
                ))}
              </div>
            </section>
          )}

          {!!post.editorial?.references?.length && (
            <section className="mt-12" aria-labelledby="sources-title">
              <h2 id="sources-title" className="text-lg font-medium text-white">
                Sources
              </h2>
              <ol className="mt-3 list-decimal space-y-1.5 pl-5 text-[15px] marker:text-subtle">
                {post.editorial.references.map((r) => (
                  <li key={r.url}>
                    <a href={r.url} target="_blank" rel="noopener noreferrer" className="break-words text-lime underline underline-offset-4 hover:no-underline">
                      {r.title || r.url}
                    </a>
                  </li>
                ))}
              </ol>
            </section>
          )}

          {post.editorial?.disclaimer !== false && (
            <p role="note" className="mt-10 rounded-2xl border border-line px-5 py-4 text-sm leading-relaxed text-subtle">
              <span className="mr-2 inline-grid h-6 min-w-8 place-items-center rounded-full border border-line px-1.5 text-xs font-medium text-text">21+</span>
              {DISCLAIMER_TEXT}
            </p>
          )}

          {!!post.tags?.length && (
            <ul className="mt-10 flex flex-wrap gap-2" aria-label="Tags">
              {post.tags.map((t) => (
                <li key={t} className="rounded-full border border-line px-3 py-1 text-xs text-muted">
                  #{t}
                </li>
              ))}
            </ul>
          )}

          <div className="mt-14 flex flex-col items-start gap-5 rounded-3xl border border-line bg-gradient-to-r from-[#1b2a17] to-[#101510] p-7 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <p className="text-sm tracking-normal text-lime">Welcome bonus</p>
              <p className="mt-1 text-lg text-white">Up to $3,950 across 5 deposits + 200 free spins</p>
            </div>
            <PillButton href={links.site(`blog-${post.slug}`)} className="shrink-0">
              Get bonus
            </PillButton>
          </div>
        </div>
      </article>

      {related.length > 0 && (
        <section className="mx-auto max-w-7xl px-5 pb-24 pt-12 sm:px-8" aria-labelledby="more-title">
          <h2 id="more-title" className="text-2xl font-medium tracking-[-0.02em] text-white">
            Keep reading
          </h2>
          <ul className="mt-8 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {related.map((p) => (
              <li key={p.slug}>
                <BlogCard post={p} />
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  );
}
