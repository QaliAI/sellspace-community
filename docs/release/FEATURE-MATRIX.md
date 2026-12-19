# Feature matrix

Updated 19 December 2026. Statuses: VERIFIED (an automated test or a recorded run exercised it against the stated backend), PARTIAL, NOT TESTED, NOT BUILT.

"Local stack" means `npm run local:supabase`: real Postgres, GoTrue auth and PostgREST in Docker, with the real schema, migrations, RLS policies and API handlers. It is not a hosted Supabase project and not production.

| Capability | Status | Evidence and limits |
| --- | --- | --- |
| Account creation and sign-in | VERIFIED on local stack | `web/tests/golden-live.spec.ts`: sign-up, then sign-in from a fresh browser. The confirmation-enabled suite verifies the message through a disposable Mailpit inbox. |
| Workspace provisioning | VERIFIED on local stack | Same test. `/api/sync?action=provision` creates the workspace, owner membership and first location with the service role, and returns an existing workspace instead of creating a second one. |
| Team invitations | VERIFIED on local stack | `golden-live.spec.ts` creates an invitation and signs in from the copied link. Tokens expire after seven days and are stored as hashes. Staff share the links manually. |
| New user accepting an invitation | VERIFIED by unit test | An invited person joins the inviting workspace and no workspace is provisioned first (`workspaceInvite.test.mjs`). This was the orphan-workspace defect. |
| Existing user accepting an invitation | VERIFIED on local stack | `golden-live.spec.ts` verifies that an existing user signs in to the inviting workspace and keeps their original workspace. |
| Expired, withdrawn, reused and wrong-email invitations | VERIFIED by unit and database tests | `team.test.mjs` covers withdrawal. `rls.db.test.mjs` covers expiry, wrong email and single-use acceptance. |
| Role management | VERIFIED on real Postgres | Only owners can change roles. Admins can remove operators and viewers. Permission checks and membership writes run inside the same transaction. |
| Concurrent last-owner demotion or removal | VERIFIED on real Postgres | `rls.db.test.mjs` runs two concurrent database sessions and checks that one owner remains. |
| Workspace switching | VERIFIED on local stack | `golden-live.spec.ts` switches between two memberships and checks that leads stay scoped. |
| Sign-out clears tenant state | VERIFIED by code review | `signOutEverywhereLocal` clears the session, mirrored `crm_*` records, the onboarding flag and the last-workspace id. Not exercised by an automated browser test. |
| Setup wizard | VERIFIED on local stack | Completes without the sample-import step; sample rows never reach a live workspace. |
| Locations, multi-location | PARTIAL | Created by provisioning and the wizard, persisted. The default location does not filter workspace-wide totals. The demo tests check preferred-location replies. |
| Leads: create, edit, qualification fields | VERIFIED on local stack | Product, capacity, budget, source saved and reloaded. Budget, contract, owner and referrer are stored in `customFields`. |
| Pipeline stage changes | VERIFIED on local stack | Stage select and the tour booking both persist the stage. Drag and drop shares the handler but has no browser drag test. |
| Tasks | VERIFIED on local stack | Created on the lead, shown after reload and fresh sign-in. |
| Notes and activity history | VERIFIED on local stack | Note saved to lead history and reloaded. |
| Tours | VERIFIED on local stack | Saved with date, time and type, confirmed in the database. |
| Proposals | VERIFIED on local stack | `golden-live.spec.ts` records a quote with a custom price and verifies it after reloading. Operators send their own quotes. PDF export is covered by the browser tests. |
| Dashboard metrics | VERIFIED by unit test | `crmMetrics.test.mjs`: counts, projected vs won revenue, tour conversion, stale deals, source performance, empty-workspace behaviour. Actual revenue is shown as not tracked. |
| Search, filters, sorting | VERIFIED by unit test | `crmMetrics.test.mjs` covers search fields, stage/source filters and every sort. |
| CSV import | VERIFIED on local stack | `golden-live.spec.ts` uploads the included CSV, stages and imports three records, then reloads and checks the saved leads. |
| CSV import formula injection | VERIFIED by unit test | `leadImport.test.mjs` covers cells beginning with `=`, `+`, `-` and `@`. |
| Export | VERIFIED on local stack (leads) | `golden-live.spec.ts` downloads one filtered row. `leadExport.test.mjs` covers spreadsheet formula protection. Use `pg_dump` for full workspace backups. |
| Tenant isolation (RLS) | VERIFIED on real Postgres | `rls.db.test.mjs` covers cross-tenant access, browser permissions, vault restrictions and team transactions with default table grants disabled. |
| Role-based access | PARTIAL | Owners manage the provider vault. Owners and admins manage intake credentials. The browser cannot access stored credentials. Viewers have read-only access enforced by Postgres and the API. |
| Website lead intake | VERIFIED for auth rules | Hashed, revocable, workspace-bound credentials; query-string keys refused; idempotency and 30/min database-backed rate limit (`webhookAuth`, `ingestApi`, `devServer`). Not run against the local stack. |
| Zapier / outbound webhooks | PARTIAL | Inbound uses the intake endpoint. Outbound posts to a URL the operator supplies; not tested. |
| OfficeRnD, Nexudus, Deskworks, Kisi | PARTIAL | Reviewed resource imports for OfficeRnD and Nexudus, configurable Deskworks feed, and a Kisi place check. Tested with fixtures only. |
| HubSpot, Pipedrive, generic CSV | VERIFIED for mapping | Import validation samples (`validate:imports`). |
| Twilio SMS | PARTIAL | Sends one staff-typed SMS when the workspace has Twilio credentials; no message sent in testing. |
| Stripe member deposits | PARTIAL | Checkout needs the workspace's Stripe key and the installation's `APP_URL`. The request is covered with a mock provider. |
| Calendar | VERIFIED on local stack | One-way feed creation, subscription and revocation. Third-party refresh intervals vary. |
| AI | NOT BUILT | No model provider is called. Reply drafts are templates filled from stored fields. |
| Demo workspace | VERIFIED | `/demo`, synthetic data, labelled, never writes to a database (`isSandboxWorkspace` gates every write). |
| Fresh install by a new developer | VERIFIED locally (path A) | `docs/INSTALL.md` path A was run end to end on Windows with Docker. Path B (hosted Supabase) not run. |
| Migration upgrade path | VERIFIED on real Postgres | The local suite applies the baseline and then every migration in order. Production migration approval is tracked separately. |
| Source and support links | VERIFIED by build and browser | Settings links to the public repository; point it at a fork with `VITE_PUBLIC_REPOSITORY_URL`. A support contact appears only when `VITE_SUPPORT_EMAIL` is set. |
