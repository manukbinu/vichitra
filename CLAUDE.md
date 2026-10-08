# Vichitra Ink — website + admin portal

Temporary-tattoo studio in Bengaluru. Brand message: **freedom to change** —
"Today Agni. Tomorrow Chandra. Another day, Kaal." Full plan: `docs/IMPLEMENTATION-PLAN.md`.

## Hard rules

- **No database. No Lambda. No servers.** All content = 3 JSON files + images in S3
  (`content/settings.json`, `content/gallery.json`, `content/posts.json`, `media/**`).
  Locally the same layout lives in `.local-content/`. Key layout: `packages/shared/src/paths.ts`.
- **Temporary tattoos only.** Never write copy that implies permanence ("permanent", "forever",
  "lifetime", "never fades"…). `findPermanenceWording()` in shared enforces this in tests.
  Unknown facts (how long it lasts, address, hours) are placeholders the owner confirms;
  customers must never see a literal "X–Y".
- **Every customer-visible string on the public site comes from `settings.json`** (or a
  design/post), except accessibility labels and the bundled fallback seed.
- **Booking = WhatsApp + call only.** Use `waLink()` / `telLink()` / `fillTemplate()` from
  `@vichitra/shared`. Phone: +91 89218 77347. Instagram: https://www.instagram.com/thenameisyash/
- **Never hard-code a domain.** vichitra.com is taken; the domain comes from `infra/config/prod.json`.
- Admin-supplied text is plain text: never `dangerouslySetInnerHTML`; links go through
  `safeHref()` at render even though they were validated on save.
- `apps/web` must not import `@aws-sdk/*`, `aws-amplify` or `@vichitra/devkit` (ESLint enforces).
- `packages/shared` stays pure TS (no React, no AWS SDK, no Node-only APIs).

## Layout

- `packages/shared` — zod schemas (source of truth), paths, seeds, WhatsApp/tel, IST time,
  post status, image keys/srcset, copy guard, `ContentStore` interface + memory store.
- `packages/devkit` — dev-only Vite plugin `vichitraLocal({role})`: serves `/content/*`,
  `/media/*`; for the admin also `/config.json` (mode "local") and the `/__local/*` write API
  (see the header comment in `packages/devkit/src/plugin.ts` for the exact HTTP contract).
- `apps/web` — public site (React 19, React Router 7, CSS Modules + tokens, motion).
- `apps/admin` — admin portal (React 19, React Router 7, TanStack Query, react-hook-form + zod,
  Tailwind v4 + shadcn-style components, Amplify v6 auth, AWS SDK v3 S3/CloudFront).
- `infra` — AWS CDK v2 (TypeScript, run with tsx). Zero Lambda / Custom resources (tested).
- `scripts` — deploy/seed/backup scripts run with `tsx`. Windows-safe: Node APIs only, no shell
  chaining, S3 keys always use `/`.

## Commands

- `npm run dev` — public site on http://localhost:5173 + admin on http://localhost:5174
  (local mode: no AWS needed; first run seeds demo content into `.local-content/`).
- `npm run seed:reset` (empty production seed) · `npm run seed:demo` (demo designs + placeholder images)
- `npm test` · `npm run typecheck` · `npm run lint` · `npm run build` · `npm run e2e`
- `npm run verify` — typecheck + lint + test + build + size. Run before any deploy.
- `npm run deploy:vercel` — client demo only (not production): public site + admin in browser-only
  demo mode (`VITE_ADMIN_DEMO=true`), with `.local-content/`, on the aliases in
  `infra/config/vercel-demo.json`.

## Conventions

- TypeScript strict, ESM, `.ts` extensions in relative imports inside packages.
- Times are ISO strings with `+05:30`; use helpers in `packages/shared/src/time/ist.ts`.
- Dev machine is Windows: write Node scripts, not bash; keep files LF (.gitattributes).
- Do not run `npm install` for new packages without being asked — dependencies are pre-installed.
