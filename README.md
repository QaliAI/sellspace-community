# SellSpace Community

**Open-source CRM built specifically for coworking and flexible workspace operators.**

Run SellSpace locally or self-host it on your own infrastructure under the **Apache-2.0** license — with zero per-seat CRM tax, no vendor lock-in, and no SellSpace software subscription required.

---

[Try the sample workspace](https://www.sellspace.ai/demo) · [Installation](docs/INSTALL.md) · [Release history](https://github.com/QaliAI/sellspace-community/releases)

![SellSpace daily dashboard with sample inquiries, follow-ups and tours](docs/release/screenshots/after-desktop-dashboard.jpg)

[Deploy your copy on Vercel](https://vercel.com/new/clone?repository-url=https%3A%2F%2Fgithub.com%2FQaliAI%2Fsellspace-community&env=VITE_SUPABASE_URL,VITE_SUPABASE_ANON_KEY,SUPABASE_SERVICE_ROLE_KEY,APP_URL&envLink=https%3A%2F%2Fgithub.com%2FQaliAI%2Fsellspace-community%2Fblob%2Fmain%2Fdocs%2FINSTALL.md)

The button opens the Vercel setup form. Prepare your Supabase project with [the installation guide](docs/INSTALL.md) first. Choose **Start walkthrough** in the demo for a guided tour without an account.

### Upgrading to 0.3.0

Back up your database. If upgrading from 0.2.0, apply [record revisions](web/supabase/migrations/20261219010000_record_revisions.sql) first. All 0.2.x installations must apply [workspace writes and access controls](web/supabase/migrations/20261219020000_workspace_writes.sql) before deploying the client and API together. Set the server-only vault key described in [the install guide](docs/INSTALL.md) before saving integration settings. Refresh all staff sessions after upgrading.

Review prices from previous space imports and compare older automatic proposal entries with your correspondence. The upgrade leaves historical quotes and activity untouched.

## New in 0.3.0

- Review and add OfficeRnD or Nexudus spaces. Confirm pricing and occupancy before saving. Deskworks needs a compatible feed. Kisi can verify place access.
- Invite a read-only viewer. Related CRM edits, imports and website intake use database transactions.
- Run scheduled backups and restore drills on your own infrastructure. See [backup and restore](docs/INSTALL.md#backup-and-restore).

## Why SellSpace Community?

Generic CRMs make coworking operators fight contact tables that do not understand private offices, dedicated desks, meeting rooms, tours, or occupancy. SellSpace gives community managers and sales teams a clean, focused daily workspace:

- **Today's Command Center** — unanswered inquiries, overdue follow-ups, upcoming tours, task queue, projected vs. won recurring revenue, and lead source performance.
- **Coworking Lead Desk** — searchable, filterable lead records with coworking qualification fields (product interest, required capacity, preferred location, move-in date, budget, contract term, source, broker/referrer, owner), tasks, notes, activity history, reply templates, and filtered CSV export.
- **Two sales pipelines** — memberships (drag-and-drop board, core 7-stage view expandable to all 13 stages, weighted MRR forecast) and meeting rooms & events (quote to booking, one-off values kept out of MRR). Lost reasons on every deal.
- **Tours & Multi-Tier Proposals** — schedule in-person or virtual tours, log objections and spaces shown, subscribe to tour times by URL, and export multi-tier quotes as PDFs.
- **Spaces Inventory** — manage sellable private offices, dedicated desks, meeting rooms, event spaces, and virtual offices with real availability and occupancy tracking.
- **Multi-Tenant Security & Team Access** — Postgres row-level security (RLS) tested against a real database, plus atomic workspace invitations, roles (`owner`, `admin`, `operator`, `viewer`), and workspace switching.
- **CSV Migration & Website Lead Intake** — import from OfficeRnD, HubSpot, Pipedrive, or any spreadsheet with column mapping and batch undo, plus hashed, revocable workspace webhook credentials (`POST /api/webhooks/leads`).
- **Interactive Demo** — explore `/demo` immediately with synthetic sample data (nothing saved to a database).

### What Is Intentionally Not in Community Edition

Community Edition is a lean, reliable self-hosted core. It does **not** include live two-way sync with OfficeRnD, Nexudus, Deskworks, or Kisi, calendar writeback, AI model calls, or managed cloud hosting. See the full evidence-backed breakdown in [docs/release/FEATURE-MATRIX.md](docs/release/FEATURE-MATRIX.md) and [docs/release/KNOWN-LIMITATIONS.md](docs/release/KNOWN-LIMITATIONS.md).

---

## Hosting and support

SellSpace Community is free to download, customize, and self-host under Apache-2.0.

The demo uses synthetic data. A live installation uses the operator’s own database and hosting. You own upgrades, backups, and any bills from optional services such as SMS, payments, or inquiry email. The install guide lists the settings that enable those services.

Use the [Community repository](https://github.com/QaliAI/sellspace-community) for releases and public issues. See the [security policy](SECURITY.md) for private reporting. Support is best effort.

---

## Put it online for your space

**[docs/DEPLOY.md](docs/DEPLOY.md)** walks through running SellSpace on your own Supabase and Vercel accounts in about 30 minutes. You bring your own database, hosting and keys; SellSpace never holds your data.

---

## Quick demo without a database

With Node 22 or 24, run `npm ci --prefix web` and `npm run dev --prefix web`, then visit `/demo` on the printed local address. Use sample records only. Refresh to reset.

## Quick Start (Local Docker — 3 Steps)

Full setup instructions (including hosted Supabase deployment, environment variables, upgrades, and backups): **[docs/INSTALL.md](docs/INSTALL.md)**.

### 1. Install dependencies and start the local Postgres + Auth stack

```bash
npm ci
npm ci --prefix web
npm run local:supabase
```

### 2. Start the API and frontend (in two terminals)

```bash
npm run dev:api:local
```

```bash
npm run dev:local --prefix web
```

### 3. Open the CRM

Open `http://127.0.0.1:5174/app` to create your workspace, or `http://127.0.0.1:5174/demo` for the synthetic sample console.

- `/app` — your workspace (sign in or create one)
- `/demo` — a labelled sample workspace with synthetic data, no account needed

Any other address opens `/app`.

---

## Running Tests

```bash
npm run test:api
npm run lint --prefix web
npm run build --prefix web
npm run test:e2e --prefix web
```

See [docs/INSTALL.md](docs/INSTALL.md) for the live Postgres RLS (`npm run test:rls`) and full local stack end-to-end (`golden-live`) suites.

---

## Website Lead Intake API

Create an ingestion credential from an owner or admin session (`/api/ingestion/credentials` rewrites via `vercel.json` to `api/vault.js` to stay within the 12-function Vercel Hobby limit):

```bash
curl -X POST "http://127.0.0.1:3001/api/ingestion/credentials?workspaceId=WORKSPACE_UUID" \
  -H "Authorization: Bearer ${USER_ACCESS_TOKEN}" \
  -H "Content-Type: application/json" \
  -d "{\"name\":\"Website form\"}"
```

Send inbound website leads with the returned token in the `Authorization` header (never in query strings):

```bash
curl -X POST http://127.0.0.1:3001/api/webhooks/leads \
  -H "Authorization: Bearer ${INGESTION_TOKEN}" \
  -H "Content-Type: application/json" \
  -H "Idempotency-Key: form-submission-001" \
  -d "{\"name\":\"Amina Diallo\",\"email\":\"amina.diallo@example.com\"}"
```

---

## Contributing

Bug reports, documentation improvements, and pull requests are welcome. See [CONTRIBUTING.md](CONTRIBUTING.md) and [CODE_OF_CONDUCT.md](CODE_OF_CONDUCT.md). Never include real member data or credentials in public issues.

## License & Trademarks

Licensed under the **Apache License, Version 2.0** (`Copyright 2026 SellSpace Community`). See [LICENSE](LICENSE), [NOTICE](NOTICE), [docs/public/LICENSING.md](docs/public/LICENSING.md), and [THIRD-PARTY-NOTICES.md](THIRD-PARTY-NOTICES.md).

SellSpace and SellSpace.ai are trademarks of their owner. The Apache-2.0 license does not transfer trademark rights.
