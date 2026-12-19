# Known limitations — Community Edition v0.2.1

Nothing here is a secret and nothing here is a promise to fix by a date. This file is safe to publish alongside the source.

## Product

- No live sync with OfficeRnD, Nexudus, Deskworks or Kisi. Credentials can be stored; the UI reports them as configured and unverified. CSV import is the supported path.
- No calendar sync. Tours are recorded in SellSpace only.
- No AI model is called anywhere. Reply drafts are templates filled from stored lead fields.
- No MCP server and no autonomous sending of email or SMS.
- Proposals can be saved but the tier comparison view is presentation only; there is no export to PDF.
- The dashboard combines all locations. The location selector sets defaults for imports and spaces. Replies use the lead’s preferred location.
- Roles are owner, admin and operator. There is no read-only role; every member otherwise has full CRM rights except credential management.

## Security and data

- Tenant isolation relies on Postgres row-level security plus a membership check in every API handler. The service role bypasses RLS, so a new handler that forgets `requireWorkspaceMember` is a tenant leak. Reviewed by test, not by an external auditor.
- No independent penetration test or security certification has been performed. Do not describe this release as certified.
- New vault entries require a server-only encryption key. Re-save older plaintext settings to encrypt them. See [installation](../INSTALL.md).
- The inquiry form's rate limit is held in memory per server instance; the lead-intake rate limit uses the database.
- Data at rest and in transit is protected by whatever your database and hosting provider do. SellSpace does not add its own encryption layer.

## Operations

- If a record changes in two sessions, the second writer gets a conflict warning. Copy any unsaved work before reloading. Changes across multiple tables are not one transaction.

- `server/dev-server.js` is a development server. It has no TLS, no supervision and one process. Use a real Node host or Vercel for production.
- The production deployment shape assumes Vercel Hobby, which allows 12 functions. `web/tests/apiDeployability.test.mjs` fails if a 13th file is added under `api/`.
- No automated backup is included. Back up the `public` and `auth` schemas together; see `docs/INSTALL.md`.
- CI runs the standard browser tests and database checks. The live browser workflow uses a separate disposable local stack.

## Licensing

SellSpace Community is licensed under the Apache License, Version 2.0 (`Copyright 2026 SellSpace Community`). Inherited template provenance (`AgentLand Contributors`, MIT) is preserved in `NOTICE` and `docs/provenance/PROVENANCE.md`. Brand assets and SellSpace trademarks are not transferred by the software license.
