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
