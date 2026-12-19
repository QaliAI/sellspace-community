import { useState } from 'react'
import { getApiAuthHeaders } from '../helpers'

export function CalendarSubscription({workspaceId, sample}: { workspaceId: string, sample: boolean }) {
  const [url,setUrl] = useState('')
  const [message,setMessage] = useState('')
  const [busy,setBusy] = useState(false)
  async function update(action: 'create-calendar' | 'revoke-calendar') {
    setBusy(true)
    setMessage('')
    try {
      const result = await fetch('/api/sync', {method:'POST', headers: await getApiAuthHeaders(), body:JSON.stringify({action,workspaceId})})
      const data = await result.json()
      if (!result.ok || !(data.revoked || data.path)) throw new Error()
      setUrl(data.path ? window.location.origin + data.path : '')
      setMessage(data.path ? 'Subscribe by URL in your calendar app. Keep this link private.' : 'Calendar link revoked.')
    } catch { setMessage('Could not update your link. Check your connection and workspace permissions.') }
    finally { setBusy(false) }
  }
  return <details className="crm-panel" style={{padding:14, marginBottom:12}}>
    <summary style={{cursor:'pointer'}}>Subscribe to tour calendar</summary>
    <p>One-way updates for tour times only. Use the workspace time zone in your calendar. Anyone with the link can see the schedule.</p>
    {sample ? <p>Calendar links are available in a signed-in workspace.</p> : <>
      <button className="button" disabled={busy} onClick={() => update('create-calendar')}>Create or replace my link</button>
      <button className="button" disabled={busy} onClick={() => update('revoke-calendar')}>Revoke my link</button>
      {url && <input aria-label="Calendar subscription URL" className="crm-input" readOnly value={url} onFocus={e=>e.target.select()} />}
      <p role="status">{message}</p>
    </>}
  </details>
}
