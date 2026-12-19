import { useCallback, useEffect, useState } from 'react'
import type { FormEvent } from 'react'

interface Member {
  userId: string
  email: string
  role: string
  joinedAt: string
  isYou?: boolean
}

interface Invite {
  id: string
  email: string
  role: string
  expires_at: string
}

export interface TeamViewProps {
  workspaceId: string
  isSandbox: boolean
  getApiAuthHeaders: () => Promise<Record<string, string>>
}

const ROLE_HELP: Record<string, string> = {
  owner: 'All CRM work, team roles, removing anyone, and provider credentials',
  admin: 'All CRM work, inviting and removing operators, and website-form credentials',
  viewer: 'Read-only workspace access',
  operator: 'Leads, tours, tasks, notes and proposals',
}

function formatDate(value: string) {
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? '' : date.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })
}

export function TeamView({ workspaceId, isSandbox, getApiAuthHeaders }: TeamViewProps) {
  const [members, setMembers] = useState<Member[]>([])
  const [invites, setInvites] = useState<Invite[]>([])
  const [yourRole, setYourRole] = useState('')
  const [loading, setLoading] = useState(!isSandbox)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [email, setEmail] = useState('')
  const [role, setRole] = useState('operator')
  const [inviteLink, setInviteLink] = useState('')
  const [busy, setBusy] = useState(false)

  const load = useCallback(async () => {
    if (isSandbox) return
    setLoading(true)
    setError('')
    try {
      const headers = await getApiAuthHeaders()
      const response = await fetch(`/api/team?workspaceId=${encodeURIComponent(workspaceId)}`, { headers })
      const body = await response.json().catch(() => ({}))
      if (!response.ok) throw new Error(body.message || 'The team could not be loaded.')
      setMembers(body.members || [])
      setInvites(body.invites || [])
      setYourRole(body.yourRole || '')
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : 'The team could not be loaded.')
    } finally {
      setLoading(false)
    }
  }, [getApiAuthHeaders, isSandbox, workspaceId])

  useEffect(() => {
    void load()
  }, [load])

  const send = async (payload: Record<string, unknown>) => {
    setBusy(true)
    setError('')
    setNotice('')
    try {
      const headers = await getApiAuthHeaders()
      const response = await fetch('/api/team', {
        method: 'POST',
        headers,
        body: JSON.stringify({ workspaceId, ...payload }),
      })
      const body = await response.json().catch(() => ({}))
      if (!response.ok) throw new Error(body.message || 'The change was not saved.')
      return body
    } catch (sendError) {
      setError(sendError instanceof Error ? sendError.message : 'The change was not saved.')
      return null
    } finally {
      setBusy(false)
    }
  }

  const invite = async (event: FormEvent) => {
    event.preventDefault()
    const body = await send({ action: 'invite', email, role })
    if (!body) return
    setInviteLink(body.acceptUrl || '')
    setEmail('')
    setNotice(`Invitation created for ${body.invite?.email}. SellSpace does not email it: copy the link and send it yourself. It works once and expires in 7 days.`)
    void load()
  }

  const canManage = yourRole === 'owner' || yourRole === 'admin'
  const isOwner = yourRole === 'owner'

  if (isSandbox) {
    return (
      <div>
        <div className="crm-page-head">
          <div>
            <h2>Team</h2>
            <p>Invite staff and set what they can do.</p>
          </div>
        </div>
        <div className="crm-panel crm-empty">
          <strong>Team members need a live workspace</strong>
          The demo has no real accounts. Sign up at /app to invite your team.
        </div>
      </div>
    )
  }

  return (
    <div>
      <div className="crm-page-head">
        <div>
          <h2>Team</h2>
          <p>{members.length} {members.length === 1 ? 'member' : 'members'}{yourRole ? ` · You are ${yourRole === 'admin' ? 'an' : 'the'} ${yourRole}` : ''}</p>
        </div>
      </div>

      {error ? <div className="crm-badge tone-danger" role="alert" style={{ height: 'auto', padding: '8px 10px', marginBottom: '12px', whiteSpace: 'normal', width: '100%' }}>{error}</div> : null}
      {notice ? <div className="crm-badge tone-ok" role="status" style={{ height: 'auto', padding: '8px 10px', marginBottom: '12px', whiteSpace: 'normal', width: '100%' }}>{notice}</div> : null}

      <div className="crm-grid cols-2">
        <section className="crm-panel">
          <div className="crm-panel-head">
            <h3>Members</h3>
            <span className="crm-panel-meta">{loading ? 'Loading' : ''}</span>
          </div>
          <div className="crm-panel-body flush">
            <div className="crm-table-wrap">
              <table className="crm-table">
                <thead>
                  <tr>
                    <th>Email</th>
                    <th>Role</th>
                    <th className="crm-hide-sm">Joined</th>
                    <th aria-label="Actions" />
                  </tr>
                </thead>
                <tbody>
                  {members.map(member => {
                    const canRemove = !member.isYou && (isOwner || (yourRole === 'admin' && ['operator', 'viewer'].includes(member.role)))
                    return (
                      <tr key={member.userId}>
                        <td>
                          {member.email || 'Email unavailable'}
                          {member.isYou ? <span className="crm-badge tone-muted" style={{ marginLeft: '6px' }}>You</span> : null}
                        </td>
                        <td>
                          {isOwner && !member.isYou ? (
                            <select
                              className="crm-select"
                              aria-label={`Role for ${member.email}`}
                              value={member.role}
                              disabled={busy}
                              onChange={async event => {
                                const result = await send({ action: 'set-role', userId: member.userId, role: event.target.value })
                                if (result) void load()
                              }}
                            >
                              <option value="owner">Owner</option>
                              <option value="admin">Admin</option>
                              <option value="operator">Operator</option>
                      <option value="viewer">Viewer (read only)</option>
                            </select>
                          ) : (
                            <span className="crm-badge tone-muted" style={{ textTransform: 'capitalize' }}>{member.role}</span>
                          )}
                        </td>
                        <td className="crm-hide-sm">{formatDate(member.joinedAt)}</td>
                        <td style={{ textAlign: 'right' }}>
                          {canRemove ? (
                            <button
                              type="button"
                              className="button small"
                              disabled={busy}
                              onClick={async () => {
                                if (!window.confirm(`Remove ${member.email || 'this member'} from the workspace? They lose access immediately.`)) return
                                const result = await send({ action: 'remove-member', userId: member.userId })
                                if (result) void load()
                              }}
                            >
                              Remove
                            </button>
                          ) : null}
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </section>

        <div className="crm-stack">
          {canManage ? (
            <section className="crm-panel">
              <div className="crm-panel-head">
                <h3>Invite someone</h3>
              </div>
              <form className="crm-panel-body" onSubmit={invite} style={{ display: 'grid', gap: '10px' }}>
                <label className="crm-field">
                  Work email
                  <input className="crm-input" type="email" required value={email} onChange={event => setEmail(event.target.value)} autoComplete="off" />
                </label>
                <label className="crm-field">
                  Role
                  <select className="crm-select" value={role} onChange={event => setRole(event.target.value)}>
                    <option value="operator">Operator</option>
                      <option value="viewer">Viewer (read only)</option>
                    {isOwner ? <option value="admin">Admin</option> : null}
                    {isOwner ? <option value="owner">Owner</option> : null}
                  </select>
                  <span className="crm-row-sub" style={{ whiteSpace: 'normal' }}>{ROLE_HELP[role]}</span>
                </label>
                <div>
                  <button type="submit" className="button primary" disabled={busy || !email.trim()}>Create invitation link</button>
                </div>
                {inviteLink ? (
                  <div style={{ display: 'grid', gap: '6px' }}>
                    <label className="crm-field">
                      Invitation link (shown once)
                      <input className="crm-input" readOnly value={inviteLink} onFocus={event => event.currentTarget.select()} aria-label="Invitation link" />
                    </label>
                    <div>
                      <button type="button" className="button small" onClick={() => { void navigator.clipboard?.writeText(inviteLink); setNotice('Link copied. Send it to the person you invited.') }}>
                        Copy link
                      </button>
                    </div>
                  </div>
                ) : null}
              </form>
            </section>
          ) : (
            <section className="crm-panel crm-empty">
              <strong>Only owners and admins can invite</strong>
              Ask an owner if someone needs access.
            </section>
          )}

          {canManage ? (
            <section className="crm-panel">
              <div className="crm-panel-head">
                <h3>Pending invitations</h3>
                <span className="crm-panel-meta">{invites.length}</span>
              </div>
              <div className="crm-panel-body flush">
                {invites.length === 0 ? (
                  <div className="crm-empty">No invitations waiting.</div>
                ) : (
                  <div className="crm-rows">
                    {invites.map(item => (
                      <div className="crm-row" key={item.id}>
                        <div className="crm-row-main">
                          <div className="crm-row-title">{item.email}</div>
                          <div className="crm-row-sub" style={{ textTransform: 'capitalize' }}>{item.role} · expires {formatDate(item.expires_at)}</div>
                        </div>
                        <button
                          type="button"
                          className="button small"
                          disabled={busy}
                          onClick={async () => {
                            const result = await send({ action: 'revoke-invite', inviteId: item.id })
                            if (result) void load()
                          }}
                        >
                          Withdraw
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </section>
          ) : null}

          <section className="crm-panel">
            <div className="crm-panel-head">
              <h3>Roles</h3>
            </div>
            <div className="crm-panel-body crm-row-sub" style={{ whiteSpace: 'normal', display: 'grid', gap: '4px' }}>
              <span><strong>Owner:</strong> {ROLE_HELP.owner}.</span>
              <span><strong>Admin:</strong> {ROLE_HELP.admin}.</span>
              <span><strong>Operator:</strong> {ROLE_HELP.operator}.</span>
              <span>Nobody, including owners, can view a stored provider secret after it is saved.</span>
              <span><strong>Viewer</strong> can read workspace records without editing.</span>
            </div>
          </section>
        </div>
      </div>
    </div>
  )
}
