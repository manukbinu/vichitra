# Vichitra Ink — Public Website + Admin Portal (React, AWS S3)

## Context

Vichitra Ink ("Perfectly Different") is a **temporary**-tattoo studio in Bengaluru. Claude Code builds (no site builder):

- **Public site** (planned vichitra.com) built around **freedom to change**: _"Today Agni. Tomorrow Chandra. Another day, Kaal."_
  - Galleries for Agni / Chandra / Kaal, events / announcements / offers / discounts.
  - WhatsApp + call booking on +91 89218 77347, Instagram instagram.com/thenameisyash, placeholder address.
- **Admin portal** (planned admin.vichitra.com) where the owner uploads category images, manages events/offers, and edits the logo, contacts and **every** customer-visible string.
- React (Vite + TS), static hosting on AWS S3 (+ CloudFront). The project folder is empty.

### Decisions (user-confirmed)

| Topic           | Decision                                                                                                                                                                                                                 |
| --------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Booking         | WhatsApp + call only (pre-filled message per design). No form backend.                                                                                                                                                   |
| Content storage | **No database of any kind** (no DynamoDB, RDS, Firebase or Supabase). All site content is **3 plain JSON files + image files in an S3 bucket**. The admin app edits those files directly. No Lambda, no API, no servers. |
| Admin login     | AWS Cognito. It is AWS's managed sign-in service and only holds the 1–2 admin accounts. No content is stored there, and it is not a database we build or run.                                                            |
| Domain          | Not bought yet. Deploy on `*.cloudfront.net` first, then attach the domain later via config only.                                                                                                                        |
| Tattoo type     | Unknown, so neutral placeholder copy (structured, never shows a literal "X–Y" to customers).                                                                                                                             |

### ⚠ Findings to act on (from design research, 7–8 Oct 2026)

1. **`vichitra.com` is already registered by someone else** (GoDaddy, since 2011). `vichitraink.com` was unregistered.
   All hosts come from `infra/config/prod.json`, and code never hard-codes a domain. The owner must pick and buy a domain (recommended: Route 53 registrar, which creates the hosted zone automatically).
2. `instagram.com/thenameisyash` looks like a personal account. Confirm it's the studio account.
3. Brand spelling: the user wrote "Vichithra", the logo says "VICHITRA INK". Default is **"Vichitra Ink"**, editable in admin.
4. The logo is on a white background. Claude makes a transparent SVG default (mark + full logo). The owner should supply the original file.

---

## Architecture

```
Visitors ─▶ CloudFront "site" ─┬─ default, /assets/*  ─▶ S3 site bucket     (React public app)
                               ├─ /content/*.json      ─▶ S3 content bucket  (settings/gallery/posts)
                               └─ /media/*             ─▶ S3 content bucket  (images, immutable)
Owner   ─▶ CloudFront "admin" ───────────────────────▶ S3 admin bucket     (React admin app)
           admin app ─ Cognito User Pool (SRP login, TOTP MFA) ─▶ Identity Pool ─▶ temp IAM creds (1h)
                     ─ signed S3 GET/PUT (If-Match ETags) ─▶ content bucket
                     ─ CreateInvalidation /content/* ─▶ site distribution (instant publish)
```

- **Region:** ap-south-1 (Mumbai). The ACM cert is in us-east-1, and only once a domain exists.
- **Buckets:** 3 private buckets with Block Public Access and OAC. The admin's credentials can touch **only** the content bucket.
- **Zero Lambda:** a CDK test asserts zero `AWS::Lambda::Function` and zero `Custom::*` resources. These CDK features are banned: `BucketDeployment`, `autoDeleteObjects`, `crossRegionReferences`, `DnsValidatedCertificate`, `addEventNotification`, `logRetention`.
- **Cost:** about ₹10–15/month before the domain; about ₹160–180/month after it (Route 53 zone + .com averaged), plus GST. CloudFront's always-free tier (1 TB / 10M requests) covers traffic. PriceClass_200 is required, because 100 excludes India.

### Where the content lives: files in S3, no database

Every editable thing on the site (logo, contacts, texts, gallery list, events/offers) is stored in **three JSON files**. Images are stored as **image files**.

