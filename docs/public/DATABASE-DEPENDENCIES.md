# Database dependencies and migrations

This is the public version of the internal dependency note. It contains no production identifiers.

## What the code needs

Every table the `api/` and `server/` code reads or writes. `web/tests/schemaCoverage.test.mjs` fails if an API table is missing from `web/supabase_schema.sql`.

| Table | Used by | Where it is defined |
| --- | --- | --- |
| `workspaces`, `workspace_members`, `locations`, `inventory`, `leads`, `tours`, `tasks`, `proposals`, `operator_vault` | CRM, auth, sync, vault, import | `web/supabase_schema.sql` |
| `ingestion_credentials` | lead intake authentication | `20261019120000_ingestion_credentials.sql` |
| `ingestion_events` | intake idempotency and rate limit | `20261019120000_ingestion_credentials.sql` |
| `marketing_inquiries` | website inquiries posted to `/api/webhooks/leads?type=inquiry` (the database channel) | `20261019120000_ingestion_credentials.sql` |
| `import_batches` | CSV import staging and rollback | `20261019130000_import_batches.sql` |
| `workspace_invitations` | team invitations (server-only) | `20261117120000_workspace_invitations.sql` |
| `team_accept_invite`, `team_update_member` | transactional invite acceptance and membership changes (server-only) | `20261202150000_atomic_team_changes.sql` |
| function `current_user_belongs_to_workspace` | every RLS policy | schema, hardened by `20261019120000_ingestion_credentials.sql` |

## Order

For a clean install, run `web/supabase_schema.sql` once on an empty project. It already contains everything in the migrations.

To upgrade an existing database, apply only the migrations it has not had, in filename order:

1. `20261019120000_ingestion_credentials.sql` — additive. Three tables, indexes, RLS with no browser policy, browser privileges revoked, and the RLS helper function replaced with `SET search_path = public`. Reverse by dropping the three tables (data loss; back up first).
2. `20261019130000_import_batches.sql` — additive and guarded. A no-op where the table already exists. Reverse with `DROP TABLE import_batches` (deletes import history).
3. `20261117120000_workspace_invitations.sql` — additive. One server-only table, two indexes. Reverse with `DROP TABLE workspace_invitations` (invalidates outstanding invitation links).

4. `20261202150000_atomic_team_changes.sql` — adds two server-only database functions. Apply it before deploying the updated team API. It does not change existing rows or invalidate active invitations.
5. `20261202151000_data_api_grants.sql` — declares the table grants used by the app and keeps the credential tables server-only. This supports [Supabase projects without automatic Data API grants](https://supabase.com/changelog/45329-breaking-change-tables-not-exposed-to-data-and-graphql-api-automatically).

All migrations are safe to re-run in filename order. The local RLS suite checks the baseline schema and applies every migration over it.

## What happens without them

| Missing | Effect |
| --- | --- |
| `ingestion_credentials` / `ingestion_events` | Lead intake refuses every credential. It does not fall back to prefix keys. |
| `marketing_inquiries` | The database channel never succeeds; the endpoint reports that nothing was saved. |
| `import_batches` | CSV import staging fails with a server error. |
| `workspace_invitations` | Inviting and accepting return a server error. Everything else works. |
| `team_accept_invite` or `team_update_member` | Accepting invitations and changing existing memberships require the corresponding function. |

## Clean install and upgrade checks

From the repository root, with a disposable local Postgres:

```bash
RLS_TEST_DATABASE_URL=postgres://postgres:<local-only>@127.0.0.1:54329/postgres npm run test:rls
```

The suite wipes the `public` schema of the database it is given, refuses any host other than localhost, then applies the schema and every migration in filename order and checks isolation. Do not point it at a database you want to keep.
