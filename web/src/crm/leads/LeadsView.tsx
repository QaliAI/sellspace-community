import { ProposalDownload } from '../proposals/ProposalDownload'
import React, { useEffect, useMemo, useState } from 'react'
import type { CrmTask, Lead, Location, Tour, ProposalQuote, InventoryUnit, CustomField } from '../types'
import { pipelineStages } from '../constants'
import { LOST_REASONS, allStages, eventStages } from '../pipelines'
import { leadExportFilename, leadsToCsv } from '../leadExport'
import {
  LEAD_SORTS,
  daysSinceActivity,
  filterAndSortLeads,
  formatMoney,
  formatShortDate,
  isEventLead,
  isLostLead,
  isWonLead,
  lastActivityDate,
  leadFieldValue,
  hasReply,
  leadLocationName,
  leadEventValue,
  leadMonthlyValue,
  nextActionForLead,
  relativeDay,
  stageProbability,
  todayIso,
  TOUR_STAGES,
} from '../metrics'

function webLink(value: string) {
  try {
    const text = value.trim()
    const link = new URL(/^[a-z][a-z0-9+.-]*:/i.test(text) ? text : 'https://' + text)
    if (link.username || link.password) return null
    if (link.href.startsWith('https://') || link.href.startsWith('http://')) return link.href
  } catch { /* Leave malformed custom fields as plain text. */ }
  return null
}

export interface LeadsViewProps {
  brandName: string;
  isSample: boolean;
  leads: Lead[];
  setLeads: React.Dispatch<React.SetStateAction<Lead[]>>;
  tours: Tour[];
  setTours: React.Dispatch<React.SetStateAction<Tour[]>>;
  proposals: ProposalQuote[];
  setProposals: React.Dispatch<React.SetStateAction<ProposalQuote[]>>;
  inventory: InventoryUnit[];
  activeWorkspaceId: string;
  customFields: CustomField[];
  selectedLeadId: string | null;
  setSelectedLeadId: (id: string | null) => void;
  setActiveProposalLeadId: (id: string | null) => void;
  logSystemAction: (actionName: string, detailText: string, stateSnapshotObj?: unknown) => void;
  setLoggingTourId: (id: string | null) => void;
  handleMovePipelineStage: (leadId: string, stage: string) => void;
  getApiAuthHeaders: () => Promise<Record<string, string>>;
  handleOpenDraftAssistant: (lead: Lead, type: 'email' | 'sms') => void;
  handleSendDraftResponse: () => void;
  setAiDraftMessage: React.Dispatch<React.SetStateAction<string | null>>;
  aiDraftMessage: string | null;
  stripePaymentLinks: Record<string, string>;
  setStripePaymentLinks: React.Dispatch<React.SetStateAction<Record<string, string>>>;
  handleUpdateProposalStatus: (proposalId: string, newStatus: 'Sent' | 'Accepted' | 'Declined') => void;
  handleAddManualLead: (e: React.FormEvent) => void;
  setActiveTab: (tab: string) => void;
  tasks?: CrmTask[];
  setTasks?: React.Dispatch<React.SetStateAction<CrmTask[]>>;
  locations?: Location[];
  today?: string;
  onNotify?: (message: string, tone?: 'info' | 'ok' | 'warn' | 'danger') => void;
}

const PRODUCT_OPTIONS = ['Private Office', 'Dedicated Desk', 'Hot Desk', 'Virtual Office', 'Day Pass', 'Meeting Room', 'Event Space']

function StageOptions({ current }: { current?: string }) {
  return (
    <>
      <optgroup label="Memberships">
        {pipelineStages.map(stage => <option key={stage} value={stage}>{stage}</option>)}
      </optgroup>
      <optgroup label="Meeting rooms & events">
        {eventStages.map(stage => <option key={stage} value={stage}>{stage}</option>)}
      </optgroup>
      {current && !allStages.includes(current) ? <option value={current}>{current}</option> : null}
    </>
  )
}

type LeadDraft = {
  name: string
  company: string
  email: string
  phone: string
  interest: string
  teamSize: string
  startDate: string
  source: string
  locationId: string
  budget: string
  contractTerm: string
  owner: string
  brokerReferral: string
  lostReason: string
}

function draftFromLead(lead: Lead): LeadDraft {
  return {
    name: lead.name || '',
    company: lead.company || '',
    email: lead.email || '',
    phone: lead.phone || '',
    interest: lead.interest || '',
    teamSize: String(lead.teamSize || 1),
    startDate: lead.startDate || '',
    source: lead.source || '',
    locationId: String(lead.locationId || ''),
    budget: leadFieldValue(lead, 'budget'),
    contractTerm: leadFieldValue(lead, 'contractTerm'),
    owner: leadFieldValue(lead, 'owner'),
    brokerReferral: leadFieldValue(lead, 'brokerReferral'),
    lostReason: leadFieldValue(lead, 'lostReason'),
  }
}

function stageTone(status: string) {
  if (status === 'New Inquiry') return 'tone-warn'
  if (status.startsWith('Won')) return 'tone-ok'
  if (status === 'Lost') return 'tone-danger'
  if (TOUR_STAGES.includes(status)) return 'tone-info'
  return ''
}

function Fact({ label, value }: { label: string; value: React.ReactNode }) {
  const empty = value === '' || value === null || value === undefined
  return (
    <div className="crm-fact">
      <dt>{label}</dt>
      <dd className={empty ? 'is-empty' : undefined}>{empty ? 'Not recorded' : value}</dd>
    </div>
  )
}

