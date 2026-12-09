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