- The public site downloads these files from CloudFront and renders them.
- The admin portal reads a file, changes it, and uploads it back.
- Backups are just copies of these files (S3 versioning plus a "Download backup" button).

The layout is defined once in `packages/shared/src/paths.ts`, which infra, admin, web and scripts all import:

```
content/settings.json   brand, contact, socials, facts, home copy, categories, FAQ, SEO, footer, theme
content/gallery.json    designs[] (+ per-category code counters), loaded lazily by the web app
content/posts.json      events / announcements / offers / discounts
media/{designs|posts|brand|site}/{yyyymmdd}-{nanoid10}/{w}.{webp|jpg|png}   immutable, never overwritten
```

- **Saving:** saves go live immediately, with no publish pipeline. Items have a per-item **Published** switch.
- **Drafts are not secret:** drafts and scheduled posts are filtered on the client, and the editor says so.
- **Concurrency:** every JSON write uses `If-Match: <etag>`, or `If-None-Match: *` on first create.
  - On 412/409, refetch. If another section changed, reapply the change silently. If the same section changed, show the dialog "Changed on another device: Keep mine / Load theirs".
  - On 404 (delete marker), show "deleted elsewhere, reload".

### Caching

| Object                           | Cache-Control on upload               | CloudFront                                                                            | Freshness                                                                                                                 |
| -------------------------------- | ------------------------------------- | ------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------- |
| `/assets/*` (hashed)             | `public, max-age=31536000, immutable` | CachingOptimized                                                                      | new hash per build                                                                                                        |
| HTML shells, admin `config.json` | `no-cache`                            | html policy (0/300/1y)                                                                | deploy invalidates `/*` (1 path)                                                                                          |
| `/content/*.json`                | `public, max-age=0, s-maxage=60`      | 0/60/300, no query string in the cache key; viewer override `Cache-Control: no-cache` | admin calls `CreateInvalidation ["/content/*"]` (debounced 1s) after saves, so changes show instantly; ≤60s if that fails |
| `/media/*`                       | `public, max-age=31536000, immutable` | CachingOptimized                                                                      | unique keys; on delete, invalidate `/media/<kind>/<dir>/*` (photo-consent removal)                                        |

### Security (infra)

**Cognito**

- Essentials tier, which is free up to 10k MAU.
- Self-signup off, email sign-in.
- **MFA REQUIRED, TOTP only** (no SMS). Admin credentials could otherwise change the WhatsApp number and hijack bookings.
- Refresh token 30 days, token revocation on.
- Users are invited by Cognito email, so the temporary password never passes through the terminal.
- Two admins: the owner and the developer, so the developer can reset MFA with `AdminSetUserMFAPreference`.

**Identity Pool**

- Authenticated identities only.
- **Token-based** role mapping from the `admins` group, with ambiguous results set to Deny.

**Editor IAM role (least privilege)**

- Allowed:
  - GetObject on `content/*.json` and `media/*`
  - PutObject on `content/*.json` only with `s3:if-match` or `s3:if-none-match`
  - PutObject on `media/*.{webp,jpg,png}` only with `if-none-match`
  - DeleteObject on `media/*`
  - `cloudfront:CreateInvalidation` on the site distribution only
- Explicit Deny: non-STANDARD storage class and SSE-C.
- Not granted: ListBucket, DeleteObjectVersion, ACL actions. As a result, nothing can be permanently destroyed.

**Content bucket**

- Versioning on.
- Lifecycle: content noncurrent versions expire at 365 days (keep the newest 30); media at 90 days; abort incomplete multipart uploads after 1 day.
- CORS for the admin host(s) only: GET/HEAD/PUT/DELETE, `ExposeHeaders: ETag, x-amz-version-id`. No localhost on prod.

**Response-header policies** (each CSP must stay ≤1,783 chars; a synth-time check fails the build otherwise)

- Site: HSTS, nosniff, `X-Frame-Options: DENY`, Referrer-Policy, Permissions-Policy, and this CSP:
  `default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; frame-src https://www.google.com; object-src 'none'; base-uri 'self'; form-action 'none'; frame-ancestors 'none'`
  - Fonts are self-hosted, so the CSP has no Google Fonts entries.
