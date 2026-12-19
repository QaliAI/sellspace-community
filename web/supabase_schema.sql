-- =========================================================================
-- COCO Revenue OS - Multi-Tenant Relational Database Schema
-- Copy and paste this script directly into the Supabase SQL Editor
-- to initialize secure multi-tenant tables with Row-Level Security (RLS).
-- =========================================================================

-- Enable required extensions
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- 0. Workspaces (Tenants) Table
CREATE TABLE IF NOT EXISTS workspaces (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  subdomain TEXT UNIQUE,
  custom_domain TEXT UNIQUE,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now())
);

-- 0.1 Workspace Members (User Roles mapping to Auth Schema)
CREATE TABLE IF NOT EXISTS workspace_members (
  workspace_id UUID REFERENCES workspaces(id) ON DELETE CASCADE,
  user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE,
  role TEXT DEFAULT 'operator',
  created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()),
  PRIMARY KEY (workspace_id, user_id)
);

-- Helper function to check if active auth user belongs to a workspace
CREATE OR REPLACE FUNCTION current_user_belongs_to_workspace(w_id UUID)
RETURNS BOOLEAN
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  RETURN EXISTS (
    SELECT 1 FROM public.workspace_members
    WHERE workspace_members.workspace_id = w_id
      AND workspace_members.user_id = auth.uid()
  );
END;
$$;

-- 1. Locations Table (Scoped by Workspace)
CREATE TABLE IF NOT EXISTS locations (
  id TEXT PRIMARY KEY,
  workspace_id UUID NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  market TEXT,
  address TEXT,
  capacity INTEGER,
  pricing NUMERIC,
  platform TEXT,
  goals JSONB,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now())
);

-- 2. Inventory Availability Table
CREATE TABLE IF NOT EXISTS inventory (
  id TEXT PRIMARY KEY,
  workspace_id UUID NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  type TEXT,
  capacity INTEGER,
  price NUMERIC,
  status TEXT,
  "locationId" TEXT REFERENCES locations(id) ON DELETE CASCADE,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now())
);

-- 3. Leads Inbox Table
CREATE TABLE IF NOT EXISTS leads (
  id TEXT PRIMARY KEY,
  workspace_id UUID NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  company TEXT,
  email TEXT,
  phone TEXT,
  source TEXT,
  interest TEXT,
  "teamSize" INTEGER,
  "startDate" DATE,
  status TEXT,
  "urgencyScore" INTEGER,
  "intentScore" INTEGER,
  summary TEXT,
  "missingInfo" JSONB,
  history JSONB,
  "customFields" JSONB,
  "locationId" TEXT REFERENCES locations(id) ON DELETE CASCADE,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now())
);

-- 4. Tours Calendar & Logger Table
CREATE TABLE IF NOT EXISTS tours (
  id TEXT PRIMARY KEY,
  workspace_id UUID NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  "leadId" TEXT,
  "leadName" TEXT,
  date DATE,
  time TEXT,
  type TEXT,
  status TEXT,
  notes TEXT,
  "shownUnits" JSONB,
  objections JSONB,
  "goodProp" TEXT,
  "bestProp" TEXT,
  "locationId" TEXT REFERENCES locations(id) ON DELETE CASCADE,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now())
);

-- 5. Brokers CRM Directory Table
CREATE TABLE IF NOT EXISTS brokers (
  id TEXT PRIMARY KEY,
  workspace_id UUID NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  company TEXT,
  email TEXT,
  phone TEXT,
  "referralsCount" INTEGER DEFAULT 0,
  "totalVolume" NUMERIC DEFAULT 0,
  "commissionRate" NUMERIC DEFAULT 0,
  "lastContact" TEXT,
  "locationId" TEXT REFERENCES locations(id) ON DELETE CASCADE,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now())
);

