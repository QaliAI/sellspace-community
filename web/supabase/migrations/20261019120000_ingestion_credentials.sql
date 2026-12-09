-- SellSpace Community Edition
-- Additive migration: workspace-scoped ingestion credentials, ingestion audit events,
-- and durable marketing inquiries.
--
-- Reverse manually if needed:
--   DROP TABLE IF EXISTS public.ingestion_events;
--   DROP TABLE IF EXISTS public.marketing_inquiries;
--   DROP TABLE IF EXISTS public.ingestion_credentials;

CREATE TABLE IF NOT EXISTS public.ingestion_credentials (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id UUID NOT NULL REFERENCES public.workspaces(id) ON DELETE CASCADE,
  location_id TEXT REFERENCES public.locations(id) ON DELETE SET NULL,
  name TEXT NOT NULL,
  token_prefix TEXT NOT NULL,
  token_hash TEXT NOT NULL,
  created_by UUID,
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
  last_used_at TIMESTAMPTZ,
  revoked_at TIMESTAMPTZ,
  expires_at TIMESTAMPTZ
);

CREATE UNIQUE INDEX IF NOT EXISTS ingestion_credentials_active_hash
  ON public.ingestion_credentials (token_hash)
  WHERE revoked_at IS NULL;

CREATE INDEX IF NOT EXISTS ingestion_credentials_workspace
  ON public.ingestion_credentials (workspace_id);

CREATE TABLE IF NOT EXISTS public.ingestion_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  credential_id UUID NOT NULL REFERENCES public.ingestion_credentials(id) ON DELETE CASCADE,
  workspace_id UUID NOT NULL REFERENCES public.workspaces(id) ON DELETE CASCADE,
  idempotency_key TEXT,
  lead_id TEXT,
  status_code INTEGER NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

CREATE UNIQUE INDEX IF NOT EXISTS ingestion_events_idempotency
  ON public.ingestion_events (credential_id, idempotency_key)
  WHERE idempotency_key IS NOT NULL;

CREATE INDEX IF NOT EXISTS ingestion_events_rate
  ON public.ingestion_events (credential_id, created_at DESC);

CREATE TABLE IF NOT EXISTS public.marketing_inquiries (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT,
  email TEXT NOT NULL,
  company TEXT,
  message TEXT,
  delivery_channel TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

ALTER TABLE public.ingestion_credentials ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ingestion_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.marketing_inquiries ENABLE ROW LEVEL SECURITY;

-- No authenticated policies. The service role bypasses RLS. Browser clients cannot
-- read token hashes or another tenant's inquiries.

REVOKE ALL ON TABLE public.ingestion_credentials FROM anon, authenticated;
REVOKE ALL ON TABLE public.ingestion_events FROM anon, authenticated;
REVOKE ALL ON TABLE public.marketing_inquiries FROM anon, authenticated;

CREATE OR REPLACE FUNCTION public.current_user_belongs_to_workspace(w_id UUID)
RETURNS BOOLEAN
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  RETURN EXISTS (
    SELECT 1
    FROM public.workspace_members
    WHERE workspace_members.workspace_id = w_id
      AND workspace_members.user_id = auth.uid()
  );
END;
$$;

REVOKE ALL ON FUNCTION public.current_user_belongs_to_workspace(UUID) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.current_user_belongs_to_workspace(UUID) TO anon, authenticated, service_role;
