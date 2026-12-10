# Secure 97

Next.js 16 landing page and admin dashboard. Package and new repository name: `securr97`.

## Run locally

```bash
npm install
npm run dev
```

Open http://localhost:3000. Use `npm run build` and `npm start` for production.

## Configuration

Set `NEXT_PUBLIC_SITE_URL` to the production website origin before building. It controls site links, canonical URLs, sitemap, robots and structured data; it defaults to http://localhost:3000 for development.

Update the Telegram and Instagram links in `lib/content.ts`. Configure `MONGODB_URI`, `MONGODB_DB`, `ADMIN_SECRET` and `ADMIN_PASSWORD` for the admin dashboard. The default database name is `securr97`; set `MONGODB_DB` explicitly to use an existing database.

All variables are listed in `.env.example`. Copy it to `.env.local` for development.

## CMS and AI content tools

The admin panel is at `/admin`.

- **Articles:**
  - A live word counter tracks the 800–1,000 word target. Publishing outside that range needs an editor or admin to confirm, and the override is logged.
  - Drafts autosave to the server every 15 seconds. Published articles are never autosaved.
  - Duplicate an article from the editor's ⋯ menu or from the article list.
  - Articles support figures with captions, tables, FAQs and a 21+ notice.
- **AI writer** (requires `OPENAI_API_KEY`):
  - Use "Generate with AI" in the editor, or go to `/admin/ai`.
  - The writer drafts from a brief, either as an outline first or as a full article, and covers metadata, FAQs and image ideas.
  - The AI tab rewrites selected text and generates meta, FAQs, headings, ALT text and SEO suggestions. Every result is a preview you accept or reject.
  - AI output is never published automatically. Articles marked as AI-assisted can only be published once an editor marks the facts as verified in the Checks tab.
- **Checks tab:**
  - A live SEO and quality checklist.
  - A factual-review sign-off.
  - An originality check that compares the article against every published article. An external check runs too when `PLAGIARISM_API_KEY` is set. No score is shown unless the provider returns one.
- **Document import:** PDF, DOCX, TXT, Markdown and HTML, up to 10 MB. Choose "Import original" or "Import & optimise with AI". DOC files are not supported; save them as DOCX first.
- **Stock photos:**
  - Pexels and/or Unsplash, from the media picker.
  - Pexels images are downloaded and converted to WebP. Unsplash images are hotlinked, as Unsplash's API terms require.
  - Photographer credit is added automatically.
- **SEO:**
  - `/admin/seo` lists duplicate and missing metadata.
  - `/sitemap.xml`, `/robots.txt`, `/llms.txt` and `/llms-full.txt` are generated from published, indexable articles.
- **AI limits:** admins set them in Settings → AI & integrations: per-minute and daily requests per user, a monthly token budget, and an on/off switch. Usage is recorded in the `ai_usage` collection.

The supplied transparent logo is in `public/brand/secure97-logo.webp`. The matching brand icon is in `app/icon.png`.

The existing game artwork and lobby screenshot remain in `public`. Replace the lobby screenshot before publishing if it shows the previous brand. Analytics is configured in `app/layout.tsx`.

## New repository

```bash
git init -b main
git add .
git commit -m "Initial Secure 97 site"
```

Then connect your new `securr97` repository. Keep `.gitignore` so dependencies, build files and local environment secrets stay out of Git.