-- 6. Automations & Campaigns Table
CREATE TABLE IF NOT EXISTS automations (
  id TEXT PRIMARY KEY,
  workspace_id UUID NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  trigger TEXT,
  action TEXT,
  active BOOLEAN DEFAULT true,
  "locationId" TEXT REFERENCES locations(id) ON DELETE CASCADE,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now())
);

-- 7. AI Action Compiler Audit Logs Table
CREATE TABLE IF NOT EXISTS audit_logs (
  id TEXT PRIMARY KEY,
  workspace_id UUID NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  timestamp TEXT,
  action TEXT,
  details TEXT,
  "revertState" JSONB,
  "locationId" TEXT REFERENCES locations(id) ON DELETE CASCADE,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now())
);

-- 8. Operator Custom Fields Extensions Table
CREATE TABLE IF NOT EXISTS custom_fields (
  id TEXT PRIMARY KEY,
  workspace_id UUID NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  type TEXT,
  "locationId" TEXT REFERENCES locations(id) ON DELETE CASCADE,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now())
);

-- 9. Dynamic Multi-Tier Proposals Table
CREATE TABLE IF NOT EXISTS proposals (
  id TEXT PRIMARY KEY,
  workspace_id UUID NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  "leadId" TEXT,
  "leadName" TEXT,
  "tier1Option" JSONB,
  "tier2Option" JSONB,
  "tier3Option" JSONB,
  "validUntil" DATE,
  "concessionsNote" TEXT,
  status TEXT,
  "locationId" TEXT REFERENCES locations(id) ON DELETE CASCADE,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now())
);

-- 10. Operator Daily Follow-Up Tasks Table
CREATE TABLE IF NOT EXISTS tasks (
  id TEXT PRIMARY KEY,
  workspace_id UUID NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  "leadId" TEXT,
  title TEXT NOT NULL,
  completed BOOLEAN DEFAULT false,
  "dueDate" DATE,
  category TEXT,
  "locationId" TEXT REFERENCES locations(id) ON DELETE CASCADE,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now())
);

-- 11. White-Label Branding Settings Table (Only public non-sensitive settings returned on public SELECT)
CREATE TABLE IF NOT EXISTS branding_settings (
  id TEXT PRIMARY KEY, -- Maps to locationId
  workspace_id UUID NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  "brandName" TEXT,
  "brandLogo" TEXT,
  "brandColor" TEXT,
  "googleReviewLink" TEXT,
  "reviewRequests" JSONB,
  "googleReviews" JSONB,
  "zapierWebhookUrl" TEXT,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now())
);

-- 11.1 Secure Private Operator Vault (Strictly service role, RPC, or backend locked)
CREATE TABLE IF NOT EXISTS operator_vault (
  workspace_id UUID PRIMARY KEY REFERENCES workspaces(id) ON DELETE CASCADE,
  officernd_client_id TEXT,
  officernd_client_secret TEXT,
  nexudus_client_id TEXT,
  nexudus_client_secret TEXT,
  kisi_api_key TEXT,
  kisi_place_id TEXT,
  twilio_account_sid TEXT,
  twilio_auth_token TEXT,
  twilio_number TEXT,
  stripe_secret_key TEXT,
  deskworks_api_key TEXT,
  deskworks_host_domain TEXT,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now())
);

-- 12. Daily AI Briefs Table
CREATE TABLE IF NOT EXISTS occupancy_briefs (
  id TEXT PRIMARY KEY,
  workspace_id UUID NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  "locationId" TEXT REFERENCES locations(id) ON DELETE CASCADE,
  date DATE NOT NULL,
  summary TEXT NOT NULL,
  "priorityScore" INTEGER DEFAULT 80,
  "generatedBy" TEXT DEFAULT 'Gemini-4o-Briefing-Engine',
  created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now())
);

