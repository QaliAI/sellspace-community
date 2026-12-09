-- SellSpace Community Edition
-- Additive migration: the CSV import staging table used by api/leads/import.js.
--
-- This table was previously created only by an ad hoc script that has been removed
-- from the repository, so it was missing from web/supabase_schema.sql. A database that
-- already has the table is left unchanged: every statement is guarded.
--
-- Reverse manually if needed (this deletes import history; back up first):
--   DROP TABLE IF EXISTS public.import_batches;

CREATE TABLE IF NOT EXISTS public.import_batches (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id UUID NOT NULL REFERENCES public.workspaces(id) ON DELETE CASCADE,
  file_name TEXT NOT NULL,
  file_size INTEGER,
  row_count INTEGER,
  headers JSONB,
  status TEXT DEFAULT 'Pending',
  error_message TEXT,
  sample_rows JSONB,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now())
);

CREATE INDEX IF NOT EXISTS idx_import_batches_workspace
  ON public.import_batches (workspace_id);

ALTER TABLE public.import_batches ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public'
      AND tablename = 'import_batches'
      AND policyname = 'import_batches_scoped'
  ) THEN
    CREATE POLICY import_batches_scoped ON public.import_batches
      FOR ALL USING (public.current_user_belongs_to_workspace(workspace_id));
  END IF;
END
$$;
