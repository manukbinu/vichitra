# Vichitra Ink

Website and admin portal for **Vichitra Ink**, a temporary-tattoo studio in Bengaluru.
_Today Agni. Tomorrow Chandra. Another day, Kaal._

- **Public site** (`apps/web`) — React + Vite. The theme changes daily between Agni, Chandra and Kaal, and visitors can switch it with "Choose your skin". It has galleries, events and offers, and booking by WhatsApp or call.
- **Admin portal** (`apps/admin`) — upload designs, manage posts, and edit every text, the logo and contact details. Mobile-first.
- **No database, no servers:** content is 3 JSON files plus images in S3. Hosting is S3 + CloudFront; admin login is Cognito.

## Run it locally (no AWS needed)

Requires Node 24.

```bash
npm ci
```

```bash
npm run dev
```

- Site: http://localhost:5173
- Admin: http://localhost:5174. Click "Sign in (local mode)".

Admin edits are written to `.local-content/` and show on the local site. Reset the content with `npm run seed:demo` (demo designs) or `npm run seed:reset` (the empty launch content).

## Checks

```bash
npm run verify
```

This runs typecheck, lint, the unit tests (shared, devkit, web, admin, infra), both builds, and the JS size budget.

## Docs

- [docs/DEPLOY.md](docs/DEPLOY.md) — AWS from zero to live, attaching a domain
- [docs/ADMIN-GUIDE.md](docs/ADMIN-GUIDE.md) — for the studio owner
- [docs/OWNER-CONFIRMATIONS.md](docs/OWNER-CONFIRMATIONS.md) — facts only the owner can confirm (domain, address, how long tattoos last…)
- [docs/RUNBOOK.md](docs/RUNBOOK.md) — lost phone, restore content, stale content
- [docs/IMPLEMENTATION-PLAN.md](docs/IMPLEMENTATION-PLAN.md) — architecture and decisions
