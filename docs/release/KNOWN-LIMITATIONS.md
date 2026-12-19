# Known limitations — Community Edition v0.3.0

Nothing here is a secret and nothing here is a promise to fix by a date. This file is safe to publish alongside the source.

## Product

- OfficeRnD and Nexudus support manual resource previews and reviewed imports. Deskworks requires a compatible feed. Kisi supports a place check. No two-way sync. Live accounts remain unverified.
- Calendar subscriptions publish tour times one way. No invitation delivery or calendar writeback.
- No AI model is called anywhere. Reply drafts are templates filled from stored lead fields.
- No MCP server and no autonomous sending of email or SMS.
- Proposal PDFs render text as images using local fonts. Check the result before sending.
- The dashboard combines all locations. The location selector sets defaults for imports and spaces. Replies use the lead’s preferred location.
- Viewers have read access to workspace data. The role prevents writes but does not hide specific records or fields.

## Security and data

- Tenant isolation relies on Postgres row-level security plus a membership check in every API handler. The service role bypasses RLS, so a new handler that forgets `requireWorkspaceMember` is a tenant leak. Reviewed by test, not by an external auditor.
- No independent penetration test or security certification has been performed. Do not describe this release as certified.
- New vault entries require a server-only encryption key. Re-save older plaintext settings to encrypt them. See [installation](../INSTALL.md).
- The inquiry form's rate limit is held in memory per server instance; the lead-intake rate limit uses the database.
- New vault values use application encryption. Other data relies on your storage and transport configuration.

## Operations

- Concurrent edits to the same record require copying unsaved work and reloading. A CRM save batch commits atomically. External calls, such as outbound webhooks, are separate.

- `server/dev-server.js` is a development server. It has no TLS, no supervision and one process. Use a real Node host or Vercel for production.
- The production deployment shape assumes Vercel Hobby, which allows 12 functions. `web/tests/apiDeployability.test.mjs` fails if a 13th file is added under `api/`.
- Schedule the backup worker on a persistent host or use a managed database backup. Retention and offsite storage remain operator responsibilities.
- CI runs the standard browser tests and database checks. The live browser workflow uses a separate disposable local stack.

## Licensing

SellSpace Community is licensed under the Apache License, Version 2.0 (`Copyright 2026 SellSpace Community`). Inherited template provenance (`AgentLand Contributors`, MIT) is preserved in `NOTICE` and `docs/provenance/PROVENANCE.md`. Brand assets and SellSpace trademarks are not transferred by the software license.