- Admin: the same, plus `connect-src` for the Cognito IdP/identity endpoints, the content bucket host, `cloudfront.amazonaws.com` and the site host. Also `X-Robots-Tag: noindex`.
- `/content/*` and `/media/*`: `default-src 'none'; sandbox` + nosniff. Even a malicious upload can't execute script on the site's origin.
- **No SVG uploads** (raster only).

**Avoiding a CloudFormation circular dependency**

- Build the bucket host string for CORS/CSP from config literals (`${bucketName}.s3.${region}.amazonaws.com`), never from bucket tokens.

### Routing

**Site CloudFront Function (viewer-request)**

- `www` → 301 to the apex.
- `*.cloudfront.net` → 301 to the canonical host, once a domain is enabled.
- `/agni|/chandra|/kaal|/events|/contact` (with an optional trailing slash) → `/<route>/index.html`, the per-route shells.
- Everything else passes through, with the query string serialized.

**Site distribution error responses**

- 403 and 404 → `/404.html` with **status 404** (TTL 10s), so there are no soft-404s.

**Admin function**

- Any path without a file extension → `/index.html`.

---

## Repo layout (npm workspaces, Node 24, TypeScript ~6.0, Vite 8, React 19, zod 4)

```
apps/web/        public site (React Router 7, CSS Modules + tokens.css, motion/react, Fontsource)
apps/admin/      admin (React Router 7, TanStack Query 5, react-hook-form + zod, Tailwind v4 + shadcn/ui,
                 @dnd-kit, aws-amplify v6 auth only, @aws-sdk/client-s3 & client-cloudfront, immer, sonner)
packages/shared/ zod schemas, paths.ts, seed + demo seed, whatsapp.ts/tel.ts, time/ist.ts, posts/status.ts,
                 images/{keys,srcset}.ts, copy/permanenceGuard.ts, storage/{types,memory,contract}.ts  (no React/DOM)
packages/devkit/ dev-only Vite plugin: serves /content + /media from .local-content/, /__local write API
                 (MD5 ETags, 412 on mismatch, path-traversal guard), admin /config.json for local mode
infra/           CDK v2 app (tsx): bin/vichitra.ts, lib/{vichitra-stack,cert-stack}.ts,
                 constructs/{private-bucket,content-store,static-site,cache-policies,security-headers,admin-auth,budget}.ts,
                 functions/{site,admin}-viewer-request.js, config/prod.json, test/infra.test.ts
scripts/         tsx, Windows-safe (POSIX S3 keys, no shell chaining): deploy-infra, deploy-web, deploy-admin,
                 deploy-seed, admin-create-user, backup-pull, content-restore, validate-content, seed-reset, seed-demo
docs/            DEPLOY.md, ADMIN-GUIDE.md, OWNER-CONFIRMATIONS.md, RUNBOOK.md, IMPLEMENTATION-PLAN.md
CLAUDE.md        copy rules (temporary only), Windows rules, no-Lambda rule, run `npm run verify` before deploy
```

**Config**

- Admin: fetches `/config.json` at runtime (region, pool/client/identity IDs, bucket, site distribution ID, site URL). `deploy:admin` writes it from CloudFormation `DescribeStacks`, so attaching a domain needs no rebuild.
- Public site: no runtime config. `deploy:web` post-processes the build:
  - route shells (`/agni/index.html` etc.) with per-route title, description, canonical, OG tags and JSON-LD, rendered from the **live** `content/settings.json`;
  - `robots.txt` and `sitemap.xml`;
  - `noindex` plus `Disallow: /` while no domain is set.
- Lint guard: `apps/web` may not import `@aws-sdk/*` or `aws-amplify`. Dev-only code (LocalAuth, the devkit store) is gated behind `import.meta.env.DEV`, and a post-build test greps `dist` to confirm it isn't shipped.

---

## Content file formats: what each JSON file contains

Each file's shape is validated with zod v4 schemas in `packages/shared/src/schema/*`. Every field added after v1 needs a `.default()`.

**settings.json**

