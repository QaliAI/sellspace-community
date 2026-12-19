-- Apply after 20261219010000_record_revisions.sql. Keep existing SELECT policies.
ALTER TABLE public.workspace_invitations DROP CONSTRAINT IF EXISTS workspace_invitations_role_check;
ALTER TABLE public.workspace_invitations ADD CONSTRAINT workspace_invitations_role_check
  CHECK (role IN ('owner','admin','operator','viewer'));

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
    IF p_role IS NULL OR p_role NOT IN ('owner', 'admin', 'operator', 'viewer') THEN
      RAISE SQLSTATE 'PT400' USING MESSAGE = 'Role must be owner, admin, operator or viewer.';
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
  IF actor_role = 'admin' AND coalesce(member_role,'') NOT IN ('operator','viewer') THEN
    RAISE SQLSTATE 'PT403' USING MESSAGE = 'Admins can only remove operators or viewers.';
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


CREATE TABLE IF NOT EXISTS public.tour_subscriptions (
  workspace_id uuid NOT NULL,
  user_id uuid NOT NULL,
  token_hash text NOT NULL UNIQUE,
  PRIMARY KEY (workspace_id,user_id),
  FOREIGN KEY (workspace_id,user_id) REFERENCES public.workspace_members(workspace_id,user_id) ON DELETE CASCADE
);
ALTER TABLE public.tour_subscriptions ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.tour_subscriptions FROM PUBLIC, anon, authenticated;
GRANT SELECT,INSERT,UPDATE,DELETE ON public.tour_subscriptions TO service_role;

DO $$
DECLARE t text; predicate text;
BEGIN
  FOREACH t IN ARRAY ARRAY['locations','inventory','leads','tours','brokers','automations','audit_logs','custom_fields','proposals','tasks','occupancy_briefs','prospect_signals','occupancy_recommendations','integration_connections','integration_sync_logs','branding_settings','import_batches'] LOOP
    predicate := format('EXISTS (SELECT 1 FROM public.workspace_members m WHERE m.workspace_id=%I.workspace_id AND m.user_id=auth.uid() AND m.role IN (''owner'',''admin'',''operator''))', t);
    EXECUTE format('CREATE INDEX IF NOT EXISTS %I ON public.%I (workspace_id,id)', t || '_workspace_page', t);
    EXECUTE format('DROP POLICY IF EXISTS writer_insert ON public.%I',t);
    EXECUTE format('DROP POLICY IF EXISTS writer_update ON public.%I',t);
    EXECUTE format('DROP POLICY IF EXISTS writer_delete ON public.%I',t);
    EXECUTE format('CREATE POLICY writer_insert ON public.%I AS RESTRICTIVE FOR INSERT WITH CHECK (%s)',t,predicate);
    EXECUTE format('CREATE POLICY writer_update ON public.%I AS RESTRICTIVE FOR UPDATE USING (%s) WITH CHECK (%s)',t,predicate,predicate);
    EXECUTE format('CREATE POLICY writer_delete ON public.%I AS RESTRICTIVE FOR DELETE USING (%s)',t,predicate);
  END LOOP;
END;
$$;

