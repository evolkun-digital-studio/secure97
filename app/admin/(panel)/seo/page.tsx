import Link from "next/link";
import { Card, PageHeader } from "@/components/admin/ui";
import { requireUser } from "@/lib/server/admin-auth";
import { listAllPosts, listRedirects } from "@/lib/server/blog-store";
import { bodyWordCount, postHtml, postId, WORD_RANGE, type Post } from "@/lib/blog";

const norm = (s?: string) => (s ?? "").toLowerCase().replace(/\s+/g, " ").trim();

function dupes(posts: Post[], key: (p: Post) => string) {
  const m = new Map<string, Post[]>();
  for (const p of posts) {
    const k = norm(key(p));
    if (k) m.set(k, [...(m.get(k) ?? []), p]);
  }
  return [...m.values()].filter((g) => g.length > 1);
}

const PostLink = ({ p }: { p: Post }) => (
  <Link href={`/admin/articles/${postId(p)}`} className="text-text hover:underline">
    {p.title}
  </Link>
);

export default async function SeoPage() {
  await requireUser("seo.manage");
  const [all, redirects] = await Promise.all([listAllPosts(), listRedirects()]);
  const live = all.filter((p) => ["published", "scheduled"].includes(p.status ?? "published"));

  const dupTitles = dupes(live, (p) => p.seo?.title || p.title);
  const dupDesc = dupes(live, (p) => p.seo?.description || "");
  const noMeta = live.filter((p) => !p.seo?.description);
  const noKeyword = live.filter((p) => !p.seo?.focusKeyword);
  const noAlt = live.filter((p) => p.cover && !p.coverMeta?.alt && !p.coverMeta?.decorative);
  const noindex = all.filter((p) => p.seo?.noindex);
  const canonicalElsewhere = live.filter((p) => p.seo?.canonical && !p.seo.canonical.endsWith(`/blog/${p.slug}`));
  const outOfRange = live.filter((p) => {
    const w = p.wordCount ?? bodyWordCount(postHtml(p));
    return w < WORD_RANGE.min || w > WORD_RANGE.max;
  });

  const issues: { title: string; hint: string; items: Post[] | Post[][] }[] = [
    { title: "Duplicate SEO titles", hint: "Each live article needs a unique title.", items: dupTitles },
    { title: "Duplicate meta descriptions", hint: "Write a unique description for each article.", items: dupDesc },
    { title: "Missing meta description", hint: "Search engines will pick a snippet themselves.", items: noMeta },
    { title: "No primary keyword", hint: "Needed for keyword checks and AI suggestions.", items: noKeyword },
    { title: "Featured image without alt text", hint: "Add alt text, or mark the image as decorative.", items: noAlt },
    { title: `Outside ${WORD_RANGE.min}–${WORD_RANGE.max} words`, hint: "Published before the word range applied, or published with an override.", items: outOfRange },
    { title: "Canonical points elsewhere", hint: "Excluded from the sitemap; check this is intended.", items: canonicalElsewhere },
  ];

  return (
    <main className="mx-auto max-w-6xl space-y-6 px-5 py-10 sm:px-8">
      <PageHeader title="SEO management" sub={`${live.length} live articles · ${redirects.length} redirects`}>
        <Link href="/admin/seo/redirects" className="admin-btn-ghost">
          Redirects
        </Link>
      </PageHeader>

      <Card title="Crawler files">
        <p className="mb-3 text-sm text-muted">Generated automatically from published articles; they update when an article is saved.</p>
        <div className="flex flex-wrap gap-2 text-sm">
          {["/sitemap.xml", "/robots.txt", "/llms.txt", "/llms-full.txt"].map((f) => (
            <a key={f} href={f} target="_blank" rel="noreferrer" className="rounded-full border border-line px-3 py-1.5 text-text hover:bg-panel">
              {f} ↗
            </a>
          ))}
        </div>
      </Card>

      <div className="grid gap-4 md:grid-cols-2">
        {issues.map((i) => (
          <Card key={i.title} title={`${i.title} (${i.items.length})`}>
            <p className="mb-2 text-xs text-subtle">{i.hint}</p>
            {i.items.length ? (
              <ul className="space-y-1.5 text-sm">
                {i.items.slice(0, 12).map((x, k) =>
                  Array.isArray(x) ? (
                    <li key={k} className="rounded-lg bg-panel px-2 py-1.5">
                      {x.map((p, j) => (
                        <span key={postId(p)}>
                          {j > 0 && <span className="text-subtle"> · </span>}
                          <PostLink p={p} />
                        </span>
                      ))}
                    </li>
                  ) : (
                    <li key={postId(x)} className="truncate">
                      <PostLink p={x} />
                    </li>
                  ),
                )}
              </ul>
            ) : (
              <p className="text-sm text-emerald-700">All clear.</p>
            )}
          </Card>
        ))}
        <Card title={`Not indexed (${noindex.length})`}>
          <p className="mb-2 text-xs text-subtle">Marked noindex; left out of the sitemap and llms.txt.</p>
          <ul className="space-y-1.5 text-sm">
            {noindex.map((p) => (
              <li key={postId(p)} className="truncate">
                <PostLink p={p} />
              </li>
            ))}
            {!noindex.length && <li className="text-muted">None.</li>}
          </ul>
        </Card>
      </div>
    </main>
  );
}