-- 13. Prospect Radar Signals Table
CREATE TABLE IF NOT EXISTS prospect_signals (
  id TEXT PRIMARY KEY,
  workspace_id UUID NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  "companyName" TEXT NOT NULL,
  domain TEXT,
  industry TEXT,
  location TEXT,
  "distanceMiles" NUMERIC,
  "employeeEstimate" INTEGER,
  "signalType" TEXT NOT NULL,
  "signalSource" TEXT,
  "signalDescription" TEXT,
  "confidenceScore" INTEGER DEFAULT 85,
  "coworkingFitScore" INTEGER DEFAULT 75,
  "recommendedProduct" TEXT,
  "recommendedAction" TEXT,
  "enrichmentStatus" TEXT DEFAULT 'Enriched',
  "rawPayload" JSONB,
  "locationId" TEXT REFERENCES locations(id) ON DELETE CASCADE,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now())
);

-- 14. Inventory & Capacity Recommendations Table
CREATE TABLE IF NOT EXISTS occupancy_recommendations (
  id TEXT PRIMARY KEY,
  workspace_id UUID NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  "locationId" TEXT REFERENCES locations(id) ON DELETE CASCADE,
  "recommendationType" TEXT,
  title TEXT NOT NULL,
  description TEXT,
  reasoning TEXT,
  priority TEXT DEFAULT 'High',
  "relatedInventoryId" TEXT REFERENCES inventory(id) ON DELETE SET NULL,
  "relatedProspectSignalId" TEXT REFERENCES prospect_signals(id) ON DELETE SET NULL,
  status TEXT DEFAULT 'Active',
  created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now())
);

-- 15. Integration Connections Table
CREATE TABLE IF NOT EXISTS integration_connections (
  id TEXT PRIMARY KEY,
  workspace_id UUID NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  provider TEXT NOT NULL,
  status TEXT DEFAULT 'Connected',
  config JSONB,
  "lastSyncAt" TIMESTAMP WITH TIME ZONE,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now())
);

-- 16. Integration Sync Logs Table
CREATE TABLE IF NOT EXISTS integration_sync_logs (
  id TEXT PRIMARY KEY,
  workspace_id UUID NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  provider TEXT NOT NULL,
  status TEXT DEFAULT 'Success',
  "recordsProcessed" INTEGER DEFAULT 0,
  "errorMessage" TEXT,
  "startedAt" TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()),
  "completedAt" TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now())
);

-- =========================================================================
-- ROW LEVEL SECURITY (RLS) POLICIES FOR WORKSPACE ISOLATION
-- =========================================================================

-- Enable RLS on all multi-tenant tables
ALTER TABLE workspaces ENABLE ROW LEVEL SECURITY;
ALTER TABLE workspace_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE locations ENABLE ROW LEVEL SECURITY;
ALTER TABLE inventory ENABLE ROW LEVEL SECURITY;
ALTER TABLE leads ENABLE ROW LEVEL SECURITY;
ALTER TABLE tours ENABLE ROW LEVEL SECURITY;
ALTER TABLE brokers ENABLE ROW LEVEL SECURITY;
ALTER TABLE automations ENABLE ROW LEVEL SECURITY;
ALTER TABLE audit_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE custom_fields ENABLE ROW LEVEL SECURITY;
ALTER TABLE proposals ENABLE ROW LEVEL SECURITY;
ALTER TABLE tasks ENABLE ROW LEVEL SECURITY;
ALTER TABLE branding_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE operator_vault ENABLE ROW LEVEL SECURITY;
ALTER TABLE occupancy_briefs ENABLE ROW LEVEL SECURITY;
ALTER TABLE prospect_signals ENABLE ROW LEVEL SECURITY;
ALTER TABLE occupancy_recommendations ENABLE ROW LEVEL SECURITY;
ALTER TABLE integration_connections ENABLE ROW LEVEL SECURITY;
ALTER TABLE integration_sync_logs ENABLE ROW LEVEL SECURITY;

-- 1. Policies for Workspaces
CREATE POLICY workspaces_select ON workspaces 
  FOR SELECT USING (current_user_belongs_to_workspace(id));

-- 2. Policies for Workspace Members
CREATE POLICY members_select ON workspace_members 
  FOR SELECT USING (user_id = auth.uid());

