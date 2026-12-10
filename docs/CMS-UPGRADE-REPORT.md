# Secure971 CMS & AI content upgrade: implementation report

This report covers the upgrade of the existing CMS. It is an extension: no rebuild, no new framework, and no changes to authentication, accounts, existing articles or analytics. Nothing has been committed, pushed or deployed.

## 1. What was built

### Article management
- **Word count:** a live counter against the 800–1,000 word target (`WORD_RANGE`), shown in the editor footer and coloured by range.
  - The count is enforced on the server for publish, schedule, approve and submit.
  - An editor or admin can override it after a confirm dialog. The override is written to the activity log.
  - Image captions don't count towards the total.
  - Reading time is based on 220 words per minute.
- **Statuses:** draft, review, scheduled, published and archived (existing).
- **Server autosave:** drafts save every 15 seconds through the normal save path, so validation, revisions and permissions all apply. Published articles are never autosaved. The existing localStorage recovery still works.
- **Duplicate:** creates a new draft (`-copy` slug), from the editor ⋯ menu or the article list.
- **Editor content:**
  - New figure node: image plus editable caption, with stock-photo credit added automatically.
  - Existing: tables, blockquotes, lists, links.
  - FAQs (Extras tab).
- **Single H1:** the title is the only H1. The editor offers H2–H4, and the sanitiser and importer turn any H1 into an H2.

### AI writing (OpenAI)
- **"Generate with AI" (editor header, or `/admin/ai`):**
  - Brief fields: topic, primary and secondary keywords, audience, country (default UAE), intent, tone, word count, reference URLs and instructions.
  - Choose "outline first" or "full article".
  - The result is an editable preview with tabs for Article, SEO & meta, FAQs, Images & links, and Review.
  - Actions: insert (replace or append, with or without filling fields), regenerate or discard.
  - If a draft falls outside ±5% of the target length, one extra pass corrects the length.
- **AI tab:**
  - Tools for the selected text: rewrite, more conversational, readability, grammar, simplify, expand, shorten, regenerate paragraph.
  - Tools for the whole article: FAQs, meta title, meta description, image ALT text, heading structure, improve SEO, internal links, stock-image keywords.
  - Every result is a preview you accept, reject or regenerate. Before replacing, the tool checks that the text hasn't changed since you selected it.
- **System prompt (`lib/server/ai/prompts.ts`):**
  - Human-tone rules and the banned-phrase list.
  - No invented statistics, quotes, experiences, URLs or licences.
  - No guaranteed-win claims, plus a 21+ framing.
  - Uncertain or regulatory claims are returned as `reviewFlags`.
  - Citations are kept only if they come from the reference URLs you supplied.
  - Fetched pages and imported documents are wrapped as untrusted input.
- **Style check:** banned phrases and em dashes in AI output are reported in the preview.
- **Never auto-published:**
  - AI output marks the article as AI-assisted with the fact check set to "needs review".
  - Publishing is blocked on the server until an editor or admin marks the facts as verified. Authors can't verify.

### Originality
- **Internal check (Checks tab):**
  - Compares 5-word shingles against every live article.
  - Highlights the overlapping phrases in the editor.
  - Reports duplicate title or meta and similar metadata.
  - "Regenerate this paragraph" sends a flagged block to the AI rewrite tool.
- **Optional external check (`PLAGIARISM_API_KEY`):**
  - Uses an Originality.ai-compatible adapter. The endpoint can be changed with `PLAGIARISM_API_URL`.
  - A score is shown only if the provider returns one. No score is ever made up, and the UI never claims content is "original".
  - Nothing tries to get around AI detectors.

### UAE content safeguards
- **21+ notice:** shown on articles by default and can be switched off per article. It points readers to official GCGRA guidance.
- **Sources:** a "Sources" editor for each article. Sources are rendered under the article and added as `citation` in the JSON-LD.
- **Fact check:** flagged claims are listed in the Checks tab for review.

### Stock images
- **Pexels:** images are downloaded, converted to WebP and stored in the media library with photographer credit.
- **Unsplash:** images are hotlinked and a download event is sent to Unsplash, as its API terms require. Credit links include UTM parameters.
- **Where to find it:** a "Stock photos" tab in the media picker, used for both the cover and inline images. AI keyword suggestions are available there.
- **Uploads:**
  - Converted to WebP (quality 82, at most 2,400 px) with EXIF data removed.
  - The original is kept if WebP isn't smaller.
  - Each image gets an SEO-friendly filename.

