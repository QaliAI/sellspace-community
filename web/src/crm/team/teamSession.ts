import { supabase } from '../../supabaseClient'
import { resolveSignInWorkspace } from './workspaceResolution'
import type { ResolveWorkspaceResult } from './workspaceResolution'

// Invitation links look like /app#invite=ss_inv_... The fragment is never sent
// to a server. It is moved into localStorage and removed from the address bar
// straight away, so it is not left in history or shared screenshots.
const PENDING_INVITE_KEY = 'sellspace_pending_invite'
const LAST_WORKSPACE_KEY = 'sellspace_last_workspace'

export function capturePendingInvite(): string | null {
  try {
    const match = window.location.hash.match(/invite=(ss_inv_[A-Za-z0-9_-]+)/)
    if (match) {
      localStorage.setItem(PENDING_INVITE_KEY, match[1])
      window.history.replaceState(null, '', window.location.pathname + window.location.search)
    }
    return localStorage.getItem(PENDING_INVITE_KEY)
  } catch {
    return null
  }
}

export function getPendingInvite(): string | null {
  try {
    return localStorage.getItem(PENDING_INVITE_KEY)
  } catch {
    return null
  }
}

export function clearPendingInvite() {
  try {
    localStorage.removeItem(PENDING_INVITE_KEY)
  } catch {
    // storage unavailable; nothing to clear
  }
}

export function rememberWorkspace(workspaceId: string) {
  try {
    localStorage.setItem(LAST_WORKSPACE_KEY, workspaceId)
  } catch {
    // storage unavailable; the oldest workspace will be chosen next time
  }
}

export interface AcceptResult {
  ok: boolean
  status: number
  workspaceId?: string
  message?: string
}

export async function acceptInvite(accessToken: string, token: string): Promise<AcceptResult> {
  try {
    const response = await fetch('/api/team', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${accessToken}` },
      body: JSON.stringify({ action: 'accept', token }),
    })
    const body = await response.json().catch(() => ({}))
    if (response.ok && body.workspaceId) {
      clearPendingInvite()
      rememberWorkspace(body.workspaceId)
      return { ok: true, status: response.status, workspaceId: body.workspaceId }
    }
    // Wrong account (403) keeps the link so the person can sign in with the
    // invited address. Used, withdrawn or expired links are dropped.
    if ([400, 404, 409, 410].includes(response.status)) clearPendingInvite()
    return { ok: false, status: response.status, message: body.message || 'The invitation could not be accepted.' }
  } catch {
    return { ok: false, status: 0, message: 'The invitation could not be accepted. Check your connection and try again.' }
  }
}

export interface WorkspaceChoice {
  id: string
  name: string
  role: string
}

// Workspaces the signed-in user belongs to, readable under RLS
// (members_select and workspaces_select policies).
export async function listMyWorkspaces(userId: string): Promise<WorkspaceChoice[]> {
  if (!supabase) return []
  const { data: memberships } = await supabase
    .from('workspace_members')
    .select('workspace_id, role, created_at')
    .eq('user_id', userId)
    .order('created_at', { ascending: true })
  if (!memberships || memberships.length === 0) return []
  const ids = memberships.map(row => row.workspace_id as string)
  const { data: workspaces } = await supabase.from('workspaces').select('id, name').in('id', ids)
  return memberships.map(row => ({
    id: row.workspace_id as string,
    role: String(row.role || 'operator'),
    name: workspaces?.find(workspace => workspace.id === row.workspace_id)?.name || 'Workspace',
  }))
}

// The last workspace used on this browser if the user still belongs to it,
// otherwise the oldest membership.
export async function chooseWorkspace(userId: string): Promise<string | null> {
  const workspaces = await listMyWorkspaces(userId)
  if (workspaces.length === 0) return null
  let last: string | null = null
  try {
    last = localStorage.getItem(LAST_WORKSPACE_KEY)
  } catch {
    last = null
  }
  const chosen = workspaces.find(workspace => workspace.id === last) || workspaces[0]
  rememberWorkspace(chosen.id)
  return chosen.id
}

export async function signOutEverywhereLocal() {
  try {
    if (supabase) await supabase.auth.signOut()
  } finally {
    try {
      // The CRM mirrors records into browser storage. Clear them so the next
      // person on a shared front-desk computer cannot read them. The last-used
      // workspace id and the setup flag are tenant state too. A pending
      // invitation is kept on purpose: the wrong-account path has to survive a
      // sign-out and sign-in with the invited address.
      const keys = Object.keys(localStorage).filter(key => key.startsWith('crm_') || key.startsWith('relations_'))
      for (const key of [...keys, 'sellspace_auth_session', 'sellspace_demo_mode', 'pending_workspace_name', 'sellspace_onboarding_complete', LAST_WORKSPACE_KEY]) {
        localStorage.removeItem(key)
      }
    } catch {
      // storage unavailable
    }
  }
}

// Server-verified workspace provisioning. Idempotent: the API returns the
// caller's existing workspace rather than creating a second one.
async function provisionWorkspace(accessToken: string, name: string): Promise<string> {
  const res = await fetch('/api/sync?action=provision', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ accessToken, workspaceName: name }),
  })
  const json = await res.json().catch(() => ({} as { workspaceId?: string; message?: string }))
  if (!res.ok || !json.workspaceId) {
    throw new Error(json.message || 'We could not finish setting up your workspace.')
  }
  return json.workspaceId
}

// Which workspace this sign-in belongs to: an accepted invitation first, then
// an existing membership, and only then a new workspace.
export async function resolveWorkspaceForSession(
  accessToken: string,
  userId: string,
  options: { allowProvision: boolean; provisionName?: string },
): Promise<ResolveWorkspaceResult> {
  return resolveSignInWorkspace({
    inviteToken: getPendingInvite(),
    acceptInvitation: token => acceptInvite(accessToken, token),
    pickWorkspace: () => chooseWorkspace(userId),
    provision: name => provisionWorkspace(accessToken, name),
    allowProvision: options.allowProvision,
    provisionName: options.provisionName,
  })
}