-- 3. Scoped Policies for All Multi-Tenant Tables (Restrict to workspace members)
CREATE POLICY locations_scoped ON locations FOR ALL USING (current_user_belongs_to_workspace(workspace_id));
CREATE POLICY inventory_scoped ON inventory FOR ALL USING (current_user_belongs_to_workspace(workspace_id));
CREATE POLICY leads_scoped ON leads FOR ALL USING (current_user_belongs_to_workspace(workspace_id));
CREATE POLICY tours_scoped ON tours FOR ALL USING (current_user_belongs_to_workspace(workspace_id));
CREATE POLICY brokers_scoped ON brokers FOR ALL USING (current_user_belongs_to_workspace(workspace_id));
CREATE POLICY automations_scoped ON automations FOR ALL USING (current_user_belongs_to_workspace(workspace_id));
CREATE POLICY audit_logs_scoped ON audit_logs FOR ALL USING (current_user_belongs_to_workspace(workspace_id));
CREATE POLICY custom_fields_scoped ON custom_fields FOR ALL USING (current_user_belongs_to_workspace(workspace_id));
CREATE POLICY proposals_scoped ON proposals FOR ALL USING (current_user_belongs_to_workspace(workspace_id));
CREATE POLICY tasks_scoped ON tasks FOR ALL USING (current_user_belongs_to_workspace(workspace_id));
CREATE POLICY branding_scoped ON branding_settings FOR ALL USING (current_user_belongs_to_workspace(workspace_id));
CREATE POLICY briefs_scoped ON occupancy_briefs FOR ALL USING (current_user_belongs_to_workspace(workspace_id));
CREATE POLICY signals_scoped ON prospect_signals FOR ALL USING (current_user_belongs_to_workspace(workspace_id));
CREATE POLICY recs_scoped ON occupancy_recommendations FOR ALL USING (current_user_belongs_to_workspace(workspace_id));
CREATE POLICY conns_scoped ON integration_connections FOR ALL USING (current_user_belongs_to_workspace(workspace_id));
CREATE POLICY synclogs_scoped ON integration_sync_logs FOR ALL USING (current_user_belongs_to_workspace(workspace_id));

-- 4. Secure Policies for operator_vault (no browser SELECT policy; owner/admin writes only)
CREATE POLICY vault_insert ON operator_vault
  FOR INSERT
  WITH CHECK (
    current_user_belongs_to_workspace(workspace_id)
    AND EXISTS (
      SELECT 1 FROM workspace_members
      WHERE workspace_members.workspace_id = operator_vault.workspace_id
      AND workspace_members.user_id = auth.uid()
      AND workspace_members.role IN ('owner', 'admin')
    )
  );

CREATE POLICY vault_update ON operator_vault
  FOR UPDATE
  USING (
    current_user_belongs_to_workspace(workspace_id)
    AND EXISTS (
      SELECT 1 FROM workspace_members
      WHERE workspace_members.workspace_id = operator_vault.workspace_id
      AND workspace_members.user_id = auth.uid()
      AND workspace_members.role IN ('owner', 'admin')
    )
  )
  WITH CHECK (
    current_user_belongs_to_workspace(workspace_id)
    AND EXISTS (
      SELECT 1 FROM workspace_members
      WHERE workspace_members.workspace_id = operator_vault.workspace_id
      AND workspace_members.user_id = auth.uid()
      AND workspace_members.role IN ('owner', 'admin')
    )
  );

CREATE POLICY vault_delete ON operator_vault
  FOR DELETE
  USING (
    current_user_belongs_to_workspace(workspace_id)
    AND EXISTS (
      SELECT 1 FROM workspace_members
      WHERE workspace_members.workspace_id = operator_vault.workspace_id
      AND workspace_members.user_id = auth.uid()
      AND workspace_members.role IN ('owner', 'admin')
    )
  );

