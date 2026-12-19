import { useState } from 'react'
import type { Lead, Tour, InventoryUnit, CrmTask, ProposalQuote } from '../types'
import type { WorkspaceChoice } from './teamSession'
import BrandLogo from '../../brand/BrandLogo'

type Props = {
  leads: Lead[], tours: Tour[], inventory: InventoryUnit[], tasks: CrmTask[], proposals: ProposalQuote[],
  myWorkspaces: WorkspaceChoice[], activeWorkspaceId: string,
  switchWorkspace: (id: string) => void, handleSignOut: () => void
}

export function ViewerWorkspace({ leads, tours, inventory, tasks, proposals, myWorkspaces,
  activeWorkspaceId, switchWorkspace, handleSignOut }: Props) {
  const [search, setSearch] = useState('')
  const [limit, setLimit] = useState(75)
  const [tab, setTab] = useState('Leads')
  const leadNames = new Map(leads.map(lead => [lead.id, lead.name]))
  const records = tab === 'Leads' ? leads.map(l => [l.name, l.company, l.email, l.phone, l.status, l.interest])
    : tab === 'Tours' ? tours.map(t => [t.leadName, t.scheduledAt, t.status, t.type])
    : tab === 'Spaces' ? inventory.map(i => [i.name, i.type, i.status, '$' + i.monthlyPrice + '/mo'])
    : tab === 'Tasks' ? tasks.map(t => [t.title, leadNames.get(t.leadId), t.dueDate, t.completed ? 'Done' : 'Open'])
    : proposals.map(p => [leadNames.get(p.leadId), p.status, '$' + p.monthlyPrice + '/mo', p.validUntil])
  const rows = records.map(r => r.filter(Boolean).join(' · ')).filter(r => r.toLowerCase().includes(search.trim().toLowerCase()))
  return <main className="crm-app" style={{height:'100dvh', overflowY:'auto', padding:24}}>
    <section style={{maxWidth:960, margin:'auto', display:'grid', gap:16}}>
      <header style={{display:'flex', gap:12, flexWrap:'wrap', alignItems:'center'}}>
        <BrandLogo />
        <select className="crm-select" aria-label="Workspace" value={activeWorkspaceId} onChange={e => switchWorkspace(e.target.value)}>
          {myWorkspaces.map(w => <option key={w.id} value={w.id}>{w.name}</option>)}
        </select>
        <button className="button" onClick={handleSignOut}>Sign out</button>
      </header>
      <h1>Read-only workspace</h1>
      <nav style={{display:'flex',gap:8,flexWrap:'wrap'}}>
        {['Leads','Tours','Spaces','Tasks','Proposals'].map(item =>
          <button className={'button ' + (item === tab ? 'primary' : '')} key={item} aria-pressed={item===tab}
            onClick={() => { setTab(item); setLimit(75); setSearch('') }}>{item}</button>)}
      </nav>
      <input className="crm-input" type="search" aria-label="Search records" placeholder={'Search ' + tab.toLowerCase()}
        value={search} onChange={e => {setSearch(e.target.value); setLimit(75)}} />
      <strong>{tab} ({rows.length})</strong>
      {rows.slice(0, limit).map((row, i) => <div style={{overflowWrap:'anywhere',borderBottom:'1px solid var(--line)',paddingBottom:12}} key={i}>{row}</div>)}
      {rows.length > limit && <button className="button" onClick={() => setLimit(limit+75)}>Show more</button>}
    </section>
  </main>
}