- `schemaVersion`, `meta.needsReview[]` (field paths awaiting owner confirmation)
- `brand {name, tagline, logoFull, logoMark}`. Null logos fall back to the bundled SVG. A logo without transparency is shown in a bone-coloured medallion.
- `contact`:
  - `phone` / `whatsappNumber` (E.164 `+918921877347`), `phoneDisplay`, email
  - WhatsApp templates `{general, design, post, custom}` with tokens `{brand} {code} {title} {category} {link} {date}`
  - `address {lines, city "Bengaluru", state, postalCode, showOnSite:false}`, `mapsUrl`, `mapEmbedUrl` (must be google.com/maps/embed)
  - `hours[7]` with `showOnSite:false` and `hoursNote: "By appointment – message us on WhatsApp"`
- `socials {instagram {handle, url}, others[]}`
- `facts`:
  - `longevity {minDays, maxDays, fallback}`. The site shows the fallback until both numbers are set.
  - `applicationTime {minMinutes, maxMinutes, fallback}`
- `home`:
  - `hero {eyebrow, subheadline, CTA labels}`
  - `brandMessage {heading, lines[{category, text}], closing}`. These drive the hero lines.
  - `manifesto`, `about`, `howItWorks.steps[]`, `whyTemporary.cards[]`, `instagramCta`, `visit` copy, `notFound` copy
- `categories[3]` (fixed ids `agni|chandra|kaal`): editable name, meaning, tagline, description, `coverImage` (also the hero visual for that theme), visible, order.
  - **Colours and Devanagari names are code constants**, which protects contrast and the font subset.
- `theme {mode: "daily"|"fixed", fixed}`
- `faq[] {id, q, a, visible}`
- `seo {siteTitle, titleTemplate, description, ogImage}`. The site URL comes from infra config and is read-only in admin.
- `footer {text, disclaimer: "We create temporary tattoos only."}`

**gallery.json**

- `counters {agni, chandra, kaal}`. Codes are never reused: `AG-001` / `CH-001` / `KL-001`.
- `designs[]`: `id, code, category, title, description, image, alt, tags[], note, featured, published, order, createdAt, updatedAt`.
- Warn at 500 designs, hard cap 800.

**posts.json**

- `posts[]`: `id, type (event|announcement|offer|discount), title, summary, body` (plain text, `pre-line`; no markdown, no HTML).
- More fields: `image`, `publishAt/startAt/endAt`, `allDay`, `venue`, `couponCode`, `discountLabel`, `terms`, `cta {kind: whatsapp|call|link|none, label, href(SafeLink)}`, `showInAnnouncementBar`, `pinned`, `published`.
- Cap: 150 posts.

**ImageAsset**

- `{path, ext, widths[], width, height, dominant, hasAlpha}`
- Widths: designs and posts `[480, 960, 1600]`; logos `[128, 256, 512]`; OG image a single 1200×630 JPEG.

**Shared logic**

- **`getPostStatus(post, now)`** returns Draft / Scheduled / Upcoming / Live / Expired. Times are stored as ISO with `+05:30`; IST has no DST, so no timezone library is needed. Both apps use it.
- **The announcement bar** shows the first live post flagged `showInAnnouncementBar`.
- **`SafeLink`/`HttpsUrl` validators** run in the admin on save **and** in the public site at render, per field and fail-closed. A bad link isn't rendered, so `javascript:` URLs are never trusted.
- **`permanenceGuard`** flags "permanent / forever / lifetime / never fade…" as a soft warning in admin and as a failing test over seeds and rendered shells. The allowlist covers only FAQ #1 and the footer disclaimer.

**Seeds**

- Prod seed: real phone and Instagram, placeholder address hidden, an empty gallery, a welcome announcement, FAQs, how-it-works, and the brand-message lines.
- `seed:demo` adds generated SVG placeholder designs per category, for local and e2e use only.

---

## Public site (apps/web) — design spec

**Concept: "Wear a different story."** The site behaves like the product: it changes its skin.

**1. Daily Skin**

- The default theme rotates daily: IST day index % 3 picks Agni, Chandra or Kaal. So "Today Agni." is literally true today.
- The admin can switch this to a fixed theme.
- `public/boot.js` sets `data-theme` before first paint, so there's no wrong-theme flash. It's an external file, which keeps the CSP strict.

