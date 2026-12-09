-- Team invitations. Additive and safe to re-run.
-- Browsers never read or write this table: the API uses the service role,
-- RLS is enabled with no policies, and browser roles have no privileges.
-- Tokens are stored only as SHA-256 hashes.

CREATE TABLE IF NOT EXISTS public.workspace_invitations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id UUID NOT NULL REFERENCES public.workspaces(id) ON DELETE CASCADE,
  email TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'operator' CHECK (role IN ('owner', 'admin', 'operator')),
  token_hash TEXT NOT NULL,
  invited_by UUID,
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
  expires_at TIMESTAMPTZ NOT NULL,
  accepted_at TIMESTAMPTZ,
  accepted_by UUID,
  revoked_at TIMESTAMPTZ
);

CREATE UNIQUE INDEX IF NOT EXISTS workspace_invitations_token_hash
  ON public.workspace_invitations (token_hash);

CREATE INDEX IF NOT EXISTS workspace_invitations_workspace
  ON public.workspace_invitations (workspace_id);

ALTER TABLE public.workspace_invitations ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.workspace_invitations FROM anon, authenticated;
