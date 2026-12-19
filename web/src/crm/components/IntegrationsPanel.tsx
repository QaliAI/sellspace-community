import { useState, useEffect } from 'react'
import { getApiAuthHeaders } from '../helpers'
import { INTEGRATIONS, INTEGRATION_STATES, integrationState, stateMeta } from '../integrations'
import type { InventoryUnit } from '../types'
import { ResourcePicker } from './ResourcePicker'

const fields: Record<string, [string,string][]> = {
  officernd: [['officerndClientId','Client ID'],['officerndClientSecret','Client secret']],
  nexudus: [['nexudusClientSecret','API bearer token']],
  deskworks: [['deskworksHostDomain','Feed hostname'],['deskworksApiKey','Feed bearer token']],
  kisi: [['kisiPlaceId','Place ID'],['kisiApiKey','API key']],
  stripe: [['stripeSecretKey','Secret key']],
  twilio: [['twilioAccountSid','Account SID'],['twilioAuthToken','Auth token'],['twilioNumber','Sender number']],
}
type Props = {
  activeWorkspaceId:string, isSandbox:boolean, brandName:string, zapierWebhookUrl:string,
  setZapierWebhookUrl:(url:string)=>void, setActiveTab:(tab:string)=>void,
  dispatchOutboundWebhook:(event:string, payload:unknown)=>Promise<boolean>,
  showToast:(text:string, tone:'warn'|'ok')=>void,
  inventory:InventoryUnit[], locationId?:string, add:(unit:InventoryUnit)=>void,
}
export function IntegrationsPanel({activeWorkspaceId, isSandbox, brandName, zapierWebhookUrl,
  setZapierWebhookUrl, setActiveTab, dispatchOutboundWebhook, showToast, inventory, locationId, add}:Props) {
  const [webhookStatus,setWebhookStatus] = useState<string|null>(null)
  const [health,setHealth] = useState(false)
  const [version,refresh] = useState(0)
  const [busy,setBusy] = useState(false)
  const [vaultConnections,setConnections] = useState<Record<string,boolean>|null>(null)
  useEffect(() => {
    if (isSandbox) return
    let cancelled = false
    void (async () => {
      const headers = await getApiAuthHeaders()
      const res = await fetch('/api/vault?workspaceId='+encodeURIComponent(activeWorkspaceId),{headers})
      if (res.ok) {
        const data = await res.json()
        if (!cancelled) setConnections(data.connections ?? null)
      }
    })().catch(() => { if (!cancelled) setConnections(null) })
    return () => { cancelled = true }
  }, [activeWorkspaceId, isSandbox, version])

  async function save(form:HTMLFormElement) {
    if (isSandbox) return
    setBusy(true)
    try {
      const secrets: Record<string, string> = {}
      new FormData(form).forEach((value, key) => { secrets[key] = String(value) })
      const res = await fetch('/api/vault',{method:'POST',headers:await getApiAuthHeaders(),
        body:JSON.stringify({workspaceId:activeWorkspaceId,secrets})})
      const data = await res.json()
      if (!res.ok || data.status !== 'success') return showToast(data.message || 'Could not save credentials.', 'warn')
      form.reset()
      refresh(n=>n+1)
      showToast('Saved credentials. Preview resources to check platform access.','ok')
    } catch { showToast('Could not reach the vault.', 'warn') }
    finally { setBusy(false) }
  }
  return <div style={{display:'grid',minWidth:0,gap:16}}>
    <nav style={{display:'flex',gap:8,flexWrap:'wrap'}}>
      <button className="button" aria-pressed={!health} onClick={() => setHealth(false)}>Credentials</button>
      <button className="button" aria-pressed={health} onClick={() => setHealth(true)}>Status of every integration</button>
    </nav>
    {!health ? <div style={{display:'grid',gap:16,gridTemplateColumns:'repeat(auto-fit,minmax(min(100%,380px),1fr))'}}>
      <section className="crm-panel" style={{padding:18,minWidth:0}}>
        <h2>Connected Coworking Software Stack</h2>
        <p>{isSandbox ? 'Sample workspace. Provider requests are disabled.' : 'Owners can save provider keys. Owners and admins can review available spaces before importing.'}</p>
        {INTEGRATIONS.filter(item => fields[item.id]).map(item =>
          <details key={item.id} style={{padding:'16px 0',borderTop:'1px solid var(--line)'}}>
            <summary style={{cursor:'pointer',fontWeight:700}}>{item.name} · {stateMeta(integrationState(item,{vault:vaultConnections,isSandbox})).label}</summary>
            <p>{item.works}</p>
            {!isSandbox && <>
              <form onSubmit={e=>{ e.preventDefault(); void save(e.currentTarget) }} style={{display:'grid',gap:12}}>
                {fields[item.id].map(([key,label]) => <label className="crm-field" key={key}>{label}
                  <input className="crm-input" type="password" autoComplete="new-password" name={key} required />
                </label>)}
                <button className="button" disabled={busy}>Save credentials</button>
              </form>
              {item.kind==='provider' && <ResourcePicker key={version} {...{inventory, locationId, add}} provider={item.id} workspaceId={activeWorkspaceId} />}
            </>}
          </details>)}
        <button className="button" onClick={()=>setActiveTab('migration')}>Import CSV</button>
      </section>
            {/* Webhooks & Data Tools */}
            <div style={{ display: 'grid', gap: '16px', alignContent: 'start' }}>
              <section className="crm-panel">
                <div className="crm-panel-head">
                  <h3>Website Lead Intake API</h3>
                </div>
                <div className="crm-panel-body" style={{ display: 'grid', gap: '10px' }}>
                  <p style={{ margin: 0, fontSize: '12.5px', color: 'var(--c-text-3)' }}>
                    Send website form leads directly into this workspace using a hashed workspace ingestion key in the Authorization header. Query-string keys are rejected.
                  </p>
                  <div style={{ background: 'var(--c-canvas)', padding: '10px 12px', borderRadius: '6px', border: '1px solid var(--c-border)', fontFamily: 'monospace', fontSize: '11.5px', color: 'var(--c-text)' }}>
                    <strong>POST /api/webhooks/leads</strong><br />
                    Authorization: Bearer ss_ing_…
                  </div>
                  <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                    <button type="button" className="button small" onClick={() => setWebhookStatus('Create an ingestion credential under Import & Migration. Use it as a bearer token.')}>
                      Show ingestion requirements
                    </button>
                    <button type="button" className="button small" onClick={() => setActiveTab('migration')}>
                      Open CSV Import
                    </button>
                  </div>
                </div>
              </section>

              <section className="crm-panel">
                <div className="crm-panel-head">
                  <h3>Outbound Webhook (Zapier / Make)</h3>
                </div>
                <div className="crm-panel-body" style={{ display: 'grid', gap: '10px' }}>
                  <p style={{ margin: 0, fontSize: '12.5px', color: 'var(--c-text-3)' }}>
                    Forward CRM events to your own automation endpoint (Zapier Catch Hook, Make, or n8n).
                  </p>
                  <label className="crm-field">
                    <span>Catch Webhook URL</span>
                    <input
                      id="zapier-webhook-url-input"
                      type="url"
                      className="crm-input"
                      value={zapierWebhookUrl}
                      onChange={e => setZapierWebhookUrl(e.target.value)}
                      placeholder="https://hooks.zapier.com/hooks/catch/..."
                    />
                  </label>
                  <div>
                    <button
                      type="button"
                      className="button small primary"
                      onClick={async () => {
                        if (isSandbox || !zapierWebhookUrl) {
                          showToast('Enter a webhook URL first.', 'warn');
                          return;
                        }
                        setWebhookStatus('Sending test payload...');
                        const sent = await dispatchOutboundWebhook('crm.test_trigger', {
                          message: 'SellSpace CRM outbound webhook test',
                          activeBrand: brandName || 'SellSpace',
                        });
                        setWebhookStatus(null);
                        showToast(sent ? 'Webhook endpoint accepted the request.' : 'Webhook delivery could not be confirmed.', sent ? 'ok' : 'warn');
                      }}
                    >
                      Send test payload
                    </button>
                  </div>
                </div>
              </section>
            </div>
    </div> : (
          <section className="crm-panel">
            <div className="crm-panel-head">
              <h3>Integration status</h3>
              <span className="crm-panel-meta">{isSandbox ? 'Demo workspace: nothing here is connected' : 'Based on what the server reports'}</span>
            </div>
            <div className="crm-panel-body" style={{ borderBottom: '1px solid var(--c-border)' }}>
              <div className="crm-status-legend">
                {Object.entries(INTEGRATION_STATES).map(([id, meta]) => (
                  <span key={id} className={`crm-badge tone-${meta.tone}`} title={meta.description}>{meta.label}</span>
                ))}
              </div>
              <p className="crm-row-sub" style={{ margin: '8px 0 0', whiteSpace: 'normal' }}>
                Saved keys are unverified. Preview resources to check access. No platform runs a background import.
              </p>
            </div>
            <div className="crm-table-wrap">
              <table className="crm-table">
                <thead>
                  <tr>
                    <th>Integration</th>
                    <th>Status</th>
                    <th>What works today</th>
                    <th className="crm-hide-sm">Alternative</th>
                    <th className="crm-hide-sm">Costs outside SellSpace</th>
                  </tr>
                </thead>
                <tbody>
                  {INTEGRATIONS.map(integration => {
                    const state = integrationState(integration, { vault: vaultConnections, isSandbox })
                    const meta = stateMeta(state)
                    return (
                      <tr key={integration.id}>
                        <td>
                          <div style={{ fontWeight: 600 }}>{integration.name}</div>
                          <div className="crm-row-sub">{integration.category}</div>
                        </td>
                        <td><span className={`crm-badge tone-${meta.tone}`} title={meta.description}>{meta.label}</span></td>
                        <td style={{ whiteSpace: 'normal', minWidth: '240px' }}>
                          {integration.works}
                          {integration.requires ? <div className="crm-row-sub" style={{ whiteSpace: 'normal' }}>Requires: {integration.requires}</div> : null}
                        </td>
                        <td className="crm-hide-sm" style={{ whiteSpace: 'normal', minWidth: '200px' }}>{integration.alternative}</td>
                        <td className="crm-hide-sm" style={{ whiteSpace: 'normal', minWidth: '160px' }}>{integration.fees}</td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          </section>
    )}
    {webhookStatus && <p role="status">{webhookStatus}</p>}
  </div>
}
