# Production migration procedure

This is the operator procedure for upgrading a database that already holds workspace data. Nothing here has been run against a production database by the release work. Every step needs the owner's approval.

## Before you start

1. Confirm which migrations the target database already has:

   ```sql
   SELECT table_name FROM information_schema.tables
   WHERE table_schema = 'public'
     AND table_name IN ('ingestion_credentials','ingestion_events','marketing_inquiries','import_batches','workspace_invitations');
   ```

2. Confirm the code version you are deploying expects them: `web/supabase/migrations/` in the release you are deploying.
3. Freeze writes to the CRM for the duration. The migrations take seconds, but an import running during `import_batches` creation can fail.

## Backup

Take a logical backup of both schemas. CRM rows live in `public`; user accounts live in `auth`. One without the other leaves workspaces without owners.

```bash
pg_dump --format=custom --schema=public --schema=auth "<connection string>" > sellspace-$(date +%Y%m%d-%H%M).dump
```

Store it encrypted and treat it as secret: `operator_vault` holds provider credentials in plain columns. On a hosted Supabase project, also confirm the provider's own backup or point-in-time recovery window before you change anything.

Verify the dump is readable before you migrate:

```bash
pg_restore --list sellspace-YYYYmmdd-HHMM.dump | head -20
```

## Apply

Run the files in filename order, one transaction each. They are additive and safe to re-run.

```bash
psql "<connection string>" --single-transaction -v ON_ERROR_STOP=1 -f web/supabase/migrations/20261019120000_ingestion_credentials.sql
psql "<connection string>" --single-transaction -v ON_ERROR_STOP=1 -f web/supabase/migrations/20261019130000_import_batches.sql
psql "<connection string>" --single-transaction -v ON_ERROR_STOP=1 -f web/supabase/migrations/20261117120000_workspace_invitations.sql
psql "<connection string>" --single-transaction -v ON_ERROR_STOP=1 -f web/supabase/migrations/20261202150000_atomic_team_changes.sql
psql "<connection string>" --single-transaction -v ON_ERROR_STOP=1 -f web/supabase/migrations/20261202151000_data_api_grants.sql
```

Do not run `web/supabase_schema.sql` on a populated database: it contains `CREATE POLICY` statements without `DROP POLICY IF EXISTS` and will fail partway.

## Validate

1. The five tables exist and every one has RLS on. `workspace_invitations`, `ingestion_credentials` and `ingestion_events` must return no rows and no privileges for the browser roles:

   ```sql
   SELECT relname, relrowsecurity FROM pg_class
   WHERE relnamespace = 'public'::regnamespace AND relname IN
     ('ingestion_credentials','ingestion_events','marketing_inquiries','import_batches','workspace_invitations');

   SELECT has_table_privilege('authenticated','public.workspace_invitations','SELECT'); -- false
   ```

2. The RLS helper is hardened: `SELECT prosecdef, proconfig FROM pg_proc WHERE proname = 'current_user_belongs_to_workspace';` returns `t` and `{search_path=public}`.
3. Confirm the team migration is present and that `anon` and `authenticated` lack execute permission on `team_accept_invite` and `team_update_member`. Set the server `APP_URL` for team links and Stripe returns. Configure all three inquiry email settings together if that channel should be active. Deploy the code and the frontend together.
4. Sign in to one workspace, load leads, create a lead, and confirm it persists after a reload.
5. Create an ingestion credential, post one test lead to `/api/webhooks/leads`, then revoke the credential.
6. Invite a test address on a workspace you control, accept it with that account, then remove the member.

## Rollback

The migrations are additive, so rolling back the code is safe without touching them: the previous version simply ignores the new tables. Roll back in this order:

1. Deploy the previous code and frontend.
2. Leave the new tables in place. Dropping them loses import history, issued intake credentials and pending invitations.
3. Only if the schema itself must go:

   ```sql
   DROP FUNCTION IF EXISTS public.team_accept_invite(TEXT, UUID, TEXT);
   DROP FUNCTION IF EXISTS public.team_update_member(UUID, UUID, UUID, TEXT, TEXT);
   DROP TABLE IF EXISTS public.workspace_invitations;
   DROP TABLE IF EXISTS public.import_batches;
   DROP TABLE IF EXISTS public.ingestion_events, public.ingestion_credentials, public.marketing_inquiries;
   ```

   `ingestion_credentials` rows are the only copy of issued lead-intake tokens (stored as hashes), so dropping the table silently disables every website form until new credentials are issued.
4. Restore from the dump if a data problem is found: `pg_restore --clean --if-exists --no-owner --dbname "<connection string>" sellspace-YYYYmmdd-HHMM.dump`, then sign in and confirm a workspace's leads load.

## Not part of this procedure

- Rotating the exposed database password. Owner action, separate from the migration.
- Applying anything to production. Not done by the release work.
