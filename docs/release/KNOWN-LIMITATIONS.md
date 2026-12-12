# Known limitations — Community Edition v0.1.0

Nothing here is a secret and nothing here is a promise to fix by a date. This file is safe to publish alongside the source.

## Product

- No live sync with OfficeRnD, Nexudus, Deskworks or Kisi. Credentials can be stored; the UI reports them as configured and unverified. CSV import is the supported path.
- No calendar sync. Tours are recorded in SellSpace only.
- No AI model is called anywhere. Reply drafts are templates filled from stored lead fields, and the CoPilot rules preview is local.
- No MCP server and no autonomous sending of email or SMS.
- Proposals can be saved but the tier comparison view is presentation only; there is no export to PDF.
- Locations exist and are provisioned, but switching between locations and per-location filtering are not covered by an automated test.
- Roles are owner, admin and operator. There is no read-only role; every member otherwise has full CRM rights except credential management.

## Security and data

- Tenant isolation relies on Postgres row-level security plus a membership check in every API handler. The service role bypasses RLS, so a new handler that forgets `requireWorkspaceMember` is a tenant leak. Reviewed by test, not by an external auditor.
- No independent penetration test or security certification has been performed. Do not describe this release as certified.
- Provider credentials in `operator_vault` are stored in plain database columns. RLS blocks browser access and only owners can write them, but anyone with a database dump or the service-role key can read them. Application-level encryption is not implemented.
- The inquiry form's rate limit is held in memory per server instance; the lead-intake rate limit uses the database.
- Data at rest and in transit is protected by whatever your database and hosting provider do. SellSpace does not add its own encryption layer.

## Operations

- `server/dev-server.js` is a development server. It has no TLS, no supervision and one process. Use a real Node host or Vercel for production.
- The production deployment shape assumes Vercel Hobby, which allows 12 functions. `web/tests/apiDeployability.test.mjs` fails if a 13th file is added under `api/`.
- No automated backup is included. Back up the `public` and `auth` schemas together; see `docs/INSTALL.md`.
- CI runs the standard browser tests and database checks. The live browser workflow uses a separate disposable local stack.

## Licensing

SellSpace Community is licensed under the Apache License, Version 2.0 (`Copyright 2026 SellSpace Community`). Inherited template provenance (`AgentLand Contributors`, MIT) is preserved in `NOTICE` and `docs/provenance/PROVENANCE.md`. Brand assets and SellSpace trademarks are not transferred by the software license.
