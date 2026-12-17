# Security policy

Send suspected vulnerabilities through [GitHub private vulnerability reporting](https://github.com/QaliAI/sellspace-community/security/advisories/new). Use synthetic examples and omit customer data and live credentials. Use public issues for ordinary bugs and documentation.

This document is not a certification, penetration-test attestation, or statement that the application meets OWASP ASVS.

## What to expect

- Acknowledgement is a goal within 7 days. It is not a contractual SLA.
- Confirmed critical defects should get a fix on a private branch before any public release.
- Rotating a leaked credential is the owner's action. Deleting a file does not make a previously exposed secret safe.

## Current controls

- Ingestion secrets are SHA-256 hashed, bound to one workspace, and can be revoked.
- Query-string credentials are rejected.
- Webhook bodies are size-limited. Repeat requests with the same idempotency key do not create a second lead.
- Service-role access stays on the server.
- Provider sync, SMS, and checkout do not report success when the provider was not called.

Provider credentials stored in `operator_vault` are plain database columns protected by row-level security and server-only access. Application-level encryption is not implemented; treat a database dump or a service-role key as equivalent to those credentials. Known limitations are listed in [docs/release/KNOWN-LIMITATIONS.md](docs/release/KNOWN-LIMITATIONS.md).

The previous security policy described an unrelated agent catalog and is kept at `docs/provenance/INHERITED-AGENCY-SECURITY.md`.
