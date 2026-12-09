# Provenance

Status: **BLOCKED** for a public license decision. A person who can speak for the copyright has to make the final choice. This note is not legal advice.

## What is in this repository

SellSpace is a coworking CRM. The application code lives mainly in `web/src`, `api/`, `server/`, and `web/supabase_schema.sql`. The product is distinct from:

- `QaliAI/coworking-sales-engine` (Prospector)
- `QaliAI/coworkingspace-ai` (AI employees)
- `QaliAI/RubixAIAgency` (an earlier combined development repository)

Those trees were not modified for this candidate.

## Inherited notices

The root `LICENSE` is the MIT license and names "AgentLand Contributors" for 2025. That notice was already in the repository. It was not deleted and it was not replaced with a SellSpace copyright line.

These files came from the same inherited agent catalog and were moved, not deleted:

- `docs/provenance/INHERITED-AGENCY-README.md`
- `docs/provenance/INHERITED-AGENCY-CONTRIBUTING.md`
- `docs/provenance/INHERITED-AGENCY-CONTRIBUTING_zh-CN.md`
- `docs/provenance/INHERITED-AGENCY-SECURITY.md`
- `docs/provenance/INHERITED-AGENCY-PULL_REQUEST_TEMPLATE.md`

`AI_CONTEXT/` contains generated copies of source and internal notes. It is not part of the proposed public snapshot.

## License choice

MIT, Apache-2.0, and AGPL-3.0 were considered.

- A permissive license matches a consulting and implementation business that wants operators to self-host and hire the author for integration work.
- AGPL-3.0 would require network operators to offer source for their modifications. That may conflict with private customer deployments. It was not selected.
- Apache-2.0 adds an express patent grant and is reasonable if the owner wants that grant. It was not selected either.

No new license file was committed because the owner has not confirmed that they have the right to relicense the inherited portions, or which notice should accompany original SellSpace code.

## Trademarks

The SellSpace name, the SellSpace.ai domain, and the logo files under `web/public/brand/` are not granted by the MIT text. The logo component at `web/src/brand/BrandLogo.tsx` should stay in place. Do not redraw it in a public fork without permission.

## What a reviewer still has to decide

1. Who owns the original SellSpace application code.
2. Whether any file is copied from a third party under a license other than the inherited MIT notice.
3. Whether the inherited MIT notice can cover the whole tree.
4. The public repository name. `QaliAI/sellspace-community` was only a suggestion.
