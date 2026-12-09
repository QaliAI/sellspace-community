# API and MCP — v0.1 deferral

Status: DEFERRED. No MCP server is included in this candidate, and none should be described as operational.

## What exists

The Node handlers under `api/` are Vercel-style request functions. Workspace routes use `server/auth.js` (`requireUser`, `requireWorkspaceMember`) and the Supabase service role on the server. The service role bypasses row-level security, so every handler must check membership itself.

Lead intake is the exception that does not use a user session. `POST /api/webhooks/leads` and `POST /api/webhooks/radar` require an `ss_ing_` credential stored as a SHA-256 hash in `ingestion_credentials`. The workspace comes from that credential.

`POST /api/ingestion/credentials` creates and revokes those credentials for workspace owners and admins. The plaintext token is returned once.

## Proposed read-only MCP shape

When a later release adds MCP, use an officially maintained protocol library and the same membership check. Do not give the MCP process `SUPABASE_SERVICE_ROLE_KEY` to forward to a client. Suggested read-only tools, each filtered by the caller's workspace:

- List locations the caller can access.
- Find leads by name, email, status, or location.
- List upcoming tours.
- List open proposals.
- List overdue tasks.
- Summarize pipeline counts from stored lead statuses.

Mutating tools are out of scope until each action has validation, an audit row, and an explicit human approval for sending email, SMS, or charging a card. The assistant must not generate SQL against the service role.

## Ask SellSpace

A natural-language "Ask SellSpace" view is also deferred. The current rules compiler in `api/ai/compile.js` is a local preview. It does not call an external model, and it does not save records. The CRM has to remain usable with no AI provider configured.
