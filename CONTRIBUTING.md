# Contributing to SellSpace

SellSpace Community Edition accepts issues and pull requests for the coworking CRM. The earlier Agency agent contributing guide is preserved at `docs/provenance/INHERITED-AGENCY-CONTRIBUTING.md` and does not apply to this product.

## Before you open a pull request

- Do not commit secrets, customer exports, or production data.
- Do not make the private repository public.
- Do not deploy to sellspace.ai from a contribution.
- Keep demo data labeled, and do not return invented provider records as success.
- Add or update a test when you change authorization or a persistence path.
- Run `npm run test:api` and `npx tsc -b` in `web/`.

## Reports

Use the bug report template. Security reports go through [SECURITY.md](SECURITY.md), not a public issue.

## Code of conduct

Be respectful, keep discussion on the product, and do not post other people's personal data. Harassment and credential leaks are grounds for closing a contribution.