**2. "Choose your skin" hero**

- An Agni / Chandra / Kaal radio group re-skins the whole page with a View Transition.
- The transition is an ink-bloom `clip-path: circle()` reveal from the tapped tab.
- Instant swap under reduced motion or where View Transitions aren't supported.

**3. Wear-off section**

- A design fades as it scrolls through the viewport (CSS `animation-timeline: view()`).
- Caption: "Let it fade. Then choose again."

**4. Theme tokens** (dark base, all text WCAG AA; the logo keeps its own gradient)

|            | Agni                       | Chandra           | Kaal      |
| ---------- | -------------------------- | ----------------- | --------- |
| `--bg`     | `#0F0805`                  | `#0A0E1C`         | `#060505` |
| `--text`   | `#FFF1E4`                  | `#EEF1FA`         | `#EAE2D3` |
| `--accent` | `#F7941D`                  | `#D9E0F0`         | `#EC5A70` |
| `--cta-bg` | gradient `#E8402A→#F7941D` | `#F2F4FA→#C9D3EA` | `#C21A36` |

Plus `bg-elev`, `text-muted`, `focus` and `glow` per theme. Ambient CSS-only effects: Agni embers, Chandra moon terminator, Kaal time-ring. All pause offscreen and are removed under reduced motion.

**5. Type and motion**

- Fonts: **Instrument Serif** (display), **Manrope Variable** (body), and **Tiro Devanagari Sanskrit** subset to अग्नि चन्द्र काल.
- All fonts are self-hosted.
- Motion uses `motion/react` LazyMotion, plus native View Transitions and CSS scroll timelines. No JavaScript scroll listeners.

**6. Pages**