-- =========================================================================
-- INDEX OPTIMIZATIONS FOR MULTI-TENANT QUERY SPEED
-- =========================================================================
CREATE INDEX IF NOT EXISTS idx_locations_workspace ON locations(workspace_id);
CREATE INDEX IF NOT EXISTS idx_leads_workspace ON leads(workspace_id);
CREATE INDEX IF NOT EXISTS idx_tours_workspace ON tours(workspace_id);
CREATE INDEX IF NOT EXISTS idx_inventory_workspace ON inventory(workspace_id);
CREATE INDEX IF NOT EXISTS idx_prospect_signals_workspace ON prospect_signals(workspace_id);
CREATE INDEX IF NOT EXISTS idx_tasks_workspace ON tasks(workspace_id);
CREATE INDEX IF NOT EXISTS idx_proposals_workspace ON proposals(workspace_id);

-- Ingestion credentials, replay events, and marketing inquiries.
-- The same statements live in web/supabase/migrations/20261019120000_ingestion_credentials.sql.

CREATE TABLE IF NOT EXISTS ingestion_credentials (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id UUID NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  location_id TEXT REFERENCES locations(id) ON DELETE SET NULL,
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
  ON ingestion_credentials (token_hash)
  WHERE revoked_at IS NULL;

CREATE TABLE IF NOT EXISTS ingestion_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  credential_id UUID NOT NULL REFERENCES ingestion_credentials(id) ON DELETE CASCADE,
  workspace_id UUID NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  idempotency_key TEXT,
  lead_id TEXT,
  status_code INTEGER NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

CREATE UNIQUE INDEX IF NOT EXISTS ingestion_events_idempotency
  ON ingestion_events (credential_id, idempotency_key)
  WHERE idempotency_key IS NOT NULL;

CREATE INDEX IF NOT EXISTS ingestion_events_rate
  ON ingestion_events (credential_id, created_at DESC);

CREATE TABLE IF NOT EXISTS marketing_inquiries (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT,
  email TEXT NOT NULL,
  company TEXT,
  message TEXT,
  delivery_channel TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

ALTER TABLE ingestion_credentials ENABLE ROW LEVEL SECURITY;
ALTER TABLE ingestion_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE marketing_inquiries ENABLE ROW LEVEL SECURITY;

-- CSV import staging. Used by api/leads/import.js. Also in
-- web/supabase/migrations/20261019130000_import_batches.sql (guarded, safe to re-run).
CREATE TABLE IF NOT EXISTS import_batches (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id UUID NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  file_name TEXT NOT NULL,
  file_size INTEGER,
  row_count INTEGER,
  headers JSONB,
  status TEXT DEFAULT 'Pending',
  error_message TEXT,
  sample_rows JSONB,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now())
);

CREATE INDEX IF NOT EXISTS idx_import_batches_workspace ON import_batches(workspace_id);

ALTER TABLE import_batches ENABLE ROW LEVEL SECURITY;

CREATE POLICY import_batches_scoped ON import_batches
  FOR ALL USING (current_user_belongs_to_workspace(workspace_id));

-- Team invitations. Also in web/supabase/migrations/20261117120000_workspace_invitations.sql.
-- Server-only: RLS on, no policies, no browser privileges. Tokens stored as SHA-256 hashes.
CREATE TABLE IF NOT EXISTS workspace_invitations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id UUID NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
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

CREATE UNIQUE INDEX IF NOT EXISTS workspace_invitations_token_hash ON workspace_invitations (token_hash);
CREATE INDEX IF NOT EXISTS workspace_invitations_workspace ON workspace_invitations (workspace_id);

ALTER TABLE workspace_invitations ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE workspace_invitations FROM anon, authenticated;

-- Serialize membership mutations in a workspace and claim invites in the same
-- transaction that records membership. Only the authenticated server calls these.

CREATE OR REPLACE FUNCTION public.team_update_member(
  p_workspace_id UUID, p_actor_id UUID, p_member_id UUID, p_action TEXT, p_role TEXT
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $$
DECLARE
  actor_role TEXT;
  member_role TEXT;
BEGIN
  PERFORM 1 FROM public.workspaces WHERE id = p_workspace_id FOR NO KEY UPDATE;
  SELECT role INTO actor_role FROM public.workspace_members
    WHERE workspace_id = p_workspace_id AND user_id = p_actor_id;

  IF p_action = 'set-role' THEN
    IF actor_role IS DISTINCT FROM 'owner' THEN
      RAISE SQLSTATE 'PT403' USING MESSAGE = 'Only owners can change member roles.';
    END IF;
    IF p_role IS NULL OR p_role NOT IN ('owner', 'admin', 'operator') THEN
      RAISE SQLSTATE 'PT400' USING MESSAGE = 'Role must be owner, admin or operator.';
    END IF;
  ELSIF p_action = 'remove-member' THEN
    IF actor_role IS NULL OR actor_role NOT IN ('owner', 'admin') THEN
      RAISE SQLSTATE 'PT403' USING MESSAGE = 'Only owners and admins can remove members.';
    END IF;
  ELSE
    RAISE SQLSTATE 'PT400' USING MESSAGE = 'Unknown team action.';
  END IF;

  IF p_actor_id = p_member_id THEN
    RAISE SQLSTATE 'PT400' USING MESSAGE = 'Ask another owner to change your own membership.';
  END IF;
  SELECT role INTO member_role FROM public.workspace_members
    WHERE workspace_id = p_workspace_id AND user_id = p_member_id;
  IF NOT FOUND THEN
    RAISE SQLSTATE 'PT404' USING MESSAGE = 'That person is not a member of this workspace.';
  END IF;
  IF actor_role = 'admin' AND member_role IS DISTINCT FROM 'operator' THEN
    RAISE SQLSTATE 'PT403' USING MESSAGE = 'Admins can only remove operators.';
  END IF;
  IF member_role = 'owner' AND (p_action = 'remove-member' OR p_role <> 'owner') AND NOT EXISTS (
    SELECT 1 FROM public.workspace_members
      WHERE workspace_id = p_workspace_id AND role = 'owner' AND user_id <> p_member_id
  ) THEN
    RAISE SQLSTATE 'PT400' USING MESSAGE = 'A workspace needs at least one owner.';
  END IF;

  IF p_action = 'set-role' THEN
    UPDATE public.workspace_members SET role = p_role
      WHERE workspace_id = p_workspace_id AND user_id = p_member_id;
  ELSE
    DELETE FROM public.workspace_members
      WHERE workspace_id = p_workspace_id AND user_id = p_member_id;
  END IF;
END;
$$;

CREATE OR REPLACE FUNCTION public.team_accept_invite(
  p_token_hash TEXT, p_user_id UUID, p_user_email TEXT
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $$
DECLARE
  invite public.workspace_invitations%ROWTYPE;
  member_role TEXT;
BEGIN
  PERFORM 1 FROM public.workspaces WHERE id = (
    SELECT workspace_id FROM public.workspace_invitations WHERE token_hash = p_token_hash
  ) FOR NO KEY UPDATE;
  SELECT * INTO invite FROM public.workspace_invitations WHERE token_hash = p_token_hash FOR UPDATE;
  IF NOT FOUND OR invite.revoked_at IS NOT NULL THEN
    RAISE SQLSTATE 'PT404' USING MESSAGE = 'This invitation is not valid or was withdrawn.';
  END IF;
  IF invite.accepted_at IS NOT NULL THEN
    RAISE SQLSTATE 'PT409' USING MESSAGE = 'This invitation has already been used.';
  END IF;
  IF invite.expires_at <= clock_timestamp() THEN
    RAISE SQLSTATE 'PT410' USING MESSAGE = 'This invitation has expired. Ask for a new one.';
  END IF;
  IF p_user_email IS DISTINCT FROM lower(btrim(invite.email)) THEN
    RAISE SQLSTATE 'PT403' USING MESSAGE = 'Sign in with the address that received this invitation.';
  END IF;

  INSERT INTO public.workspace_members (workspace_id, user_id, role)
    VALUES (invite.workspace_id, p_user_id, invite.role)
    ON CONFLICT (workspace_id, user_id) DO NOTHING;
  SELECT role INTO member_role FROM public.workspace_members
    WHERE workspace_id = invite.workspace_id AND user_id = p_user_id;

  UPDATE public.workspace_invitations SET accepted_at = clock_timestamp(), accepted_by = p_user_id
    WHERE id = invite.id;

  RETURN jsonb_build_object('workspaceId', invite.workspace_id, 'role', member_role);
END;
$$;

REVOKE ALL ON FUNCTION public.team_update_member(UUID, UUID, UUID, TEXT, TEXT) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.team_accept_invite(TEXT, UUID, TEXT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.team_update_member(UUID, UUID, UUID, TEXT, TEXT) TO service_role;
GRANT EXECUTE ON FUNCTION public.team_accept_invite(TEXT, UUID, TEXT) TO service_role;

-- Declare Data API privileges independently of project default grants.
-- RLS still controls all browser access to rows.

GRANT USAGE ON SCHEMA public TO anon, authenticated, service_role;
GRANT SELECT ON public.workspaces, public.workspace_members TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON
  public.locations, public.inventory, public.leads, public.tours, public.brokers,
  public.automations, public.audit_logs, public.custom_fields, public.proposals,
  public.tasks, public.branding_settings, public.occupancy_briefs, public.prospect_signals,
  public.occupancy_recommendations, public.integration_connections, public.integration_sync_logs,
  public.import_batches
TO authenticated;

GRANT SELECT, INSERT, UPDATE, DELETE ON
  public.workspaces, public.workspace_members, public.locations, public.inventory, public.leads,
  public.tours, public.brokers, public.automations, public.audit_logs, public.custom_fields,
  public.proposals, public.tasks, public.branding_settings, public.occupancy_briefs,
  public.prospect_signals, public.occupancy_recommendations, public.integration_connections,
  public.integration_sync_logs, public.import_batches, public.operator_vault,
  public.ingestion_credentials, public.ingestion_events, public.marketing_inquiries,
  public.workspace_invitations
TO service_role;

REVOKE ALL ON public.operator_vault, public.ingestion_credentials, public.ingestion_events,
  public.marketing_inquiries, public.workspace_invitations FROM anon, authenticated;

REVOKE ALL ON FUNCTION public.current_user_belongs_to_workspace(UUID) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.current_user_belongs_to_workspace(UUID) TO anon, authenticated, service_role;

-- Conditional writes detect two operators editing the same record.
CREATE OR REPLACE FUNCTION public.sellspace_bump_revision()
RETURNS trigger LANGUAGE plpgsql SET search_path = '' AS $$
BEGIN
  NEW.revision := OLD.revision + 1;
  RETURN NEW;
END;
$$;

DO $$
DECLARE relation_name text;
BEGIN
  FOREACH relation_name IN ARRAY ARRAY[
    'locations',
    'inventory',
    'leads',
    'tours',
    'brokers',
    'automations',
    'audit_logs',
    'custom_fields',
    'proposals',
    'tasks',
    'occupancy_briefs',
    'prospect_signals',
    'occupancy_recommendations',
    'integration_connections',
    'integration_sync_logs',
    'branding_settings'
  ] LOOP
    EXECUTE format('ALTER TABLE public.%I ADD COLUMN IF NOT EXISTS revision bigint NOT NULL DEFAULT 0', relation_name);
    EXECUTE format('CREATE OR REPLACE TRIGGER sellspace_revision BEFORE UPDATE ON public.%I FOR EACH ROW EXECUTE FUNCTION public.sellspace_bump_revision()', relation_name);
  END LOOP;
END;
$$;
NOTIFY pgrst, 'reload schema';