export function LeadsView({
  brandName,
  isSample,
  leads,
  setLeads,
  tours,
  setTours,
  proposals,
  setProposals,
  inventory,
  activeWorkspaceId,
  customFields,
  selectedLeadId,
  setSelectedLeadId,
  setActiveProposalLeadId,
  logSystemAction,
  setLoggingTourId,
  handleMovePipelineStage,
  getApiAuthHeaders,
  handleOpenDraftAssistant,
  handleSendDraftResponse,
  setAiDraftMessage,
  aiDraftMessage,
  stripePaymentLinks,
  setStripePaymentLinks,
  handleUpdateProposalStatus,
  handleAddManualLead,
  setActiveTab,
  tasks = [],
  setTasks,
  locations = [],
  today = todayIso(),
  onNotify,
}: LeadsViewProps) {
  const notify = (message: string, tone: 'info' | 'ok' | 'warn' | 'danger' = 'info') => {
    if (onNotify) onNotify(message, tone)
  }
  // Tiny local states for LeadsView internal features
  const [deposit, setDeposit] = useState('')
  const [stripeGeneratingForLeadId, setStripeGeneratingForLeadId] = useState<string | null>(null)
  const [enrichingLeadId, setEnrichingLeadId] = useState<string | null>(null)
  const [twilioSmsTexts, setTwilioSmsTexts] = useState<Record<string, string>>({})

  const [query, setQuery] = useState('')
  const [stageFilter, setStageFilter] = useState('all')
  const [sourceFilter, setSourceFilter] = useState('all')
  const [interestFilter, setInterestFilter] = useState('all')
  const [sort, setSort] = useState('recent')
  const [editDraft, setEditDraft] = useState<LeadDraft | null>(null)
  const [noteText, setNoteText] = useState('')
  const [taskTitle, setTaskTitle] = useState('')
  const [taskDue, setTaskDue] = useState('')
  const [taskCategory, setTaskCategory] = useState<CrmTask['category']>('Call')

  useEffect(() => {
    setEditDraft(null)
    setDeposit('')
    setNoteText('')
    setTaskTitle('')
    setTaskDue('')
  }, [selectedLeadId])

  const sources = useMemo(() => [...new Set(leads.map(lead => lead.source || 'Unknown'))].sort(), [leads])
  const interests = useMemo(() => [...new Set(leads.map(lead => lead.interest).filter(Boolean))].sort(), [leads])
  const visibleLeads = useMemo(
    () =>
      filterAndSortLeads(
        leads,
        { query, stage: stageFilter, source: sourceFilter, interest: interestFilter, sort },
        { stageOrder: allStages, locations },
      ),
    [leads, query, stageFilter, sourceFilter, interestFilter, sort, locations],
  )
  const [page, setPage] = useState(0)
  const lastPage = Math.max(0, Math.ceil(visibleLeads.length / 75) - 1)
  const pageIndex = Math.min(page, lastPage)
  useEffect(() => { setPage(0) }, [query, stageFilter, sourceFilter, interestFilter, sort])
  const clearFilters = () => {
    setQuery('')
    setStageFilter('all')
    setSourceFilter('all')
    setInterestFilter('all')
  }

  const exportVisibleLeads = () => {
    const blob = new Blob([leadsToCsv(visibleLeads)], { type: 'text/csv;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = leadExportFilename()
    document.body.appendChild(link)
    link.click()
    link.remove()
    URL.revokeObjectURL(url)
    logSystemAction('Leads Exported', `Exported ${visibleLeads.length} lead${visibleLeads.length === 1 ? '' : 's'} to CSV.`)
  }

  const saveEdit = (lead: Lead) => {
    if (!editDraft) return
    if (!editDraft.name.trim()) {
      notify('A lead name is required.', 'warn')
      return
    }
    const snapshot = { leads }
    const nextCustom: Record<string, unknown> = { ...(lead.customFields || {}) }
    for (const key of ['budget', 'contractTerm', 'owner', 'brokerReferral', 'lostReason'] as const) {
      const value = editDraft[key].trim()
      if (value) nextCustom[key] = value
      else delete nextCustom[key]
    }
    setLeads(prev => prev.map(item => item.id !== lead.id ? item : {
      ...item,
      name: editDraft.name.trim(),
      company: editDraft.company.trim(),
      email: editDraft.email.trim(),
      phone: editDraft.phone.trim(),
      interest: editDraft.interest,
      teamSize: Math.max(1, parseInt(editDraft.teamSize, 10) || 1),
      startDate: editDraft.startDate,
      source: editDraft.source.trim(),
      locationId: editDraft.locationId || undefined,
      customFields: nextCustom,
      history: [...(item.history || []), { date: today, action: 'Record Updated', note: 'Lead details were edited.' }],
    }))
    logSystemAction('Lead Updated', `Edited details for ${editDraft.name.trim()}.`, snapshot)
    setEditDraft(null)
  }

  const addNote = (lead: Lead) => {
    const text = noteText.trim()
    if (!text) return
    setLeads(prev => prev.map(item => item.id !== lead.id ? item : {
      ...item,
      history: [...(item.history || []), { date: today, action: 'Note', note: text }],
    }))
    setNoteText('')
  }

  const addTask = (lead: Lead) => {
    const title = taskTitle.trim()
    if (!title || !setTasks) return
    const newTask: CrmTask = {
      id: `task-${Date.now()}`,
      leadId: lead.id,
      title,
      completed: false,
      dueDate: taskDue || today,
      category: taskCategory,
      locationId: lead.locationId ? String(lead.locationId) : undefined,
    }
    setTasks(prev => [...prev, newTask])
    setLeads(prev => prev.map(item => item.id !== lead.id ? item : {
      ...item,
      history: [...(item.history || []), { date: today, action: 'Task Created', note: `${taskCategory}: ${title} (due ${newTask.dueDate}).` }],
    }))
    setTaskTitle('')
    setTaskDue('')
  }

  const completeTask = (task: CrmTask) => {
    if (!setTasks) return
    setTasks(prev => prev.map(item => item.id === task.id ? { ...item, completed: true } : item))
    setLeads(prev => prev.map(item => item.id !== task.leadId ? item : {
      ...item,
      history: [...(item.history || []), { date: today, action: `Task Completed (${task.category})`, note: task.title }],
    }))
  }

  return (
    <div className={`crm-leads-layout${selectedLeadId ? ' has-record' : ''}`}>
      {/* Leads list column */}
      <div style={{ minWidth: 0 }}>
        <div className="crm-page-head">
          <div>
            <h2>All Leads</h2>
            <p>
              {visibleLeads.length === leads.length
                ? `${leads.length} ${leads.length === 1 ? 'record' : 'records'}`
                : `${visibleLeads.length} of ${leads.length} records`}
            </p>
          </div>
          <div className="crm-actions">
            <button type="button" className="button" onClick={() => setActiveTab('migration')}>
              Import CSV
            </button>
            <button type="button" className="button primary" onClick={() => setSelectedLeadId('new')}>
              + Add Lead
            </button>
          </div>
        </div>

        <div className="crm-toolbar" role="search">
          <input
            className="crm-input crm-search"
            type="search"
            value={query}
            onChange={event => setQuery(event.target.value)}
            placeholder="Search name, company, email, source"
            aria-label="Search leads"
          />
          <select className="crm-select" value={stageFilter} onChange={event => setStageFilter(event.target.value)} aria-label="Filter by stage">
            <option value="all">All stages</option>
            <option value="open">Open deals</option>
            <option value="won">Won</option>
            <option value="lost">Lost</option>
            <option value="memberships">All memberships</option>
            <option value="events">All meeting rooms & events</option>
            <StageOptions />
          </select>
          <select className="crm-select" value={interestFilter} onChange={event => setInterestFilter(event.target.value)} aria-label="Filter by product">
            <option value="all">All products</option>
            {interests.map(interest => <option key={interest} value={interest}>{interest}</option>)}
          </select>
          <select className="crm-select" value={sourceFilter} onChange={event => setSourceFilter(event.target.value)} aria-label="Filter by source">
            <option value="all">All sources</option>
            {sources.map(source => <option key={source} value={source}>{source}</option>)}
          </select>
          <select className="crm-select" value={sort} onChange={event => setSort(event.target.value)} aria-label="Sort leads">
            {LEAD_SORTS.map(option => <option key={option.id} value={option.id}>{option.label}</option>)}
          </select>
          <button
            type="button"
            className="button small"
            onClick={exportVisibleLeads}
            disabled={visibleLeads.length === 0}
            title="Download the leads shown below as a CSV file"
          >
            Export CSV ({visibleLeads.length})
          </button>
          {lastPage > 0 && <nav aria-label="Lead pages" style={{display:'flex',gap:8,alignItems:'center'}}>
            <button className="button" disabled={!pageIndex} onClick={() => setPage(pageIndex - 1)}>Previous</button>
            {pageIndex + 1} / {lastPage + 1}
            <button className="button" disabled={pageIndex === lastPage} onClick={() => setPage(pageIndex + 1)}>Next</button>
          </nav>}
        </div>

        <div className="crm-panel">
          {leads.length === 0 ? (
            <div className="crm-empty">
              <strong>No leads yet</strong>
              Add your first lead, import a CSV, or connect your website form under Integrations.
            </div>
          ) : visibleLeads.length === 0 ? (
            <div className="crm-empty">
              <strong>No leads match these filters</strong>
              <button type="button" className="button small" style={{ marginTop: '8px' }} onClick={clearFilters}>
                Clear filters
              </button>
            </div>
          ) : (
            <div className="crm-table-wrap">
              <table className="crm-table">
                <thead>
                  <tr>
                    <th>Lead</th>
                    <th>Stage</th>
                    <th className="crm-col-wide">Product</th>
                    <th className="num">Value</th>
                    <th className="crm-hide-sm">Next action</th>
                    <th className="crm-col-wide">Last activity</th>
                  </tr>
                </thead>
                <tbody>
                  {visibleLeads.slice(pageIndex * 75, pageIndex * 75 + 75).map(lead => {
                    const selected = selectedLeadId === lead.id
                    const value = leadMonthlyValue(lead)
                    const next = nextActionForLead(lead, tasks, tours, today)
                    const last = lastActivityDate(lead)
                    const open = () => { setSelectedLeadId(lead.id); setAiDraftMessage(null) }
                    return (
                      <tr
                        key={lead.id}
                        className={`is-clickable${selected ? ' is-selected' : ''}`}
                        onClick={open}
                        onKeyDown={event => {
                          if (event.key === 'Enter' || event.key === ' ') {
                            event.preventDefault()
                            open()
                          }
                        }}
                        tabIndex={0}
                        aria-selected={selected}
                      >
                        <td>
                          <div style={{ fontWeight: 600, whiteSpace: 'nowrap' }}>{lead.name}</div>
                          <div className="crm-row-sub">{lead.company || 'No company'}</div>
                          {lead.missingInfo && lead.missingInfo.length > 0 ? (
                            <div className="crm-row-sub" style={{ color: 'var(--c-warn)' }} title={lead.missingInfo.join(', ')}>Missing: {lead.missingInfo.join(', ')}</div>
                          ) : null}
                        </td>
                        <td><span className={`crm-badge ${stageTone(lead.status)}`}>{lead.status}</span></td>
                        <td className="crm-col-wide">
                          {lead.interest || '—'}
                          <div className="crm-row-sub">{lead.teamSize || 1} {Number(lead.teamSize) === 1 ? 'person' : 'people'}</div>
                        </td>
                        {value.basis === 'event' ? (
                          <td className="num" title="Quote recorded on the booking. One-off, not monthly.">
                            {leadEventValue(lead) === null ? '—' : formatMoney(leadEventValue(lead) || 0)}
                            <div className="crm-row-sub">{leadEventValue(lead) === null ? 'no quote' : 'quote'}</div>
                          </td>
                        ) : (
                          <td className="num" title={value.basis === 'budget' ? 'Budget recorded on the lead' : 'List-price estimate'}>
                            {formatMoney(value.amount)}
                            <div className="crm-row-sub">{value.basis === 'budget' ? '/mo budget' : '/mo est.'}</div>
                          </td>
                        )}
                        <td className="crm-hide-sm" style={next.overdue ? { color: 'var(--c-danger)' } : undefined}>
                          <div className="crm-clip" title={next.label}>{next.kind === 'none' ? '—' : next.label}</div>
                          {next.kind !== 'none' ? (
                            <div className="crm-row-sub">
                              {next.kind === 'suggested' ? 'Suggested' : next.due ? `${formatShortDate(next.due)}${next.overdue ? ' · overdue' : ''}` : 'Task'}
                            </div>
                          ) : null}
                        </td>
                        <td className="crm-col-wide">
                          {last ? formatShortDate(last) : '—'}
                          {last ? <div className="crm-row-sub">{relativeDay(last, today)}</div> : null}
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>

      {/* Leads Detail panel */}
      <div className="crm-panel" style={{ minWidth: 0 }}>
        {selectedLeadId === 'new' ? (
          // Add Lead Form
          <form onSubmit={handleAddManualLead} style={{ display: 'grid', gap: '12px', padding: '14px' }}>
            <h2 style={{ margin: 0, fontSize: '16px', fontWeight: 600 }}>Create New Lead</h2>
            <div className="crm-form-grid">
              <label className="crm-field">
                Full name *
                <input className="crm-input" name="name" type="text" required autoComplete="off" />
              </label>
              <label className="crm-field">
                Company
                <input className="crm-input" name="company" type="text" autoComplete="off" />
              </label>
              <label className="crm-field">
                Email *
                <input className="crm-input" name="email" type="email" required autoComplete="off" />
              </label>
              <label className="crm-field">
                Phone
                <input className="crm-input" name="phone" type="tel" autoComplete="off" />
              </label>
              <label className="crm-field">
                Deal type
                <select className="crm-select" name="pipeline" defaultValue="membership">
                  <option value="membership">Membership or office</option>
                  <option value="events">Meeting room or event booking</option>
                </select>
              </label>
              <label className="crm-field">
                Product interest
                <select className="crm-select" name="interest" defaultValue="Private Office">
                  {PRODUCT_OPTIONS.map(option => <option key={option}>{option}</option>)}
                </select>
              </label>
              <label className="crm-field">
                Team size
                <input className="crm-input" name="teamSize" type="number" min="1" defaultValue="1" />
              </label>
              <label className="crm-field">
                Preferred location
                <select className="crm-select" name="locationId" defaultValue="">
                  <option value="">Not set</option>
                  {locations.map(location => <option key={location.id} value={location.id}>{location.name}</option>)}
                </select>
              </label>
              <label className="crm-field">
                Move-in or event date
                <input className="crm-input" name="startDate" type="date" />
              </label>
              <label className="crm-field">
                Budget or quote
                <input className="crm-input" name="budget" type="text" inputMode="decimal" placeholder="Monthly for memberships, total for events" />
              </label>
              <label className="crm-field">
                Lead source
                <input className="crm-input" name="source" type="text" placeholder="Website, referral, broker" />
              </label>
            </div>
            <div className="crm-actions">
              <button className="button primary" type="submit">Create Lead Record</button>
              <button className="button" type="button" onClick={() => setSelectedLeadId(null)}>Cancel</button>
            </div>
          </form>
        ) : selectedLeadId ? (
          // View lead details
          (() => {
            const lead = leads.find(l => l.id === selectedLeadId)
            if (!lead) return <div className="crm-empty"><strong>Lead not found</strong>It may have been removed. Choose another record from the list.</div>
            const value = leadMonthlyValue(lead)
            const next = nextActionForLead(lead, tasks, tours, today)
            const idle = daysSinceActivity(lead, today)
            const last = lastActivityDate(lead)
            const leadTasks = tasks.filter(task => task.leadId === lead.id)
            const openLeadTasks = leadTasks.filter(task => !task.completed)
            const leadTours = tours.filter(tour => tour.leadId === lead.id)
            const leadProposals = proposals.filter(proposal => proposal.leadId === lead.id)
            const closed = isWonLead(lead) || isLostLead(lead)
            const projected = Math.round(value.amount * stageProbability(lead.status))
            const history = [...(lead.history || [])].reverse()
            return (
              <div>
                <header className="crm-record-head">
                  <div style={{ minWidth: 0 }}>
                    <h2>{lead.name}</h2>
                    <div className="crm-row-sub">{lead.company || 'No company recorded'}</div>
                    <div className="crm-row-sub">
                      {lead.email ? <a href={`mailto:${lead.email}`} style={{ color: 'var(--c-accent)' }}>{lead.email}</a> : 'No email'}
                      {lead.phone && lead.phone !== 'N/A' ? <> · <a href={`tel:${lead.phone}`} style={{ color: 'var(--c-accent)' }}>{lead.phone}</a></> : null}
                    </div>
                  </div>
                  <div className="crm-actions">
                    <label className="crm-field" style={{ minWidth: '190px' }}>
                      Stage
                      <select
                        className="crm-select"
                        value={lead.status}
                        onChange={event => handleMovePipelineStage(lead.id, event.target.value)}
                        aria-label="Pipeline stage"
                      >
                        <StageOptions current={lead.status} />
                      </select>
                    </label>
                    <button type="button" className="button" style={{ alignSelf: 'flex-end' }} onClick={() => setEditDraft(editDraft ? null : draftFromLead(lead))}>
                      {editDraft ? 'Cancel edit' : 'Edit'}
                    </button>
                  </div>
                </header>

                {editDraft ? (
                  <form
                    className="crm-section"
                    onSubmit={event => { event.preventDefault(); saveEdit(lead) }}
                    aria-label="Edit lead"
                  >
                    <div className="crm-form-grid">
                      {([
                        ['name', 'Full name', 'text'],
                        ['company', 'Company', 'text'],
                        ['email', 'Email', 'email'],
                        ['phone', 'Phone', 'tel'],
                      ] as const).map(([key, label, type]) => (
                        <label className="crm-field" key={key}>
                          {label}
                          <input className="crm-input" type={type} value={editDraft[key]} onChange={event => setEditDraft({ ...editDraft, [key]: event.target.value })} />
                        </label>
                      ))}
                      <label className="crm-field">
                        Product interest
                        <select className="crm-select" value={editDraft.interest} onChange={event => setEditDraft({ ...editDraft, interest: event.target.value })}>
                          {[...new Set([editDraft.interest, ...PRODUCT_OPTIONS].filter(Boolean))].map(option => <option key={option}>{option}</option>)}
                        </select>
                      </label>
                      <label className="crm-field">
                        Required capacity (people)
                        <input className="crm-input" type="number" min="1" value={editDraft.teamSize} onChange={event => setEditDraft({ ...editDraft, teamSize: event.target.value })} />
                      </label>
                      <label className="crm-field">
                        Preferred location
                        <select className="crm-select" value={editDraft.locationId} onChange={event => setEditDraft({ ...editDraft, locationId: event.target.value })}>
                          <option value="">Not set</option>
                          {locations.map(location => <option key={location.id} value={location.id}>{location.name}</option>)}
                        </select>
                      </label>
                      <label className="crm-field">
                        {isEventLead(lead) ? 'Event date' : 'Move-in date'}
                        <input className="crm-input" type="date" value={editDraft.startDate} onChange={event => setEditDraft({ ...editDraft, startDate: event.target.value })} />
                      </label>
                      <label className="crm-field">
                        {isEventLead(lead) ? 'Quote (total)' : 'Monthly budget'}
                        <input className="crm-input" type="text" inputMode="decimal" value={editDraft.budget} onChange={event => setEditDraft({ ...editDraft, budget: event.target.value })} placeholder="e.g. 1800" />
                      </label>
                      <label className="crm-field">
                        Contract requirements
                        <input className="crm-input" type="text" value={editDraft.contractTerm} onChange={event => setEditDraft({ ...editDraft, contractTerm: event.target.value })} placeholder="e.g. 12 months, month-to-month" />
                      </label>
                      <label className="crm-field">
                        Lead source
                        <input className="crm-input" type="text" value={editDraft.source} onChange={event => setEditDraft({ ...editDraft, source: event.target.value })} />
                      </label>
                      <label className="crm-field">
                        Broker or referrer
                        <input className="crm-input" type="text" value={editDraft.brokerReferral} onChange={event => setEditDraft({ ...editDraft, brokerReferral: event.target.value })} />
                      </label>
                      <label className="crm-field">
                        Assigned owner
                        <input className="crm-input" type="text" value={editDraft.owner} onChange={event => setEditDraft({ ...editDraft, owner: event.target.value })} />
                      </label>
                      <label className="crm-field">
                        Lost reason
                        <select className="crm-select" value={editDraft.lostReason} onChange={event => setEditDraft({ ...editDraft, lostReason: event.target.value })}>
                          <option value="">Not lost or not recorded</option>
                          {[...new Set([editDraft.lostReason, ...LOST_REASONS].filter(Boolean))].map(reason => <option key={reason}>{reason}</option>)}
                        </select>
                      </label>
                    </div>
                    <div className="crm-actions" style={{ marginTop: '10px' }}>
                      <button type="submit" className="button primary">Save changes</button>
                      <button type="button" className="button" onClick={() => setEditDraft(null)}>Cancel</button>
                    </div>
                  </form>
                ) : (
                  <dl className="crm-facts" style={{ margin: 0 }}>
                    <Fact label="Product interest" value={lead.interest} />
                    <Fact label="Preferred location" value={leadLocationName(lead, locations)} />
                    <Fact label="Required capacity" value={lead.teamSize ? `${lead.teamSize} ${Number(lead.teamSize) === 1 ? 'person' : 'people'}` : ''} />
                    <Fact label={isEventLead(lead) ? 'Event date' : 'Move-in'} value={lead.startDate ? `${formatShortDate(lead.startDate)}, ${String(lead.startDate).slice(0, 4)}` : ''} />
                    {isEventLead(lead) ? (
                      <Fact label="Quote" value={leadEventValue(lead) === null ? '' : formatMoney(leadEventValue(lead) || 0)} />
                    ) : (
                      <Fact label="Monthly budget" value={value.basis === 'budget' ? formatMoney(value.amount) : ''} />
                    )}
                    <Fact label="Contract requirements" value={leadFieldValue(lead, 'contractTerm')} />
                    <Fact label="Lead source" value={lead.source} />
                    <Fact label="Broker or referrer" value={leadFieldValue(lead, 'brokerReferral')} />
                    <Fact label="Assigned owner" value={leadFieldValue(lead, 'owner')} />
                    {isEventLead(lead) ? (
                      <Fact label="Pipeline" value="Meeting rooms & events (one-off, not in MRR)" />
                    ) : (
                      <Fact
                        label={closed ? 'Monthly value' : 'Projected MRR'}
                        value={closed
                          ? `${formatMoney(value.amount)}${value.basis === 'estimate' ? ' est.' : ''}`
                          : `${formatMoney(projected)} (${Math.round(stageProbability(lead.status) * 100)}% of ${formatMoney(value.amount)}${value.basis === 'estimate' ? ' est.' : ''})`}
                      />
                    )}
                    {isLostLead(lead) ? <Fact label="Lost reason" value={leadFieldValue(lead, 'lostReason')} /> : null}
                    <Fact label="Last activity" value={last ? `${formatShortDate(last)}${idle !== null ? ` · ${relativeDay(last, today)}` : ''}` : ''} />
                    <Fact
                      label="Next action"
                      value={next.kind === 'none' ? '' : `${next.kind === 'suggested' ? 'Suggested: ' : ''}${next.label}${next.due ? ` · ${formatShortDate(next.due)}${next.overdue ? ' (overdue)' : ''}` : ''}`}
                    />
                  </dl>
                )}

                {lead.summary ? (
                  <div className="crm-section">
                    <h4>Summary</h4>
                    <p style={{ margin: 0, color: 'var(--c-text-2)' }}>{lead.summary}</p>
                    {lead.missingInfo && lead.missingInfo.length > 0 ? (
                      <p style={{ margin: '6px 0 0', color: 'var(--c-warn)' }}>Still missing: {lead.missingInfo.join(', ')}</p>
                    ) : null}
                  </div>
                ) : null}

                <div className="crm-section">
                  <h4>
                    <span>Tasks</span>
                    <span className="crm-row-sub">{openLeadTasks.length} open</span>
                  </h4>
                  {leadTasks.length === 0 ? (
                    <p className="crm-row-sub" style={{ margin: '0 0 8px' }}>No tasks for this lead yet.</p>
                  ) : (
                    <div className="crm-rows" style={{ margin: '0 -14px 8px' }}>
                      {leadTasks.map(task => {
                        const overdue = !task.completed && Boolean(task.dueDate) && task.dueDate < today
                        return (
                          <div className="crm-row" key={task.id}>
                            <div className="crm-row-main">
                              <div className="crm-row-title" style={task.completed ? { color: 'var(--c-text-3)', textDecoration: 'line-through' } : undefined}>
                                <span className="crm-badge tone-muted">{task.category}</span>
                                <span>{task.title}</span>
                              </div>
                              <div className="crm-row-sub" style={overdue ? { color: 'var(--c-danger)' } : undefined}>
                                {task.completed ? 'Done' : `Due ${formatShortDate(task.dueDate) || 'not set'}${overdue ? ' · overdue' : ''}`}
                              </div>
                            </div>
                            {!task.completed && setTasks ? (
                              <button type="button" className="button small" onClick={() => completeTask(task)}>Mark done</button>
                            ) : null}
                          </div>
                        )
                      })}
                    </div>
                  )}
                  {setTasks ? (
                    <form className="crm-toolbar" style={{ marginBottom: 0 }} onSubmit={event => { event.preventDefault(); addTask(lead) }}>
                      <select className="crm-select" value={taskCategory} onChange={event => setTaskCategory(event.target.value as CrmTask['category'])} aria-label="Task type">
                        <option>Call</option>
                        <option>Email</option>
                        <option>Tour</option>
                        <option>Proposal</option>
                      </select>
                      <input className="crm-input crm-search" value={taskTitle} onChange={event => setTaskTitle(event.target.value)} placeholder="Next step, e.g. Call about parking" aria-label="Task title" />
                      <input className="crm-input" type="date" value={taskDue} onChange={event => setTaskDue(event.target.value)} aria-label="Task due date" />
                      <button type="submit" className="button" disabled={!taskTitle.trim()}>Add task</button>
                    </form>
                  ) : null}
                </div>

                <div className="crm-section">
                  <h4>
                    <span>Tours</span>
                    <button type="button" className="button small" onClick={() => setActiveTab('tours')}>Schedule tour</button>
                  </h4>
                  {leadTours.length === 0 ? (
                    <p className="crm-row-sub" style={{ margin: 0 }}>No tours booked for this lead.</p>
                  ) : (
                    <div className="crm-rows" style={{ margin: '0 -14px' }}>
                      {leadTours.map(tour => (
                        <div className="crm-row" key={tour.id}>
                          <div className="crm-row-main">
                            <div className="crm-row-title">
                              <span className={`crm-badge ${tour.status === 'Completed' ? 'tone-ok' : tour.status === 'No-Show' || tour.status === 'Canceled' ? 'tone-danger' : 'tone-info'}`}>{tour.status}</span>
                              <span>{formatShortDate(tour.scheduledAt)} {String(tour.scheduledAt).slice(11, 16)} · {tour.type}</span>
                            </div>
                            {tour.objections && tour.objections.length > 0 ? (
                              <div className="crm-row-sub">Objections: {tour.objections.join(', ')}</div>
                            ) : null}
                          </div>
                          {tour.status === 'Scheduled' || tour.status === 'Confirmed' ? (
                            <button type="button" className="button small" onClick={() => setLoggingTourId(tour.id)}>Log outcome</button>
                          ) : null}
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <div className="crm-section">
                  <h4>
                    <span>Proposal status</span>
                    <span className="crm-row-sub">
                      {leadProposals.length === 0
                        ? 'None created'
                        : leadProposals.map(proposal => `${proposal.status} · ${formatMoney(proposal.monthlyPrice)}/mo`).join('  |  ')}
                    </span>
                  </h4>
                </div>

                <div className="crm-section">
                  <h4>Notes and activity</h4>
                  <form style={{ display: 'grid', gap: '6px', marginBottom: '12px' }} onSubmit={event => { event.preventDefault(); addNote(lead) }}>
                    <textarea
                      className="crm-textarea"
                      rows={2}
                      value={noteText}
                      onChange={event => setNoteText(event.target.value)}
                      placeholder="Add a note about a call, email or visit"
                      aria-label="New note"
                    />
                    <div>
                      <button type="submit" className="button small primary" disabled={!noteText.trim()}>Save note</button>
                    </div>
                  </form>
                  {history.length === 0 ? (
                    <p className="crm-row-sub" style={{ margin: 0 }}>No activity recorded yet.</p>
                  ) : (
                    <div className="crm-timeline">
                      {history.map((hist, idx) => (
                        <div key={`${hist.date}-${idx}`} className={`crm-timeline-item${hist.action === 'Note' ? ' is-note' : ''}`}>
                          <div style={{ display: 'flex', justifyContent: 'space-between', gap: '8px', fontWeight: 500 }}>
                            <span>{hist.action}</span>
                            <span className="crm-row-sub">{formatShortDate(hist.date) || hist.date}</span>
                          </div>
                          <p style={{ margin: '1px 0 0', color: 'var(--c-text-3)', whiteSpace: 'pre-line', overflowWrap: 'anywhere' }}>{hist.note}</p>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <div className="crm-section">
                {/* Micro Actions Panel (Stripe and Twilio integrations) */}
                <section style={{ display: 'grid', gap: '14px', borderTop: '1px solid var(--line)', paddingTop: '16px', marginBottom: '20px' }}>
                  <h4 style={{ margin: 0, fontSize: '14px', fontWeight: '800' }}>Operational Integrations{isSample ? ' (disabled in demo)' : ''}</h4>
                  
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
                    
                    {/* Stripe checkout section */}
                    <div style={{ background: '#fff', border: '1px solid var(--line)', padding: '12px', borderRadius: '8px', display: 'grid', gap: '8px' }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                        <strong style={{ fontSize: '12px', color: 'var(--charcoal)' }}>Security deposit (Stripe)</strong>
                        <span style={{ fontSize: '9px', padding: '2px 6px', background: 'rgba(54, 162, 235, 0.1)', color: 'rgb(54, 162, 235)', borderRadius: '4px', fontWeight: '800' }}>STRIPE</span>
                      </div>
                      
                      {!stripePaymentLinks[lead.id] && <label className="crm-field">Deposit amount ($)
                        <input type="number" className="crm-input" min="0.01" step="0.01" value={deposit} onChange={e => setDeposit(e.target.value)} />
                      </label>}
                      {stripePaymentLinks[lead.id] ? (
                        <div style={{ display: 'grid', gap: '8px' }}>
                          <div style={{ display: 'flex', gap: '6px' }}>
                            <input 
                              type="text" 
                              readOnly 
                              value={stripePaymentLinks[lead.id]} 
                              style={{ flexGrow: 1, padding: '6px 8px', fontSize: '11px', background: '#fafafa', border: '1px solid var(--line)', borderRadius: '4px', fontFamily: 'monospace' }} 
                            />
                            <button 
                              type="button" 
                              className="button small"
                              onClick={() => {
                                navigator.clipboard.writeText(stripePaymentLinks[lead.id]);
                                notify('Stripe deposit link copied to clipboard.', 'ok');
                              }}
                              style={{ minHeight: '28px', fontSize: '11px', padding: '0 8px' }}
                            >
                              Copy
                            </button>
                          </div>
                          
                          <div style={{ display: 'flex', justifyContent: 'space-between', gap: '10px' }}>
                            <button
                              type="button"
                              className="button small"
                              onClick={() => {
                                setTwilioSmsTexts(prev => ({
                                  ...prev,
                                  [lead.id]: `Hi ${lead.name}, here is your secure Stripe checkout link to complete your membership deposit: ${stripePaymentLinks[lead.id]}`
                                }));
                              }}
                              style={{ flexGrow: 1, minHeight: '28px', fontSize: '11px', background: '#fff', border: '1px solid var(--line)', cursor: 'pointer' }}
                            >
                              Pre-fill Twilio SMS
                            </button>
                            
                            <button
                              type="button"
                              className="button small primary"
                              onClick={() => {
                                handleMovePipelineStage(lead.id, 'Won - Move-In Scheduled');
                                setLeads(prev => prev.map(l => {
                                  if (l.id === lead.id) {
                                    return {
                                      ...l,
                                      history: [
                                        { date: new Date().toLocaleDateString(), action: 'Stripe Deposit Paid', note: 'Staff logged the security deposit as paid. SellSpace did not verify the payment.' },
                                        ...(l.history || [])
                                      ]
                                    };
                                  }
                                  return l;
                                }));
                                notify('Security deposit logged. Lead moved to Move-In Scheduled.', 'ok');
                              }}
                              style={{ flexGrow: 1, minHeight: '28px', fontSize: '11px', cursor: 'pointer' }}
                            >
                              Log Paid
                            </button>
                          </div>
                        </div>
                      ) : (
                        <button
                          type="button"
                          className="button small primary"
                          disabled={isSample || stripeGeneratingForLeadId === lead.id || !/^\d+(?:\.\d{1,2})?$/.test(deposit) || Number(deposit) <= 0}
                          onClick={async () => {
                            setStripeGeneratingForLeadId(lead.id);
                            const headers = await getApiAuthHeaders();
                            fetch('/api/stripe?action=charge', {
                              method: 'POST',
                              headers,
                              body: JSON.stringify({
                                workspaceId: activeWorkspaceId,
                                leadId: lead.id,
                                leadName: lead.name,
                                leadEmail: lead.email,
                                amount: Number(deposit)
                              })
                            })
                            .then(res => res.json())
                            .then(data => {
                              if (data && data.status === 'success' && data.url && data.mock !== true) {
                                const paymentUrl = data.url;
                                setStripePaymentLinks(prev => ({ ...prev, [lead.id]: paymentUrl }));
                                
                                setLeads(prev => prev.map(l => {
                                  if (l.id === lead.id) {
                                    return {
                                      ...l,
                                      history: [
                                        { 
                                          date: new Date().toLocaleDateString(), 
                                          action: data.mock ? 'Stripe Link (Mock)' : 'Stripe Link Generated', 
                                          note: `Secure deposit checkout link generated: ${paymentUrl}` 
                                        },
                                        ...(l.history || [])
                                      ]
                                    };
                                  }
                                  return l;
                                }));
                                notify('Stripe deposit link generated.', 'ok');
                              } else {
                                notify(data.message || 'Stripe is not configured for this workspace.', 'warn');
                              }
                            })
                            .catch(err => {
                              console.error('Stripe generate error:', err);
                              notify('Could not reach the Stripe checkout endpoint.', 'danger');
                            })
                            .finally(() => {
                              setStripeGeneratingForLeadId(null);
                            });
                          }}
                          style={{ minHeight: '32px', fontSize: '12px', cursor: 'pointer' }}
                        >
                          {stripeGeneratingForLeadId === lead.id ? 'Creating link...' : 'Generate Deposit Payment Link'}
                        </button>
                      )}
                    </div>

                    {/* Twilio SMS Dispatcher */}
                    <div style={{ background: '#fff', border: '1px solid var(--line)', padding: '12px', borderRadius: '8px', display: 'grid', gap: '8px' }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                        <strong style={{ fontSize: '12px', color: 'var(--charcoal)' }}>Outbound SMS (Twilio)</strong>
                        <span style={{ fontSize: '9px', padding: '2px 6px', background: 'var(--c-subtle)', color: 'var(--c-text-2)', borderRadius: '4px', fontWeight: '700' }}>TWILIO</span>
                      </div>
                      
                      <div style={{ display: 'flex', gap: '6px' }}>
                        <input 
                          type="text" 
                          placeholder="Type SMS message or pre-fill deposit link..."
                          value={twilioSmsTexts[lead.id] || ''}
                          onChange={e => setTwilioSmsTexts(prev => ({ ...prev, [lead.id]: e.target.value }))}
                          style={{ flexGrow: 1, padding: '8px', border: '1px solid var(--line)', borderRadius: '6px', fontSize: '12px', outline: 'none' }}
                        />
                        <button
                          type="button"
                          className="button small primary"
                          disabled={isSample}
                          onClick={async () => {
                            if (isSample) return
                            const smsText = twilioSmsTexts[lead.id];
                            if (!smsText || !smsText.trim()) {
                              notify('Type an SMS message first.', 'warn');
                              return;
                            }
                            
                            if (!lead.phone) {
                              notify('This lead has no phone number on file.', 'warn');
                              return;
                            }
                            const headers = await getApiAuthHeaders();
                            
                            fetch('/api/twilio/send-sms', {
                              method: 'POST',
                              headers,
                              body: JSON.stringify({
                                workspaceId: activeWorkspaceId,
                                to: lead.phone,
                                message: smsText
                              })
                            })
                            .then(res => res.json())
                            .then(data => {
                              if (data.status === 'success' && data.delivered === true) {
                                setTwilioSmsTexts(prev => ({ ...prev, [lead.id]: '' }));
                                setLeads(prev => prev.map(l => {
                                  if (l.id === lead.id) {
                                    return {
                                      ...l,
                                      history: [
                                        { date: new Date().toLocaleDateString(), action: 'Twilio accepted SMS', note: `Twilio accepted an SMS to ${lead.phone}.` },
                                        ...(l.history || [])
                                      ]
                                    };
                                  }
                                  return l;
                                }));
                                notify(`SMS handed to Twilio for ${lead.name}.`, 'ok');
                              } else {
                                notify(data.message || 'Twilio is not configured; SMS was not sent.', 'warn');
                              }
                            })
                            .catch(() => {
                              notify('SMS was not sent. The server could not be reached.', 'danger');
                            });
                          }}
                          style={{ minHeight: '32px', fontSize: '12px', cursor: 'pointer', padding: '0 12px' }}
                        >
                          Send SMS
                        </button>
                      </div>
                    </div>

                  </div>
                </section>

                {/* AI Response Assistant Generator tab */}
                <section style={{ border: '1px solid var(--line)', borderRadius: '12px', padding: '16px', marginBottom: '20px', background: 'rgba(53, 213, 182, 0.04)' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px' }}>
                    <h4 style={{ margin: 0, fontSize: '14.5px', fontWeight: '900', color: 'var(--charcoal)' }}>Reply template</h4>
                    <div style={{ display: 'flex', gap: '6px' }}>
                      <button type="button" className="button small" onClick={() => handleOpenDraftAssistant(lead, 'email')} style={{ minHeight: '28px', padding: '0 10px', fontSize: '11px' }}>Draft Email</button>
                      <button type="button" className="button small" onClick={() => handleOpenDraftAssistant(lead, 'sms')} style={{ minHeight: '28px', padding: '0 10px', fontSize: '11px' }}>Draft SMS</button>
                    </div>
                  </div>

                  {lead.status === 'New Inquiry' && (hasReply(lead)
                    ? <p>Reply recorded</p>
                    : <button type="button" className="button small" onClick={() => {
                        setLeads(prev => prev.map(item => item.id === lead.id && !hasReply(item) ? {
                          ...item, history: [...item.history, { date: today, action: 'Reply confirmed', note: 'Staff confirmed they replied outside SellSpace.' }],
                        } : item))
                      }}>Mark replied</button>)}
                  {aiDraftMessage ? (
                    <div style={{ display: 'grid', gap: '10px' }}>
                      <textarea 
                        aria-label="Reply draft"
                        value={aiDraftMessage} 
                        onChange={e => setAiDraftMessage(e.target.value)}
                        rows={5}
                        style={{ width: '100%', padding: '10px', border: '1px solid var(--line)', borderRadius: '8px', outline: 'none', fontStyle: 'monospace', fontSize: '13px' }}
                      />
                      <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                        <button type="button" className="button small ghost" onClick={() => setAiDraftMessage(null)} style={{ minHeight: '30px' }}>Discard</button>
                        <button type="button" className="button small primary" onClick={handleSendDraftResponse} style={{ minHeight: '30px' }}>Copy draft and log</button>
                      </div>
                    </div>
                  ) : (
                    <p style={{ color: 'var(--muted)', fontSize: '12.5px', margin: 0 }}>Draft Email or Draft SMS fills a reply template from this lead's stored details. You review it and send it from your own email or phone; SellSpace does not send it.</p>
                  )}
                </section>

                {/* Good/Better/Best Multi-Option Proposal section */}
                <section style={{ border: '1px solid var(--line)', borderRadius: '12px', padding: '16px', marginBottom: '20px', background: '#f8fafc' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px' }}>
                    <h4 style={{ margin: 0, fontSize: '14px', fontWeight: '600', color: 'var(--c-text)' }}>Good / Better / Best Proposals</h4>
                    <button type="button" className="button small primary" onClick={() => setActiveProposalLeadId(lead.id)}>
                      Create Multi-Tier Quote
                    </button>
                  </div>

                  {proposals.filter(p => p.leadId === lead.id).length === 0 ? (
                    <p style={{ color: 'var(--muted)', fontSize: '12.5px', margin: 0 }}>No active multi-tier pricing proposal has been generated for this lead yet.</p>
                  ) : (
                    <div style={{ display: 'grid', gap: '14px' }}>
                      {proposals.filter(p => p.leadId === lead.id).map(prop => {
                        const goodUnit = inventory.find(i => i.id === prop.goodOptionId)
                        const betterUnit = inventory.find(i => i.id === prop.betterOptionId)
                        const bestUnit = inventory.find(i => i.id === prop.bestOptionId)
                        return (
                          <div key={prop.id} style={{ border: '1px solid rgba(53, 213, 182, 0.3)', borderRadius: '10px', background: '#fff', overflow: 'hidden', boxShadow: '0 2px 8px rgba(0,0,0,0.02)' }}>
                            <div style={{ background: 'var(--green-soft)', padding: '10px 14px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderBottom: '1px solid var(--line)' }}>
                              <span style={{ fontSize: '12px', fontWeight: '800', color: 'var(--green-dark)' }}>MULTI-OPTION PROPOSAL</span>
                              <span style={{ fontSize: '11px', background: prop.status === 'Accepted' ? 'var(--green)' : prop.status === 'Declined' ? '#ef4444' : '#94a3b8', color: '#fff', padding: '2px 8px', borderRadius: '12px', fontWeight: '800' }}>
                                {prop.status}
                              </span>
                            </div>
                            <div style={{ padding: '14px', display: 'grid', gap: '12px' }}>
                              {/* 3 Option Columns */}
                              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '10px', textAlign: 'center' }}>
                                {/* Good Option */}
                                {(!prop.tiers || prop.tiers.includes('good')) && (
                                <div style={{ border: '1px solid var(--line)', borderRadius: '8px', padding: '8px', background: '#f8fafc' }}>
                                  <span style={{ fontSize: '10px', fontWeight: '800', color: 'var(--muted)', display: 'block', textTransform: 'uppercase' }}>Good Tier</span>
                                  <strong style={{ fontSize: '12px', display: 'block', margin: '4px 0', color: 'var(--charcoal)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{goodUnit?.name || 'Option A'}</strong>
                                  <span style={{ fontSize: '14px', fontWeight: '950', color: 'var(--green-dark)' }}>${prop.goodPrice}/mo</span>
                                </div>
                                )}
                                {/* Better Option */}
                                {(!prop.tiers || prop.tiers.includes('better')) && (
                                <div style={{ border: '1.5px solid var(--aqua)', borderRadius: '8px', padding: '8px', background: '#effcfb', position: 'relative' }}>
                                  <span style={{ position: 'absolute', top: '-7px', left: '50%', transform: 'translateX(-50%)', background: 'var(--aqua)', color: '#fff', fontSize: '8px', padding: '1px 5px', borderRadius: '4px', fontWeight: '800' }}>BEST VALUE</span>
                                  <span style={{ fontSize: '10px', fontWeight: '800', color: 'var(--muted)', display: 'block', textTransform: 'uppercase' }}>Better Tier</span>
                                  <strong style={{ fontSize: '12px', display: 'block', margin: '4px 0', color: 'var(--charcoal)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{betterUnit?.name || 'Option B'}</strong>
                                  <span style={{ fontSize: '14px', fontWeight: '950', color: 'var(--aqua-dark)' }}>${prop.betterPrice}/mo</span>
                                </div>
                                )}
                                {/* Best Option */}
                                {(!prop.tiers || prop.tiers.includes('best')) && (
                                <div style={{ border: '1px solid var(--line)', borderRadius: '8px', padding: '8px', background: '#f8fafc' }}>
                                  <span style={{ fontSize: '10px', fontWeight: '800', color: 'var(--muted)', display: 'block', textTransform: 'uppercase' }}>Best Tier</span>
                                  <strong style={{ fontSize: '12px', display: 'block', margin: '4px 0', color: 'var(--charcoal)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{bestUnit?.name || 'Option C'}</strong>
                                  <span style={{ fontSize: '14px', fontWeight: '950', color: 'var(--green-dark)' }}>${prop.bestPrice}/mo</span>
                                </div>
                                )}
                              </div>

                              {prop.introductoryPrice != null && (
                                <div style={{ fontSize: '12px', background: 'var(--c-ok-soft)', border: '1px solid var(--c-accent-border)', padding: '8px 10px', borderRadius: '6px', color: 'var(--c-ok)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                                  <span>Introductory Offer</span>
                                  <strong>${prop.introductoryPrice}/mo</strong>
                                </div>
                              )}

                              {prop.concessions && (
                                <div style={{ fontSize: '11.5px', color: 'var(--muted)', borderTop: '1px solid var(--line)', paddingTop: '8px' }}>
                                  <strong>Concessions:</strong> {prop.concessions}
                                </div>
                              )}

                              <div style={{ fontSize: '11px', color: 'var(--muted)' }}>
                                {prop.validUntil ? 'Valid until ' + prop.validUntil : 'No expiry set'} &bull; {prop.details}
                              </div>

                              <ProposalDownload {...{brandName, inventory}} quote={prop} name={lead.name} />
                              {prop.status === 'Draft' && (
                                <button type="button" className="button small" onClick={() => handleUpdateProposalStatus(prop.id, 'Sent')}>
                                  Mark as sent externally
                                </button>
                              )}
                              {prop.status === 'Sent' && (
                                <div style={{ display: 'flex', gap: '8px', marginTop: '4px' }}>
                                  <button type="button" className="button small secondary" onClick={() => handleUpdateProposalStatus(prop.id, 'Declined')} style={{ flexGrow: 1, minHeight: '30px', fontSize: '11px' }}>
                                    Mark Declined
                                  </button>
                                  <button type="button" className="button small primary" onClick={() => handleUpdateProposalStatus(prop.id, 'Accepted')} style={{ flexGrow: 1, minHeight: '30px', fontSize: '11px' }}>
                                    Accept Proposal
                                  </button>
                                </div>
                              )}
                            </div>
                          </div>
                        )
                      })}
                    </div>
                  )}
                </section>

                {/* Coworking Space Hospitality Preferences & Optional Enrichment Panel */}
                <section style={{ border: '1px solid var(--line)', borderRadius: '8px', padding: '14px', marginBottom: '20px', background: 'var(--c-canvas)', display: 'grid', gap: '12px' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                    <h4 style={{ margin: 0, fontSize: '13.5px', fontWeight: '600', color: 'var(--c-text)' }}>Tour Hospitality &amp; Profile Notes</h4>
                    
                    <button
                      type="button"
                      className="button small"
                      disabled={isSample || enrichingLeadId === lead.id}
                      onClick={() => {
                        setEnrichingLeadId(lead.id);
                        void (async () => {
                          try {
                            const headers = await getApiAuthHeaders();
                            const res = await fetch('/api/leads/enrich', {
                              method: 'POST',
                              headers: { ...headers, 'Content-Type': 'application/json' },
                              body: JSON.stringify({
                                workspaceId: activeWorkspaceId,
                                email: lead.email,
                                name: lead.name,
                                company: lead.company,
                              }),
                            });
                            const data = await res.json().catch(() => null);
                            if (!res.ok || !data || data.status !== 'success' || data.simulated === true || !data.enrichment) {
                              notify(data?.message || 'Enrichment provider is not configured. No fields changed.', 'info');
                              return;
                            }
                            const enriched = data.enrichment;
                            setLeads(prev => prev.map(l => {
                              if (l.id !== lead.id) return l;
                              const noteParts = [
                                enriched.name ? `Organization: ${enriched.name}` : '',
                                enriched.industry ? `Industry: ${enriched.industry}` : '',
                                enriched.employeeCount != null ? `Employees: ${enriched.employeeCount}` : '',
                                enriched.website ? `Website: ${enriched.website}` : '',
                              ].filter(Boolean);
                              return {
                                ...l,
                                summary: enriched.bio ? `${l.summary ? `${l.summary} ` : ''}${enriched.bio}` : l.summary,
                                history: [
                                  {
                                    date: new Date().toISOString().slice(0, 10),
                                    action: 'Organization enrichment',
                                    note: noteParts.join('. ') || 'Provider returned an organization profile.',
                                  },
                                  ...(l.history || []),
                                ],
                              };
                            }));
                            notify('Organization profile fields saved on this lead.', 'ok');
                          } catch {
                            notify('Enrichment provider is not configured. No fields changed.', 'info');
                          } finally {
                            setEnrichingLeadId(null);
                          }
                        })();
                      }}
                    >
                      {enrichingLeadId === lead.id ? 'Checking provider...' : 'Enrich company'}
                    </button>
                  </div>
                  
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
                    
                    {/* Beverage selection drop-down */}
                    <label style={{ display: 'grid', gap: '4px', fontSize: '12px', fontWeight: '500', color: 'var(--c-text-2)' }}>
                      Tour Beverage Preference
                      <select
                        value={String(lead.coffeePreference || '')}
                        onChange={(e) => {
                          const val = e.target.value;
                          setLeads(prev => prev.map(l => l.id === lead.id ? { ...l, coffeePreference: val } : l));
                        }}
                        style={{ padding: '6px', border: '1px solid var(--line)', borderRadius: '6px', background: '#fff', fontSize: '12px', outline: 'none' }}
                      >
                        <option value="">-- Choose beverage --</option>
                        <option value="Black Coffee">Black Coffee</option>
                        <option value="Latte">Latte</option>
                        <option value="Green Tea">Green Tea</option>
                        <option value="Double Espresso">Double Espresso</option>
                        <option value="Sparkling Water">Sparkling Water</option>
                      </select>
                    </label>

                    {/* Dog waiver waiver */}
                    <label style={{ display: 'grid', gap: '4px', fontSize: '11.5px', fontWeight: '800' }}>
                      Pet waiver
                      <select
                        value={String(lead.petWaiverStatus || '')}
                        onChange={(e) => {
                          const val = e.target.value;
                          setLeads(prev => prev.map(l => l.id === lead.id ? { ...l, petWaiverStatus: val } : l));
                        }}
                        style={{ padding: '6px', border: '1px solid var(--line)', borderRadius: '6px', background: '#fff', fontSize: '12px', outline: 'none' }}
                      >
                        <option value="">-- Select status --</option>
                        <option value="No Pet">No Pet</option>
                        <option value="Pending">Waiver Pending</option>
                        <option value="Approved">Waiver Approved</option>
                      </select>
                    </label>

                    {/* Dietary RSVP */}
                    <label style={{ display: 'grid', gap: '4px', fontSize: '11.5px', fontWeight: '800' }}>
                      Dietary needs
                      <select
                        value={String(lead.dietaryRestrictions || '')}
                        onChange={(e) => {
                          const val = e.target.value;
                          setLeads(prev => prev.map(l => l.id === lead.id ? { ...l, dietaryRestrictions: val } : l));
                        }}
                        style={{ padding: '6px', border: '1px solid var(--line)', borderRadius: '6px', background: '#fff', fontSize: '12px', outline: 'none' }}
                      >
                        <option value="">-- Choose RSVP --</option>
                        <option value="None">None (Standard)</option>
                        <option value="Vegan">Vegan</option>
                        <option value="Gluten-Free">Gluten-Free</option>
                        <option value="Vegetarian">Vegetarian</option>
                      </select>
                    </label>

                    {/* Parking Ticket code */}
                    <label style={{ display: 'grid', gap: '4px', fontSize: '11.5px', fontWeight: '800' }}>
                      Parking
                      <input
                        type="text"
                        value={String(lead.parkingValidationCode || '')}
                        onChange={(e) => {
                          const val = e.target.value;
                          setLeads(prev => prev.map(l => l.id === lead.id ? { ...l, parkingValidationCode: val } : l));
                        }}
                        placeholder="e.g. VAL-MSP-102"
                        style={{ padding: '6px', border: '1px solid var(--line)', borderRadius: '6px', fontSize: '12px', outline: 'none' }}
                      />
                    </label>

                  </div>

                  {/* Secondary Assistant Details */}
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px', borderTop: '1px dashed var(--line)', paddingTop: '10px', marginTop: '4px' }}>
                    <label style={{ display: 'grid', gap: '4px', fontSize: '11.5px', fontWeight: '800' }}>
                      Assistant name
                      <input
                        type="text"
                        value={String(lead.assistantName || '')}
                        onChange={(e) => {
                          const val = e.target.value;
                          setLeads(prev => prev.map(l => l.id === lead.id ? { ...l, assistantName: val } : l));
                        }}
                        placeholder="Sarah Conner"
                        style={{ padding: '6px', border: '1px solid var(--line)', borderRadius: '6px', fontSize: '12px', outline: 'none' }}
                      />
                    </label>

                    <label style={{ display: 'grid', gap: '4px', fontSize: '11.5px', fontWeight: '800' }}>
                      Billing / ops email (CC)
                      <input
                        type="email"
                        value={String(lead.assistantEmail || '')}
                        onChange={(e) => {
                          const val = e.target.value;
                          setLeads(prev => prev.map(l => l.id === lead.id ? { ...l, assistantEmail: val } : l));
                        }}
                        placeholder="ops@company.com"
                        style={{ padding: '6px', border: '1px solid var(--line)', borderRadius: '6px', fontSize: '12px', outline: 'none' }}
                      />
                    </label>
                  </div>
                </section>

                {/* Dynamic Custom Fields section */}
                {customFields.filter(cf => cf.objectType === 'Lead').length > 0 && (
                  <section style={{ marginBottom: '20px', borderTop: '1px solid var(--line)', paddingTop: '16px' }}>
                    <h4 style={{ margin: '0 0 10px', fontSize: '14px', fontWeight: '800' }}>Custom Fields</h4>
                    <div style={{ display: 'grid', gap: '10px' }}>
                      {customFields.filter(cf => cf.objectType === 'Lead').map(field => {
                        const value = (lead[field.keyName] !== undefined && lead[field.keyName] !== null)
                          ? String(lead[field.keyName])
                          : ''
                        const link = field.type === 'url' ? webLink(value) : null
                        return (
                          <label key={field.id} style={{ display: 'grid', gap: '4px', fontWeight: '800', fontSize: '13px' }}>
                            {field.fieldName}
                            <div style={{ display: 'flex', gap: '8px' }}>
                              <input
                                type={field.type === 'number' ? 'number' : 'text'}
                                defaultValue={value}
                                placeholder={field.type === 'url' ? 'https://example.com' : `Enter ${field.fieldName}`}
                                onBlur={(e) => {
                                  const newValue = field.type === 'number' ? Number(e.target.value) : e.target.value
                                  setLeads(prev => prev.map(l => {
                                    if (l.id === lead.id) {
                                      return { ...l, [field.keyName]: newValue }
                                    }
                                    return l
                                  }))
                                  logSystemAction('Custom Field Value Edited', `Updated custom field "${field.fieldName}" for lead ${lead.name} to "${newValue}".`)
                                }}
                                style={{ flex: 1, padding: '8px', border: '1px solid var(--line)', borderRadius: '6px', outline: 'none' }}
                              />
                              {link && (
                                <a
                                  href={link}
                                  target="_blank"
                                  rel="noreferrer"
                                  className="button small secondary"
                                  style={{ minHeight: '34px', display: 'inline-flex', alignItems: 'center', justifyContent: 'center' }}
                                >
                                  Visit
                                </a>
                              )}
                            </div>
                          </label>
                        )
                      })}
                    </div>
                  </section>
                )}

                </div>
              </div>
            )
          })()
        ) : (
          <div className="crm-empty" style={{ padding: '48px 20px' }}>
            <strong>No lead selected</strong>
            Choose a record from the list to see contact details, tasks, tours and activity.
          </div>
        )}
      </div>
    </div>
  )
}
