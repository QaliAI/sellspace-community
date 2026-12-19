# Installing SellSpace Community Edition

SellSpace has two parts: a React frontend (`web/`) and serverless API handlers (`api/`), backed by a Supabase project (Postgres, Auth and the REST API). The Vite dev server alone runs the frontend only; sign-up, workspace provisioning, CSV import, lead intake and credential storage all need the API handlers too.

You do not need a SellSpace account, our Supabase project, our analytics or our Stripe account. Every service below is one you run or sign up for yourself.

## Requirements

- Node.js 22 or 24 and npm 10 or 11 (checked with Node 24.14.0 and npm 11.9.0)
- Either Docker (path A) or your own Supabase project (path B)

The first launch downloads npm packages and, for path A, Docker images. The demo requires no account or database. With no optional settings, a live install uses only the database you configure. Each operator owns their database, hosting, backups, and charges from optional services.

| Feature | Operator supplies | Default |
| --- | --- | --- |
| Support contact shown in Settings | `VITE_SUPPORT_EMAIL` | Off |
| Workspace host routing | `VITE_WORKSPACE_HOST_SUFFIX` with your own domain suffix | Off |
| Custom hostname on Vercel | Credentials for your project and its `VERCEL_DOMAIN_CNAME_TARGET` | Register DNS separately with your own provider |
| Inquiry notifications | Your Resend key, verified sender, and recipient | Database capture only when configured |
| Stripe deposits and Twilio SMS | Your own workspace provider credentials. Stripe also needs the app's `APP_URL`. | Off |
| Automated backups | Your own hosting or database backup policy | Operator-managed |

```bash
npm ci
npm ci --prefix web
```

## Path A: everything on your machine (Docker)

This is the path the end-to-end test uses. It was run on 17 November 2026: sign-up, workspace provisioning, setup, lead creation, stage change, task, note and tour booking all persisted across a reload and a fresh sign-in, and a second workspace could not see the first.

```bash
npm run local:supabase
```

This starts Postgres, GoTrue (auth) and PostgREST in Docker with fresh random secrets. It initializes the database from `web/supabase_schema.sql` and all migrations, then serves it at `http://127.0.0.1:54321`. Keep it running. It writes the generated keys to `scripts/local-supabase/.env.local` (git-ignored). If local containers already exist, start refuses to overwrite them. Back up any data you need before running `npm run local:supabase -- --reset`.

In two more terminals:

```bash
npm run dev:api:local
```

```bash
npm run dev:local --prefix web
```

Open `http://127.0.0.1:5174/app`, choose to create a workspace, and sign up. Email confirmation is off in this local stack. `npm run local:supabase:stop` removes the containers and their data.

## Path B: your own Supabase project

1. Create a Supabase project you control. Do not reuse a production project to try SellSpace.
2. In the SQL editor of an **empty** project, run `web/supabase_schema.sql`. It already contains everything in the migrations. On a project created from an older schema file, run each file in `web/supabase/migrations/` in filename order instead (details: `docs/public/DATABASE-DEPENDENCIES.md`).
3. Copy `web/.env.example` to `web/.env.local` (frontend) and to `.env` at the repository root (API), and fill in your project's URL, anon key and service-role key. Keep the service-role key in the root API file and off the `VITE_` variables. Set `APP_URL` on the server to your app's origin for team links and Stripe returns. Inquiry notifications require `RESEND_API_KEY`, `RESEND_FROM_EMAIL` and `LEAD_NOTIFY_EMAIL` from your own setup.
4. Run the API and the frontend:

```bash
npm run dev:api
```

```bash
SELLSPACE_API_PROXY=http://127.0.0.1:3001 npm run dev --prefix web
```

In PowerShell, set `$env:SELLSPACE_API_PROXY = 'http://127.0.0.1:3001'` before running `npm run dev --prefix web`.

For a hosted install, enable email confirmation in Supabase Auth. Set the site URL and add your full CRM URL, such as `https://crm.example.com/app`, to the allowed redirect URLs. Check sign-up and a team invitation with two test accounts before adding staff.

For sign-ups outside your Supabase team's email addresses, configure SMTP on your own project. The [Supabase test mail service](https://supabase.com/docs/guides/auth/testing-auth-flows) only delivers to your team and applies a low project-wide mail limit.

