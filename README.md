# SellSpace Community

**Open-source CRM built specifically for coworking and flexible workspace operators.**

Run SellSpace locally or self-host it on your own infrastructure under the **Apache-2.0** license — with zero per-seat CRM tax, no vendor lock-in, and no SellSpace software subscription required.

---

## Why SellSpace Community?

Generic CRMs make coworking operators fight contact tables that do not understand private offices, dedicated desks, meeting rooms, tours, or occupancy. SellSpace gives community managers and sales teams a clean, focused daily workspace:

- **Today's Command Center** — unanswered inquiries, overdue follow-ups, upcoming tours, task queue, projected vs. won recurring revenue, and lead source performance.
- **Coworking Lead Desk** — searchable, filterable lead records with coworking qualification fields (product interest, required capacity, preferred location, move-in date, budget, contract term, source, broker/referrer, owner), tasks, notes, activity history, reply templates, and filtered CSV export.
- **Sales Pipeline Board** — drag-and-drop coworking Kanban board with core 7-stage view (expandable to all 13 granular stages) and weighted MRR forecasting.
- **Tours & Multi-Tier Proposals** — schedule in-person or virtual tours, log objections and spaces shown, and build Good / Better / Best suite quotes.
- **Spaces Inventory** — manage sellable private offices, dedicated desks, meeting rooms, event spaces, and virtual offices with real availability and occupancy tracking.
- **Multi-Tenant Security & Team Access** — Postgres row-level security (RLS) tested against a real database, plus atomic workspace invitations, roles (`owner`, `admin`, `operator`), and workspace switching.
- **CSV Migration & Website Lead Intake** — import from OfficeRnD, HubSpot, Pipedrive, or any spreadsheet with column mapping and rollback snapshots, plus hashed, revocable workspace webhook credentials (`POST /api/webhooks/leads`).
- **Interactive Demo** — explore `/demo` immediately with synthetic sample data (nothing saved to a database).

### What Is Intentionally Not in Community Edition

Community Edition is a lean, reliable self-hosted core. It does **not** include live two-way sync with OfficeRnD, Nexudus, Deskworks, or Kisi, calendar writeback, AI model calls, or managed cloud hosting. See the full evidence-backed breakdown in [docs/release/FEATURE-MATRIX.md](docs/release/FEATURE-MATRIX.md) and [docs/release/KNOWN-LIMITATIONS.md](docs/release/KNOWN-LIMITATIONS.md).

---

## Managed Cloud Hosting, Implementation & Paid Add-Ons

SellSpace Community is free to download, customize, and self-host under Apache-2.0.

If you want anywhere-access cloud hosting without managing Docker, Postgres backups, or migrations — or need custom integrations behind a managed firewall — our team offers paid services separately:

- **Managed Cloud Hosting** — hosted instance with TLS, automated daily Postgres + Auth backups, monitoring, upgrades, and custom domain branding.
- **Done-For-You Implementation & Migration** — data cleanup and migration from OfficeRnD, Nexudus, HubSpot, or spreadsheets, website form wiring, and team onboarding.
- **Custom Integrations & Private Add-Ons** — live two-way workspace software connectors, calendar sync, AI response/prospecting workflows, and bespoke operator reporting.

Contact **[ops@sellspace.ai](mailto:ops@sellspace.ai)** to scope managed hosting or implementation. Community use never requires a subscription or email address.

---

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

- `/` — Marketing overview
- `/app` — Coworking CRM workspace
- `/demo` — Labelled sample console
- `/community` — Community Edition & managed services overview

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
