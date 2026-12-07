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

Update the Telegram, Instagram and WhatsApp links in `lib/content.ts`. Configure `MONGODB_URI`, `MONGODB_DB`, `ADMIN_SECRET` and `ADMIN_PASSWORD` for the admin dashboard. The default database name is `securr97`; set `MONGODB_DB` explicitly to use an existing database.

The supplied logo is in `public/brand/secure97-logo.png`. The SVG wrapper displays the artwork without its surrounding blank space. The matching brand icon is in `app/icon.png`.

The existing game artwork and lobby screenshot remain in `public`. Replace the lobby screenshot before publishing if it shows the previous brand. Analytics is configured in `app/layout.tsx`.

## New repository

```bash
git init -b main
git add .
git commit -m "Initial Secure 97 site"
```

Then connect your new `securr97` repository. Keep `.gitignore` so dependencies, build files and local environment secrets stay out of Git.
