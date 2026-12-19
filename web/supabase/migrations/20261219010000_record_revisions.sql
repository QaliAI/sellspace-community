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