### Document import
- **Formats:** PDF, DOCX, TXT, MD and HTML, up to 10 MB.
- **Validation:** checks the file's actual content (magic bytes), not just its extension. `.doc` is rejected with an explanation.
- **Modes:** "Import original" or "Import & optimise with AI".
- **What's kept:**
  - Title.
  - Heading structure (Word Title becomes the article title; Heading 1 becomes H2, and so on).
  - Lists, tables and quotes.
  - DOCX images, with captions.
  - FAQ sections, which are detected and moved to the FAQ fields.
- **PDF:** headings are inferred from font size.
- **Safety:** everything is sanitised twice, first with an import allow-list and then with the article allow-list.

### SEO and image SEO
- **SEO tab:** primary keyword, meta title, meta description, slug, canonical, Open Graph image, index/noindex, tags and category (existing), plus:
  - Duplicate-metadata warning.
  - Internal-link suggestions with "Link selection".
  - Image SEO for each image in the article: ALT text, title, caption, decorative toggle and "AI metadata", which looks at the actual image.
- **Featured image fields:** ALT, decorative, title, caption, description, filename, source and photographer.
  - Width and height go into the OG tags.
  - Caption and credit go into the JSON-LD.
- **JSON-LD:** Organization, BlogPosting, BreadcrumbList and FAQPage (FAQPage existing). Built only from what the page actually shows.
- **Sitemap:**
  - Includes only indexable, self-canonical articles.
  - `lastmod` uses updatedAt, then publishAt, then date.
  - Includes image entries.
- **robots.txt:** blocks `/admin` and `/api/` and links the sitemap.
- **llms files:** `/llms.txt` and `/llms-full.txt` are regenerated when articles change.
- **`/admin/seo`:** lists duplicate and missing metadata, missing keywords, cover images without ALT text, articles outside the word range, canonicals pointing elsewhere and noindex articles. It also links to the crawler files and redirects.

### Quality checklist (Checks tab)
- **What it checks:**
  - Word range
  - Keyword placement and density
  - Heading hierarchy
  - Meta lengths (recommendations only)
  - Slug, cover image and ALT text
  - Internal and external links
  - Readability and banned phrases
  - Duplicate content and metadata
  - Canonical
  - 21+ notice
  - Fact review and FAQs
- **How it works:** live, with "fix" links that open the relevant tab.

### Admin panel
- **Navigation:** Dashboard, Blogs & articles, AI content writer, Media library, SEO management (Overview, Redirects), Activity log, Settings (Profile, Notifications, AI & integrations), Team.
- **Editor side panel:** Publish, SEO, AI, Checks and Extras tabs.
- **Settings → AI & integrations (admin only):**
  - An on/off switch.
  - Limits: requests per minute and per day for each user, a monthly token budget, and maximum output tokens.
  - Integration status.
  - Changes are logged.

## 2. Security
- **API keys** are read only on the server. The browser receives only feature flags, never keys.
- **`/api/admin/*` routes:**
  - Every route requires a valid admin session and the right permission.
  - Requests from other sites are rejected: a request from a foreign origin gets a 403.
  - Request bodies are validated with zod and have size limits.
- **AI requests:**
  - Rate limits apply per user per minute and per day, plus the monthly token budget.
  - Identical requests already in progress are refused (409), and each user is limited to 2 concurrent requests.
  - Each request has a timeout.
  - Tokens and estimated cost are recorded in `ai_usage`.
- **URL fetching:** reference URLs go through an SSRF guard. It blocks private and loopback IPs (checked after DNS lookup), checks each redirect manually, and caps response size.
- **Untrusted content:** imported files and fetched pages are treated as untrusted. They are sanitised, and wrapped as untrusted data in prompts.

## 3. Database changes (additive, no migration needed)
- **New collection `ai_usage`**, with indexes `{at:-1}` and `{userId:1, at:-1}`.
- **New `site_settings` document** with `_id: "ai_settings"`. Defaults are used until an admin saves.
- **New optional fields on articles:** `editorial` and `wordCount`, plus extra `coverMeta` fields.
- **New optional fields on `media_assets`:**
  - Fields: `storage: "remote"`, `decorative`, `provider`, `providerId`, `sourceUrl`, `photographer`, `photographerUrl`, `originalSize`.
  - New index: `{url:1}`.

Existing documents stay valid. Every new field is optional and read with a default.