-- Invoker rights preserve RLS. Only approved tables and real columns can be addressed.
-- The ordering creates parent records before dependents in the same transaction.
CREATE OR REPLACE FUNCTION public.save_workspace_changes(p_workspace_id uuid, p_changes jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER SET search_path = '' AS $$
DECLARE
  allowed constant text[] := ARRAY['locations','inventory','leads','tours','brokers','automations','audit_logs','custom_fields','proposals','tasks','occupancy_briefs','prospect_signals','occupancy_recommendations','integration_connections','integration_sync_logs','branding_settings'];
  t text; change jsonb; item jsonb; cols text; expected bigint; saved bigint;
  results jsonb := '{}'::jsonb;
BEGIN
  IF NOT EXISTS (SELECT FROM public.workspace_members WHERE workspace_id=p_workspace_id
      AND user_id=auth.uid() AND role IN ('owner','admin','operator')) THEN
    RAISE insufficient_privilege USING MESSAGE='Workspace write permission required';
  END IF;
  IF EXISTS (SELECT FROM jsonb_object_keys(p_changes) AS k WHERE NOT k=ANY(allowed)) THEN
    RAISE EXCEPTION 'Unsupported workspace table';
  END IF;
  FOREACH t IN ARRAY allowed LOOP
    IF NOT p_changes ? t THEN CONTINUE; END IF;
    FOR change IN SELECT * FROM jsonb_array_elements(p_changes->t) LOOP
      item := (change->'row') - 'revision' - 'created_at';
      IF (item->>'workspace_id')::uuid IS DISTINCT FROM p_workspace_id OR nullif(item->>'id','') IS NULL THEN
        RAISE EXCEPTION 'Missing or invalid workspace record';
      END IF;
      expected := (change->>'expected')::bigint;
      SELECT string_agg(quote_ident(attname), ',' ORDER BY attnum) INTO cols
      FROM pg_catalog.pg_attribute WHERE attrelid=format('public.%I',t)::regclass
        AND attnum>0 AND NOT attisdropped AND item ? attname::text
        AND (expected IS NULL OR attname NOT IN ('id','workspace_id'));
      IF cols IS NULL THEN RAISE EXCEPTION 'Empty record'; END IF;
      IF expected IS NULL THEN
        EXECUTE format('INSERT INTO public.%1$I (%2$s) SELECT %2$s FROM jsonb_populate_record(null::public.%1$I,$1) RETURNING revision',t,cols)
          INTO saved USING item;
      ELSE
        EXECUTE format('UPDATE public.%1$I SET (%2$s)=(SELECT %2$s FROM jsonb_populate_record(null::public.%1$I,$1))
          WHERE id=$2 AND workspace_id=$3 AND revision=$4 RETURNING revision',t,cols)
          INTO saved USING item,item->>'id',p_workspace_id,expected;
        IF saved IS NULL THEN RAISE SQLSTATE 'PT409' USING MESSAGE='Record changed'; END IF;
      END IF;
    END LOOP;
    results := results || jsonb_build_object(t,jsonb_array_length(p_changes->t));
  END LOOP;
  RETURN results;
END;
$$;
REVOKE ALL ON FUNCTION public.save_workspace_changes(uuid,jsonb) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.save_workspace_changes(uuid,jsonb) TO authenticated;
NOTIFY pgrst, 'reload schema';

-- Serialize first login and commit the workspace, owner and default location together.
CREATE OR REPLACE FUNCTION public.provision_workspace(p_user uuid,p_name text)
RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
DECLARE w uuid; loc text;
BEGIN
  PERFORM pg_advisory_xact_lock(hashtextextended(p_user::text,0));
  SELECT workspace_id INTO w FROM public.workspace_members WHERE user_id=p_user ORDER BY created_at LIMIT 1;
  IF FOUND THEN RETURN jsonb_build_object('workspaceId',w,'reused',true); END IF;
  INSERT INTO public.workspaces(name) VALUES (p_name) RETURNING id INTO w;
  INSERT INTO public.workspace_members(workspace_id,user_id,role) VALUES (w,p_user,'owner');
  loc := 'loc-' || w;
  INSERT INTO public.locations(id,workspace_id,name,goals) VALUES (loc,w,p_name || ' Central','["occupancy","speed-to-lead"]');
  RETURN jsonb_build_object('workspaceId',w,'locationId',loc);
END;
$$;
REVOKE ALL ON FUNCTION public.provision_workspace(uuid,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.provision_workspace(uuid,text) TO service_role;

-- Only the authenticated API may pass an actor. Validate the actor again and
-- scope both the import metadata and every changed lead to their workspace.
CREATE OR REPLACE FUNCTION public.apply_lead_import(p_workspace uuid,p_actor uuid,p_batch uuid,p_records jsonb,p_undo boolean)
RETURNS void LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
DECLARE changes jsonb;
BEGIN
  IF NOT EXISTS (SELECT FROM public.workspace_members WHERE workspace_id=p_workspace
    AND user_id=p_actor AND role IN ('owner','admin','operator')) THEN
    RAISE insufficient_privilege;
  END IF;
  IF p_batch IS NOT NULL THEN
    UPDATE public.import_batches SET status=CASE WHEN p_undo THEN 'Rolled Back' ELSE 'Imported' END
      WHERE workspace_id=p_workspace AND id=p_batch
      AND status=CASE WHEN p_undo THEN 'Imported' ELSE 'Completed' END;
    IF NOT FOUND THEN RAISE SQLSTATE 'PT409' USING MESSAGE='Batch is unavailable or already processed'; END IF;
  END IF;
  IF p_undo THEN
    IF p_batch IS NULL THEN RAISE EXCEPTION 'Batch required'; END IF;
    DELETE FROM public.leads WHERE workspace_id=p_workspace AND "customFields"->>'importBatchId'=p_batch::text;
  ELSE
    PERFORM set_config('request.jwt.claim.sub',p_actor::text,true);
    SELECT jsonb_agg(jsonb_build_object('row',r,'expected',r->'revision')) INTO changes
      FROM jsonb_array_elements(p_records) AS r;
    IF changes IS NOT NULL THEN
      PERFORM public.save_workspace_changes(p_workspace,jsonb_build_object('leads',changes));
    END IF;
  END IF;
END;
$$;
REVOKE ALL ON FUNCTION public.apply_lead_import(uuid,uuid,uuid,jsonb,boolean) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.apply_lead_import(uuid,uuid,uuid,jsonb,boolean) TO service_role;
GRANT EXECUTE ON FUNCTION public.save_workspace_changes(uuid,jsonb) TO service_role;
NOTIFY pgrst, 'reload schema';

-- Save the lead, replay key, credential use and activity together.
CREATE OR REPLACE FUNCTION public.accept_lead_webhook(p_credential uuid,p_key text,p_lead jsonb)
RETURNS text LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
DECLARE cred public.ingestion_credentials; candidate public.leads; previous_id text;
BEGIN
  SELECT * INTO cred FROM public.ingestion_credentials WHERE id=p_credential AND revoked_at IS NULL
    AND (expires_at IS NULL OR expires_at>now()) FOR UPDATE;
  IF NOT FOUND THEN RAISE insufficient_privilege; END IF;
  IF p_key IS NOT NULL THEN
    SELECT lead_id INTO previous_id FROM public.ingestion_events WHERE credential_id=cred.id AND idempotency_key=p_key;
    IF FOUND THEN RETURN previous_id; END IF;
  END IF;
  candidate := jsonb_populate_record(null::public.leads,p_lead);
  IF candidate.workspace_id IS DISTINCT FROM cred.workspace_id OR
     (candidate."locationId" IS NOT NULL AND NOT EXISTS (SELECT FROM public.locations WHERE workspace_id=cred.workspace_id AND id=candidate."locationId"))
     THEN RAISE insufficient_privilege; END IF;
  candidate.revision := 0;
  candidate.created_at := now();
  INSERT INTO public.leads SELECT candidate.*;
  INSERT INTO public.ingestion_events(credential_id,workspace_id,idempotency_key,lead_id,status_code)
    VALUES (cred.id,cred.workspace_id,p_key,candidate.id,201);
  UPDATE public.ingestion_credentials SET last_used_at=now() WHERE id=cred.id;
  INSERT INTO public.audit_logs(id,workspace_id,timestamp,action,details,"locationId")
    VALUES ('audit-' || gen_random_uuid(),cred.workspace_id,now()::text,'Lead ingested',
      'Lead ' || candidate.id || ' accepted by credential ' || cred.token_prefix,candidate."locationId");
  RETURN candidate.id;
END;
$$;
REVOKE ALL ON FUNCTION public.accept_lead_webhook(uuid,text,jsonb) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.accept_lead_webhook(uuid,text,jsonb) TO service_role;
NOTIFY pgrst, 'reload schema';