`server/dev-server.js` is a development server. For production, deploy the repository to Vercel (it fits the free Hobby plan's 12-function limit; `vercel.json` holds the build and rewrites) and set the server variables there, or run the handlers behind a Node host and reverse proxy you manage.

## First steps in the CRM

- The setup wizard names your brand and first location. Use the separate demo for sample data.
- Import real data under **Import & Migration**. `docs/demo/community-sample-leads.csv` is a safe synthetic file to try.
- Use **Leads → Export CSV** to download the visible results after applying search and filters. Use a database backup for full workspace data.
- In **Team**, make an invitation link and send it to the intended operator. Ask them to use the same email address when signing in or creating their account.
- Website forms: create an ingestion credential (owner or admin) and post leads to `/api/webhooks/leads`. See the README.
- Provider credentials (OfficeRnD, Nexudus, Deskworks, Kisi, Twilio, Stripe) are entered under **Integrations** and stored on the server. Review provider access below before enabling an integration.

## Checks

```bash
npm run test:api
npm run lint --prefix web
npm run build --prefix web
npm run validate:imports --prefix web
npm exec --prefix web -- playwright install chromium
npm run test:e2e --prefix web
```

With the local stack running (path A), two more suites run against a real database:

```bash
cd web && LIVE_E2E_BASE_URL=http://127.0.0.1:5174 npx playwright test golden-live
```

```bash
RLS_TEST_DATABASE_URL=<LOCAL_DB_URL from scripts/local-supabase/.env.local> npm run test:rls
```

In PowerShell, assign `$env:LIVE_E2E_BASE_URL = 'http://127.0.0.1:5174'` or `$env:RLS_TEST_DATABASE_URL = '<the disposable database URL>'` before running the corresponding test.

Community CI also verifies a fresh install with email confirmation. It runs Postgres, GoTrue, PostgREST and Mailpit on a disposable runner with synthetic accounts. No hosted project, SMTP credentials, or real recipient is needed. To reproduce locally, start a fresh stack using `npm run local:supabase -- --confirm-email`, start the API and web as above, and set `LIVE_E2E_MAILPIT_URL=http://127.0.0.1:54324` alongside `LIVE_E2E_BASE_URL` before running the live suite.

`test:rls` **wipes the public schema** of the database it is given and refuses any host other than localhost. Run it only against the disposable local stack.

## Customizing your install

- CRM views live under `web/src/crm/`. `web/src/CrmPortal.tsx` wires them to persisted workspace data and `web/src/crm/persistence.js` maps UI records to SQL columns.
- Add database changes in `web/supabase/migrations/` and update the baseline schema for new installs. Keep new records workspace-scoped and include policies and explicit grants.
- Vercel and the local API runner share the routes in `vercel.json`. `server/auth.js` contains the workspace authorization helpers. Use CSV or the workspace-scoped intake API for importing leads.

## Upgrading

1. Back up the database (below).
2. Pull the new version, then `npm ci` and `npm ci --prefix web`.
3. Apply any migration in `web/supabase/migrations/` that your database has not had, in filename order. Migrations in this repository are written to be safe to re-run, but read each one first.
4. Redeploy the API and frontend together. Run `npm run test:api` before deploying.

## Provider credentials

Before saving provider settings, generate a key once with `node -e "console.log(require('node:crypto').randomBytes(32).toString('base64'))"`. Store it as `SELLSPACE_VAULT_KEY` on the API server only. Use the same value across deployments of this installation. Never commit it, prefix it with VITE or replace it without re-encrypting the records. Losing the key prevents reading encrypted settings.

New saves encrypt each provider field with AES-256-GCM. Existing plaintext fields remain readable until a workspace owner saves the integration settings again. Earlier backups still contain those values. The outbound webhook URL is a separate branding setting and is outside this vault.


### Optional connections

- Under **Integrations**, owners can save keys. Owners and admins can preview resources. For [OfficeRnD](https://developer.officernd.com/reference/resourcescontroller_getitems_apiv2), grant the app `flex.space.resources.read` and enter your organization slug. For [Nexudus](https://learn.nexudus.com/rest-api/spaces/get-resources.md), use a resource-read bearer token and replace it when it expires.
- Select a resource and confirm its type, availability, capacity and monthly rate for the default location. The source stays unchanged. Provider access has been tested with fixtures only.
- Deskworks requires a site-specific feed. Pin `DESKWORKS_INVENTORY_URL` to an HTTPS endpoint under `satellitedeskworks.com` or `mydeskworks.com`. The hostname entered in the vault must match exactly. This adapter expects bearer authentication and a JSON array of objects with `id`, `name`, `type` and `capacity` fields. Use CSV unless your provider confirms this contract.
- [Kisi](https://docs.kisi.io/platform/apis/get_started/add_necessary_headers/) checks whether your API key can read a specific place. No access commands are sent.
- **Tours → Subscribe to tour calendar** generates a URL for one staff account. Subscribe by URL in your calendar app. Times follow the calendar's local time zone. Updates run one way at the calendar provider's refresh interval. The feed contains times and anonymous event IDs. Protect the URL like a password, redact query strings from logs, and revoke or rotate it if shared. Removing a member deletes their subscription.
- Viewers can read workspace data including contact details. Only grant this role to trusted staff. Reload after role changes. Database policies apply immediately.

## Backup and restore

Hosted Supabase operators should enable the provider's scheduled backups and use its managed restore process. The following tools target self-managed installations. They require matching Postgres tools, Supabase roles and a trusted administrator with privileges to restore ownership and grants. The archive includes both `auth` and `public`. Keep the vault key, server settings and any external files separately.

Set standard Postgres environment settings including `PGDATABASE` and a protected password file, or set `SELLSPACE_PG_CONTAINER=sellspace-local-db` for the disposable local stack. Set `SELLSPACE_BACKUP_DIR` to a private encrypted volume outside the source tree. Archives contain accounts and customer data.

- `npm run backup` writes a timestamped custom archive and checks its table of contents before publishing the filename.
- `npm run backup:watch` runs immediately and every 24 hours. Configure `SELLSPACE_BACKUP_HOURS` between 1 and 168. Run under a process supervisor on an always-on host. Monitor nonzero exits. Set retention and offsite replication on your storage provider. A Vercel deployment alone cannot run this worker.
- For a drill, use a separate test cluster with the same Supabase roles and extensions. Set `SELLSPACE_RESTORE_DB=sellspace_restore_drill1` to a new name, then `npm run restore -- /path/to/archive.dump`. The utility refuses to reuse an existing database. Only restore trusted archives. Compare account, membership, lead and proposal counts. Verify policies, sign-in and workspace access before switching traffic.
- CI exercises a restore into a fresh database on the disposable Docker stack. Never use the disposable stack's reset or stop command on data you need.

## Large lists

Run `node scripts/benchmark.mjs 50000` for a synthetic calculation, search, sort and export check. The client retrieves records in pages and retains workspace data in memory. Measure your network and device limits before a large migration.