## 4. Dependencies added
- **`openai`:** the official SDK.
- **`zod`:** validation and structured outputs.
- **`mammoth`:** DOCX import.
- **`unpdf`:** PDF import.
- **`marked`:** Markdown import.
- **`sharp`:** WebP optimisation and image input for AI vision.

## 5. Environment variables
All are listed in `.env.example`.
- **Required for AI:** `OPENAI_API_KEY`. Optional: `OPENAI_MODEL` (default `gpt-5.4-mini`), `OPENAI_INPUT_PRICE_PER_1M` and `OPENAI_OUTPUT_PRICE_PER_1M`.
- **Stock photos:** `STOCK_IMAGE_PROVIDER`, `PEXELS_API_KEY`, `UNSPLASH_ACCESS_KEY`.
- **External plagiarism check (optional):** `PLAGIARISM_API_KEY`, `PLAGIARISM_API_URL`.
- **Your files:** `.env.local` was not modified. `.gitignore` now allows `.env.example` to be committed; `.env.local` stays ignored.

### API setup
- **OpenAI:**
  1. Create a key at platform.openai.com.
  2. Set `OPENAI_API_KEY`, and optionally `OPENAI_MODEL`. The model must support the Responses API structured outputs and image input.
- **Pexels:** request a key at pexels.com/api.
- **Unsplash:** create an app at unsplash.com/developers and use its Access Key. Production use needs Unsplash's approval, which depends on proper attribution; that attribution is already built in.
- **Originality.ai:** API key from your account. The integration targets their plagiarism scan endpoint. Their public docs point to API v3, so confirm the endpoint and response fields against your plan before relying on scores.

## 6. Tests run
- **`npx tsc --noEmit`:** passes.
- **`npm run lint`:** passes with 0 problems.
- **`npm run build`:** passes, all 30 pages generated.
- **Dev server checks:**
  - `/robots.txt`, `/sitemap.xml` and `/llms.txt` serve correct content.
  - The article JSON-LD contains Organization, BlogPosting (publisher reference, inLanguage) and BreadcrumbList.
  - The 21+ notice renders on the article.
- **API auth:**
  - All four `/api/admin/*` routes return **401** without a session.
  - A cross-origin POST returns **403**.
- **Document import, using generated sample files:**
  - MD (lists, quote, table): passes.
  - HTML: script, iframe, `onclick`, `onerror` and `javascript:` links are all stripped; passes.
  - TXT: passes.
  - DOCX: Title → title, Heading 1 → H2, FAQ extracted, table kept; passes.
  - PDF: headings inferred from font size; passes.
  - A fake PDF is rejected, and so is a legacy `.doc`.
  - Two bugs were found and fixed during this testing: the Word Title style handling, and a table being folded into an FAQ answer.
- **Logic checks:** word counter (captions excluded), range status, sanitiser (H1 → H2, figure attributes kept), quality checklist output, and banned-phrase detection.

### Not tested live
- **OpenAI, Pexels, Unsplash, Originality.ai:** no keys are configured here, so these calls were not made. Their code paths compile and handle missing keys by hiding the features.
- **Signed-in editor UI:** not clicked through. `.env.local` points to what looks like the live database, and testing autosave or publish there would change real records. Test it in staging, or on a copy of the database, with a test admin account.

## 7. Known limitations
- **Rate limits** for per-minute requests and duplicate requests are kept in memory per server process. Daily limits and the token budget are stored in the database. With several instances, per-minute limits apply per instance.
- **SSRF guard:** DNS is checked before the fetch, which leaves a small DNS-rebinding window.
- **PDF import** loses bold and italic, tables and images. A warning says so.
- **`.doc`** (legacy Word) is not supported; save the file as DOCX first.
- **Unsplash images** are hotlinked, as Unsplash requires. They depend on Unsplash being available, and aren't converted to WebP by this server (Unsplash serves `fm=webp`).
- **Dev warnings:** the dev server reports "blocking route" prerender insights for admin pages. This also happens for existing pages such as `/admin/media`, comes from the current admin layout pattern, and doesn't affect the build.
- **Meta length targets** (50–60 and 140–160 characters) are recommendations, not hard rules.

## 8. Deployment
1. Review the diff, then commit to a branch.
2. In the hosting provider, add the new environment variables. Changing production variables is your call; nothing here changes them.
3. Deploy to staging first:
   - Sign in.
   - Generate one article.
   - Import one DOCX.
   - Search stock photos.
   - Run the originality check.
   - Confirm that publishing an AI article is blocked until the fact check is marked verified.
4. Deploy to production. No data migration is needed: collections and indexes are created on first use.