- **Home**:
  - hero (brand-message lines ordered from today's theme, category cover visual, Book on WhatsApp / Explore designs)
  - manifesto
  - three category portals
  - featured-designs rail
  - how it works
  - why temporary (claims flagged ⚑)
  - events/offers strip (hidden when empty)
  - Instagram follow card
  - FAQ (`<details>`)
  - Visit (address/hours hidden until confirmed; click-to-load map facade)
  - footer with the "Temporary tattoos only" line
- **/agni, /chandra, /kaal** (one `CategoryPage`, forced theme):
  - tag-filter chips (state kept in the URL)
  - masonry built from known w/h, so there's no layout shift
  - `<dialog>` lightbox with a shareable `?d=AG-012` URL; Back closes it; keyboard and swipe navigation
  - **Book this design on WhatsApp** (pre-filled message with code and title)
  - empty state: "New {Category} designs are on the way – ask us on WhatsApp"
  - cross-link "Tomorrow, try Chandra →"
- **/events**:
  - Live now / Coming up / Past (collapsed), with type badges and IST dates
  - coupon code with a copy button
  - "Claim on WhatsApp"
  - status re-evaluated every 60s and on tab focus
- **/contact**: WhatsApp, Call and Instagram buttons; "Bookings by WhatsApp or phone only".
- **404**: Kaal theme. "This page faded away. Our tattoos do that too – on purpose."
- **Global**:
  - sticky header
  - floating split pill [Call | Book on WhatsApp] on mobile (dark glyph on `#25D366` for contrast)
  - links: `https://wa.me/918921877347?text=<encoded>` and `tel:+918921877347`

**7. Data loading**

- `index.html` preloads `/content/settings.json` and `/content/posts.json`.
- Fetches use `cache:'no-cache'`, so they revalidate by ETag.
- The last good copy is kept in localStorage.
- If the fetch fails, the bundled seed is used and Call/WhatsApp keep working.
- `gallery.json` loads on category pages, and when idle on Home.
- The `<Picture>` component builds srcset from widths, always sets width/height, uses the `dominant` colour as the placeholder, and lazy-loads by default.

**8. SEO and performance**

- Per-route shells with OG tags, so WhatsApp link previews work.
- `TattooParlor` JSON-LD with no fake street address.
- Sitemap and robots.
- `useMeta` hook for runtime titles.
- Budgets: LCP ≤2.5s (Slow 4G mobile), CLS ≤0.05, initial JS ≤120 KB gzipped (`size-limit` runs in `verify`).
- WCAG 2.2 AA.

---

## Admin portal (apps/admin) — mobile-first (owner likely uses a phone; installable web manifest)

**Sign-in**

- **Login**: Amplify `signIn` state machine covering first-login new password, TOTP setup (QR code) and TOTP code.
- **Forgot password**: by emailed code.

**Dashboard**

- Live-site link.
- "N details need your confirmation" checklist, driven by `needsReview`.
- Counts per category, live and upcoming posts.
- Quick actions: Upload designs, New offer, Edit contact.

**Gallery `/gallery/:category`** (Agni / Chandra / Kaal tabs)

- **Uploading**:
  - Drag-drop or phone picker, up to 20 files per batch, with a per-file progress queue.
  - The browser resizes each image (createImageBitmap in a Worker; EXIF orientation is applied and GPS stripped by re-encoding).
  - Variants are WebP, or JPEG q0.82 where Safari can't encode WebP.
  - Variants are uploaded 4 at a time with `If-None-Match:*`. One gallery commit per batch assigns codes from the counters.
- **Arranging**: dnd-kit reorder with touch and keyboard support, plus ↑/↓ buttons.
- **Bulk actions**: Publish, Hide, Feature, Delete. Delete has an 8s Undo, then deletes the variants and invalidates their media paths.
- **Edit sheet**: metadata fields, Replace image, WhatsApp message preview, "View on site".

**Posts**

- List with status chips and filters.
- Editor: IST date-time fields, coupon code, CTA, Pin, Duplicate (for recurring offers), Published switch.
- "Unpublished posts aren't secret" note.

**Settings** (one form per section, each with its own Save)

- Sections: Brand & logo, Contact & WhatsApp templates (with a "Test on WhatsApp" link), Hours & address visibility, Home copy, Categories, FAQ (sortable), SEO, Footer, Theme mode.
- Unsaved-changes guard (router blocker plus `beforeunload`).
- Soft permanence-wording hints.

**Account**

- Change password, re-pair TOTP, sign out everywhere.

**Maintenance**

- "Download backup" (all 3 JSON docs as one file) and "Refresh website now" (invalidation).

**Status toast after each save**

- "Saved – live on the website now." If the invalidation fails, it says "within about a minute" instead.

**How the admin saves (file read → edit → upload; no database)**

- `ContentStore` file interface with `S3ContentStore` (signed SDK calls; `requestChecksumCalculation:'WHEN_REQUIRED'`; JSON reads with `ResponseCacheControl:'no-store'`), `DevServerContentStore` (local) and `MemoryContentStore` (tests).
- `useDoc` / `useDocMutation` (TanStack Query + immer recipes + per-doc serial queue + strict zod parse before PUT).
- The admin refuses to save if the remote `schemaVersion` is newer than its own.

---

## Implementation milestones

**M0 — Repo bootstrap**

- `git init`, workspaces, `.nvmrc 24`, tsconfig base, ESLint (flat) + Prettier, `.gitattributes` (LF), simple-git-hooks.
- `CLAUDE.md`, and the plan copied to `docs/IMPLEMENTATION-PLAN.md`.
- Empty Vite apps on ports 5173/5174.
- **Accept:** `npm ci && npm run verify` passes in PowerShell and Git Bash.

**M1 — Shared core + seeds**

- Schemas, paths, seeds, whatsapp/tel, IST status logic, image keys/srcset, permanence guard, ContentStore + contract tests, `validate:content`.
- **Accept:**
  - All seeds parse.
  - The wa.me link encodes newlines and Hindi/Kannada text correctly.
  - Status tests pass under `TZ=UTC` and `TZ=America/Los_Angeles`, including the `allDay` 23:59:59 IST boundary.
  - No rendered string contains "X–Y".

**M2 — Public site on local content**

- devkit plugin, boot.js, tokens, fonts, all pages and sections, lightbox, empty/error states, route-shell/robots/sitemap generator.
- **Accept:**
  - Every route renders with both the empty prod seed and `seed:demo`.
  - Playwright (Chromium + iPhone WebKit) + axe pass with no serious issues on every route × 3 themes.
  - `size-limit` ≤120 KB.
  - Call/WhatsApp still work with the content fetch blocked.

**M3 — Admin in local mode**

- LocalAuth (dev only), devkit store, every screen above, image pipeline, conflict dialog, backup download.
- **Accept:**
  - Changing the brand name, phone, logo, a category cover and the longevity numbers shows on the local public site after reload.
  - A 12 MB JPEG produces 3 variants of ≤400 KB each.
  - Two tabs editing the same section show the conflict dialog.
  - Everything works at 375 px width.

**M4 — Infra + AWS adapters (synth only)**

- CDK stacks, constructs, CloudFront Functions, headers, IAM, budget alert (synth fails if no budget email), S3ContentStore + CognitoAuth (tested with `aws-sdk-client-mock`), deploy scripts.
- **Accept:**
  - `cdk synth` and the assertion tests pass: zero Lambda/Custom resources, Block Public Access everywhere, OAC, PriceClass_200, CSP ≤1,783 chars, JSON PUT needs if-match/if-none-match, no ListBucket/DeleteObjectVersion.
  - Unit tests for the CloudFront Functions pass.

**M5 — First AWS deploy** (needs your AWS account; browser steps are yours)

- Setup: account on the **Paid plan** (Free-plan accounts close after 6 months), root MFA, IAM Identity Center user, AWS CLI via winget, `aws sso login`.
- Deploy: `npm run bootstrap`, `deploy:infra`, `deploy:seed` (If-None-Match, never overwrites), `deploy:web`, `deploy:admin`, `admin:create-user` (owner + developer).
- **Accept:**
  - Both CloudFront URLs are live and noindexed.
  - `curl -I` shows the expected headers.
  - The owner logs in on a phone with TOTP.
  - An uploaded design appears on the site immediately.
  - `backup:pull` and `content:restore` work.

**M6 — Docs + handover**

- `DEPLOY.md` (zero to live, then attaching the domain), `ADMIN-GUIDE.md` (phone-first, Playwright screenshots), `OWNER-CONFIRMATIONS.md`, `RUNBOOK.md` (MFA reset, restore, stale content, cost alert).

**M7 — Real content + soft launch** (on the CloudFront URL)

- Owner uploads the real logo, covers and designs, and confirms the facts.
- **Accept:** `validate:content --remote` passes; a WhatsApp share of `/kaal` shows the correct preview.

**M8 — Domain attach** (once bought)

- Set `domain.enabled=true` and the apex in config, then run `deploy:infra -- --cert` (ACM cert in us-east-1, DNS validation).
- Then run `deploy:infra`, `deploy:web` and `deploy:admin`.
- No application code changes and no Cognito changes.

**Scope of this session**

- Claude implements **M0–M4 plus the M6 docs** fully locally. You can demo the complete site and admin to the owner before AWS exists.
- M5, M7 and M8 need your AWS account, domain purchase and owner input. Claude runs the commands once you've signed in.

## Verification

- `npm run verify` runs typecheck, lint, Vitest (shared/admin/web/infra), the size-limit check and the build.
- `npm run e2e`: Playwright web + admin on local content, with a fixed clock `2026-11-15T12:00+05:30` and axe checks.
- Run `npm run dev` and walk through the local loop:
  1. In the admin (5174), upload Kaal designs, create an offer that expires, and change the phone number.
  2. Reload the public site (5173): the theme, galleries, WhatsApp links and offer status are correct.
- Infra: `cdk synth` + assertion tests. After M5, run `curl -I` checks on the live URLs, a mobile Lighthouse run, and an owner login on a real phone.

## Owner confirmations (tracked in docs/OWNER-CONFIRMATIONS.md, surfaced in the admin checklist)

- **Domain** (vichitra.com is taken)
- **Instagram account**
- **Brand spelling**
- **Tattoo type**: method, how many days it lasts, application time, skin-safety and "no needles" claims
- **Address and hours**
- **Prices**: show or hide
- **Logo file**: the original
- **Client photos**: consent
- **Hero/cover photos**: three matched forearm shots, so the swap reads as "same person, new skin"
