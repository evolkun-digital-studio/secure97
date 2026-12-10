"use server";

import { updateTag } from "next/cache";
import { redirect } from "next/navigation";
import { bodyWordCount, htmlToText, readingMinutesText, slugify, STATUSES, WORD_RANGE, type FactCheckState, type Post, type PostStatus } from "@/lib/blog";
import { logActivity, notify } from "@/lib/server/activity";
import { assertUser, can, canEditPost, NotAllowedError } from "@/lib/server/admin-auth";
import {
  addRedirect,
  findDuplicateMeta,
  getPostById,
  getRevision,
  newId,
  POSTS_TAG,
  REDIRECTS_TAG,
  removePost,
  removeRedirect,
  slugTaken,
  writePost,
} from "@/lib/server/blog-store";
import { sanitizeArticleHtml } from "@/lib/server/sanitize";
import type { PublicUser } from "@/lib/server/users";

const SLUG_RE = /^[a-z0-9]+(-[a-z0-9]+)*$/;

const str = (v: unknown, max = 500) => (typeof v === "string" ? v.trim().slice(0, max) : "");
const opt = (v: unknown, max = 500) => str(v, max) || undefined;
/** Site path (/foo/bar.jpg) or absolute https URL. */
const isAssetUrl = (u: string) => (/^\/[\w\-./]+$/.test(u) && !u.includes("..")) || /^https:\/\/[^\s"'<>]+$/.test(u);
const isHref = (u: string) => /^\/[^\s"'<>]*$/.test(u) || /^https?:\/\/[^\s"'<>]+$/.test(u);
const list = (v: unknown, max = 20, len = 200) =>
  Array.isArray(v) ? [...new Set(v.map((x) => str(x, len)).filter(Boolean))].slice(0, max) : [];

export type Intent = "save" | "publish" | "schedule" | "unpublish" | "archive" | "submit" | "withdraw" | "approve" | "request_changes";
const PUBLISHER_INTENTS: Intent[] = ["publish", "schedule", "unpublish", "archive", "approve", "request_changes"];

export type ArticleInput = Omit<Post, "readMinutes" | "createdAt" | "updatedAt" | "id" | "body" | "authorId" | "review" | "status" | "wordCount"> & {
  id: string | null;
  content: string;
};
/** Options for a single save: an editor may knowingly publish outside the word range. */
export type SaveOptions = { allowWordCount?: boolean; autosave?: boolean };
export type SaveResult = {
  error?: string;
  field?: "title" | "slug" | "cover" | "schedule" | "content" | "words" | "factcheck" | "duplicate";
  words?: number;
  id?: string;
  slug?: string;
  status?: PostStatus;
  review?: Post["review"];
  updatedAt?: string;
};

const LOG_ACTION: Record<Intent, string> = {
  save: "article.update",
  publish: "article.publish",
  schedule: "article.schedule",
  unpublish: "article.unpublish",
  archive: "article.archive",
  submit: "article.submit",
  withdraw: "article.withdraw",
  approve: "article.approve",
  request_changes: "article.request_changes",
};

const FACT_STATES: FactCheckState[] = ["unchecked", "needs_review", "verified"];
const isHttpUrl = (u: string) => /^https?:\/\/[^\s"'<>]+$/.test(u);

export async function saveArticle(input: ArticleInput, intent: Intent = "save", reviewNote = "", opts: SaveOptions = {}): Promise<SaveResult> {
  let user: PublicUser;
  try {
    user = await assertUser("articles.create");
  } catch (e) {
    return { error: (e as Error).message };
  }

  const existing = input.id ? await getPostById(input.id) : null;
  if (input.id && !existing) return { error: "This article no longer exists." };
  const prevStatus: PostStatus = existing ? (existing.status ?? "published") : "draft";

  // ---- permissions ----
  if (PUBLISHER_INTENTS.includes(intent) && !can(user, "articles.publish")) return { error: "Only editors and admins can do that." };
  const isOwner = !existing || existing.authorId === user.id;
  if (!can(user, "articles.editAny")) {
    if (!isOwner) return { error: "You can only edit your own articles." };
    if (intent === "withdraw" ? prevStatus !== "review" : prevStatus !== "draft")
      return { error: prevStatus === "review" ? "This article is waiting for review. Withdraw it to keep editing." : "Published articles can only be changed by an editor." };
  }
  if ((intent === "approve" || intent === "request_changes") && prevStatus !== "review") return { error: "This article isn't waiting for review." };

  // ---- validate fields ----
  const title = str(input.title, 300);
  if (!title) return { error: "A title is required.", field: "title" };
  const slug = str(input.slug, 120) || slugify(title);
  if (!SLUG_RE.test(slug)) return { error: "The link may only contain lowercase letters, numbers and single dashes.", field: "slug" };
  const category = str(input.category, 200);
  const date = str(input.date, 10) || new Date().toISOString().slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return { error: "Publish date must be YYYY-MM-DD." };

  let status: PostStatus = {
    save: existing ? prevStatus : "draft",
    publish: "published",
    approve: "published",
    schedule: "scheduled",
    unpublish: "draft",
    archive: "archived",
    submit: "review",
    withdraw: "draft",
    request_changes: "draft",
  }[intent] as PostStatus;
  if (!STATUSES.includes(status)) status = "draft";

  let publishAt: string | undefined;
  if (status === "scheduled") {
    const t = Date.parse(str(input.publishAt, 40) || (existing?.publishAt ?? ""));
    if (Number.isNaN(t)) return { error: "Pick a date and time to schedule publishing.", field: "schedule" };
    if (t < Date.now() - 60_000) return { error: "That time is in the past — publish now instead.", field: "schedule" };
    publishAt = new Date(t).toISOString();
  }

  const cover = str(input.cover, 1000);
  const goingLive = status === "published" || status === "scheduled" || status === "review";
  if (goingLive && !cover) return { error: "Add a cover image first.", field: "cover" };
  if (cover && !isAssetUrl(cover)) return { error: "Cover must be an uploaded image, a site path like /games/roulette.jpg, or an https link.", field: "cover" };

  const content = sanitizeArticleHtml(typeof input.content === "string" ? input.content : "");
  const text = htmlToText(content);
  if (goingLive && text.length < 20) {
    return {
      error: text.length === 0
        ? "The article body is empty. Write at least 20 characters in the content editor before publishing."
        : `The article body needs at least 20 characters before publishing (currently ${text.length}).`,
      field: "content",
    };
  }
  const wordCount = bodyWordCount(content);

  // ---- editorial controls ----
  const ed = input.editorial ?? {};
  const prevEd = existing?.editorial ?? {};
  const isPublisher = can(user, "articles.publish");
  let factCheck: FactCheckState = FACT_STATES.includes(ed.factCheck as FactCheckState) ? (ed.factCheck as FactCheckState) : (prevEd.factCheck ?? "unchecked");
  // only editors can sign off facts; an author's "verified" is kept as "needs review"
  if (factCheck === "verified" && prevEd.factCheck !== "verified" && !isPublisher) factCheck = "needs_review";
  const aiAssisted = !!(ed.aiAssisted || prevEd.aiAssisted);
  const references = Array.isArray(ed.references)
    ? ed.references
        .map((r) => ({ title: opt(r?.title, 200), url: str(r?.url, 1000) }))
        .filter((r) => isHttpUrl(r.url))
        .slice(0, 30)
    : [];
  const reviewFlags = Array.isArray(ed.reviewFlags)
    ? ed.reviewFlags.map((f) => ({ section: str(f?.section, 200), note: str(f?.note, 1000) })).filter((f) => f.note).slice(0, 30)
    : [];

  const publishing = intent === "publish" || intent === "schedule" || intent === "approve";
  const wordsOutOfRange = wordCount < WORD_RANGE.min || wordCount > WORD_RANGE.max;
  const overrideWords = !!opts.allowWordCount && isPublisher;
  if ((publishing || intent === "submit") && wordsOutOfRange && !overrideWords) {
    return {
      error: `Articles should be ${WORD_RANGE.min.toLocaleString("en")}–${WORD_RANGE.max.toLocaleString("en")} words. This one has ${wordCount.toLocaleString("en")}.`,
      field: "words",
      words: wordCount,
    };
  }
  if (publishing && aiAssisted && factCheck !== "verified") {
    return {
      error: "This article contains AI-assisted text. An editor must review the facts and mark them as verified (Checks tab) before it goes live.",
      field: "factcheck",
    };
  }

  const s = input.seo ?? {};
  const canonical = str(s.canonical, 1000);
  if (canonical && !isHref(canonical)) return { error: "Canonical URL must start with / or https://." };
  const ogImage = str(s.ogImage, 1000);
  if (ogImage && !isAssetUrl(ogImage)) return { error: "Social image must be a site path or an https link." };

  const e = input.enrichment ?? {};
  const faq = Array.isArray(e.faq)
    ? e.faq.map((f) => ({ q: str(f?.q, 500), a: str(f?.a, 5000) })).filter((f) => f.q && f.a).slice(0, 30)
    : [];
  const quoteText = str(e.expertQuote?.text, 2000);
  const cm = input.coverMeta ?? {};

  const id = input.id ?? newId();
  if (await slugTaken(slug, id)) return { error: `The link “${slug}” is already used by another article.`, field: "slug" };
  if (publishing) {
    const dup = await findDuplicateMeta(id, { title, metaTitle: opt(s.title, 200), metaDescription: opt(s.description, 400) });
    if (dup) return { error: `${dup.field} is the same as on “${dup.title}”. Make it unique before publishing.`, field: "duplicate" };
  }

  // ---- review state ----
  const now = new Date().toISOString();
  let review = existing?.review;
  if (intent === "submit") review = { state: "pending", by: user.id, byName: user.name, at: now };
  else if (intent === "approve") review = { state: "approved", by: user.id, byName: user.name, at: now };
  else if (intent === "request_changes")
    review = { state: "changes_requested", note: str(reviewNote, 2000) || undefined, by: user.id, byName: user.name, at: now };
  else if (intent === "withdraw") review = undefined;

  const post: Post = {
    id,
    slug,
    title,
    excerpt: str(input.excerpt, 1000),
    type: input.type === "news" ? "news" : "blog",
    category: category || "Guides",
    tags: list(input.tags, 20, 50).map((t) => t.toLowerCase()),
    author: str(input.author, 100) || existing?.author || user.name,
    authorId: existing?.authorId ?? user.id,
    date,
    ...(publishAt && { publishAt }),
    cover,
    coverMeta: {
      alt: cm.decorative ? undefined : opt(cm.alt, 300),
      title: opt(cm.title, 300),
      caption: opt(cm.caption, 500),
      description: opt(cm.description, 2000),
      decorative: cm.decorative ? true : undefined,
      filename: opt(cm.filename, 200),
      source: opt(cm.source, 50),
      sourceUrl: cm.sourceUrl && isHttpUrl(cm.sourceUrl) ? str(cm.sourceUrl, 1000) : undefined,
      photographer: opt(cm.photographer, 200),
      photographerUrl: cm.photographerUrl && isHttpUrl(cm.photographerUrl) ? str(cm.photographerUrl, 1000) : undefined,
      width: Number.isFinite(cm.width) ? Math.round(Number(cm.width)) : undefined,
      height: Number.isFinite(cm.height) ? Math.round(Number(cm.height)) : undefined,
    },
    body: [],
    content,
    ...(review && { review }),
    status,
    readMinutes: readingMinutesText(text),
    wordCount,
    editorial: {
      aiAssisted: aiAssisted || undefined,
      factCheck,
      ...(factCheck === "verified" &&
        (prevEd.factCheck === "verified"
          ? { factCheckedBy: prevEd.factCheckedBy, factCheckedAt: prevEd.factCheckedAt }
          : { factCheckedBy: user.name, factCheckedAt: new Date().toISOString() })),
      reviewFlags,
      disclaimer: ed.disclaimer !== false,
      references,
      wordCountOverride: wordsOutOfRange && (publishing || intent === "submit") ? true : undefined,
    },
    seo: {
      title: opt(s.title, 200),
      description: opt(s.description, 400),
      focusKeyword: opt(s.focusKeyword, 100),
      secondaryKeywords: list(s.secondaryKeywords, 15, 100),
      canonical: canonical || undefined,
      noindex: !!s.noindex,
      breadcrumbs: s.breadcrumbs !== false,
      ogTitle: opt(s.ogTitle, 200),
      ogDescription: opt(s.ogDescription, 400),
      ogImage: ogImage || undefined,
      twitterCard: s.twitterCard === "summary" ? "summary" : "summary_large_image",
    },
    enrichment: {
      summary: opt(e.summary, 2000),
      takeaways: list(e.takeaways, 15, 500),
      faq,
      ...(quoteText && { expertQuote: { text: quoteText, author: str(e.expertQuote?.author, 100), role: opt(e.expertQuote?.role, 100) } }),
    },
    createdAt: existing?.createdAt ?? now,
    updatedAt: now,
  };

  const note = !existing
    ? `Created by ${user.name}${opts.autosave ? " (autosave)" : ""}`
    : existing.status !== status
      ? `Before ${user.name}: ${prevStatus} → ${status}`
      : `Before edit by ${user.name}`;
  await writePost(JSON.parse(JSON.stringify(post)) as Post, note); // strips undefined fields
  updateTag(POSTS_TAG);
  updateTag(REDIRECTS_TAG);

  // ---- activity + notifications ----
  await logActivity(user, {
    action: !existing && intent === "save" ? "article.create" : LOG_ACTION[intent],
    targetType: "article",
    targetId: id,
    targetTitle: title,
    ...(intent === "request_changes" && review?.note && { detail: review.note }),
    ...(intent === "schedule" && publishAt && { detail: `for ${publishAt}` }),
    ...(overrideWords && wordsOutOfRange && publishing && { detail: `published at ${wordCount} words (outside ${WORD_RANGE.min}–${WORD_RANGE.max})` }),
  });
  const href = `/admin/articles/${id}`;
  if (intent === "submit") await notify({ roles: ["editor", "admin"], except: user.id }, { kind: "review_request", text: `${user.name} submitted “${title}” for review.`, href });
  if (intent === "approve" || intent === "request_changes")
    await notify(
      { userIds: [post.authorId!], except: user.id },
      {
        kind: "review_outcome",
        text: intent === "approve" ? `${user.name} approved and published “${title}”.` : `${user.name} requested changes on “${title}”${review?.note ? `: ${review.note}` : "."}`,
        href,
      },
    );
  if ((intent === "publish" || intent === "schedule") && post.authorId)
    await notify(
      { userIds: [post.authorId], except: user.id },
      { kind: "published", text: `${user.name} ${intent === "publish" ? "published" : "scheduled"} your article “${title}”.`, href },
    );

  return { id, slug, status, review, updatedAt: now };
}

export async function deleteArticle(id: string) {
  const user = await assertUser("articles.create");
  const p = await getPostById(id);
  if (!p) redirect("/admin/articles");
  if (!can(user, "articles.delete") && !(p.authorId === user.id && (p.status ?? "published") === "draft"))
    throw new NotAllowedError("You can only delete your own drafts.");
  await removePost(id);
  await logActivity(user, { action: "article.delete", targetType: "article", targetId: id, targetTitle: p.title });
  updateTag(POSTS_TAG);
  redirect("/admin/articles");
}

/** Quick status change from the articles list. */
export async function setArticleStatus(id: string, status: "draft" | "published" | "archived") {
  const user = await assertUser("articles.publish");
  const p = await getPostById(id);
  if (!p) return;
  if (status === "published" && !p.cover) return;
  const next: Post = { ...p, status, updatedAt: new Date().toISOString() };
  delete next.publishAt;
  await writePost(next, `Before ${user.name}: ${p.status ?? "published"} → ${status}`);
  await logActivity(user, {
    action: status === "published" ? "article.publish" : status === "archived" ? "article.archive" : "article.unpublish",
    targetType: "article",
    targetId: id,
    targetTitle: p.title,
  });
  updateTag(POSTS_TAG);
}

/** Copies an article into a new draft owned by the current user and opens it. */
export async function duplicateArticle(id: string) {
  const user = await assertUser("articles.create");
  const src = await getPostById(id);
  if (!src) redirect("/admin/articles");
  if (!can(user, "articles.editAny") && src.authorId !== user.id) throw new NotAllowedError("You can only duplicate your own articles.");
  const base = `${src.slug}-copy`.slice(0, 110);
  let slug = base;
  for (let n = 2; await slugTaken(slug); n++) slug = `${base}-${n}`;
  const now = new Date().toISOString();
  const copy: Post = {
    ...src,
    id: newId(),
    slug,
    title: `${src.title} (copy)`,
    status: "draft",
    authorId: user.id,
    date: now.slice(0, 10),
    createdAt: now,
    updatedAt: now,
    // a copy is a new page: its metadata must be made unique before it can be published
    seo: { ...src.seo, canonical: undefined },
    editorial: {
      ...src.editorial,
      factCheck: src.editorial?.aiAssisted ? "needs_review" : src.editorial?.factCheck,
      factCheckedBy: undefined,
      factCheckedAt: undefined,
    },
  };
  delete copy.publishAt;
  delete copy.review;
  await writePost(JSON.parse(JSON.stringify(copy)) as Post, `Duplicated from “${src.title}” by ${user.name}`);
  await logActivity(user, { action: "article.duplicate", targetType: "article", targetId: copy.id, targetTitle: copy.title, detail: `from /blog/${src.slug}` });
  redirect(`/admin/articles/${copy.id}`);
}

export async function restoreRevision(revisionId: string): Promise<{ error?: string }> {
  const user = await assertUser("articles.create");
  const rev = await getRevision(revisionId);
  if (!rev) return { error: "Revision not found." };
  const current = await getPostById(rev.postId);
  if (!canEditPost(user, current ?? rev.post)) return { error: "You don't have permission to restore this article." };
  const restored: Post = {
    ...rev.post,
    id: rev.postId,
    // an author restoring can't sneak a published version back live
    status: can(user, "articles.publish") ? rev.post.status : "draft",
    updatedAt: new Date().toISOString(),
    createdAt: current?.createdAt ?? rev.post.createdAt,
  };
  if (await slugTaken(restored.slug, rev.postId)) return { error: `The link “${restored.slug}” is now used by another article.` };
  await writePost(restored, `Before ${user.name} restored the version from ${new Date(rev.savedAt).toUTCString()}`);
  await logActivity(user, { action: "article.restore", targetType: "article", targetId: rev.postId, targetTitle: restored.title, detail: rev.savedAt });
  updateTag(POSTS_TAG);
  updateTag(REDIRECTS_TAG);
  redirect(`/admin/articles/${rev.postId}`);
}

// ---------- redirects ----------

export async function saveRedirect(_: unknown, fd: FormData): Promise<{ error?: string; ok?: string }> {
  let user: PublicUser;
  try {
    user = await assertUser("seo.manage");
  } catch (e) {
    return { error: (e as Error).message };
  }
  const clean = (v: FormDataEntryValue | null) => String(v ?? "").trim().replace(/^\/?blog\//, "").replace(/^\/+|\/+$/g, "");
  const from = clean(fd.get("from"));
  const to = clean(fd.get("to"));
  if (!SLUG_RE.test(from) || !SLUG_RE.test(to)) return { error: "Use article slugs, e.g. old-roulette-guide → how-to-play-live-roulette." };
  if (from === to) return { error: "From and to must differ." };
  if (await slugTaken(from)) return { error: `“${from}” is a live article slug. Change or delete that article first.` };
  await addRedirect(from, to);
  await logActivity(user, { action: "redirect.add", targetType: "redirect", targetId: from, detail: `/blog/${from} → /blog/${to}` });
  updateTag(REDIRECTS_TAG);
  return { ok: `/blog/${from} now redirects to /blog/${to}.` };
}

export async function deleteRedirect(from: string) {
  const user = await assertUser("seo.manage");
  await removeRedirect(from);
  await logActivity(user, { action: "redirect.remove", targetType: "redirect", targetId: from, detail: `/blog/${from}` });
  updateTag(REDIRECTS_TAG);
}

