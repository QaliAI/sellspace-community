import { useMemo, useState } from 'react'
import type { DragEvent } from 'react'
import type { CrmTask, Lead, Location, Tour } from '../types'
import { pipelineStages } from '../constants'
import { PIPELINES, eventStages } from '../pipelines'
import type { PipelineId } from '../pipelines'
import {
  formatMoney,
  formatShortDate,
  isEventLead,
  isOpenLead,
  leadEventValue,
  leadAgeDays,
  leadLocationName,
  leadMonthlyValue,
  nextActionForLead,
  todayIso,
} from '../metrics'

export interface PipelineViewProps {
  leads: Lead[];
  pipelineMrr: number;
  handleMovePipelineStage: (leadId: string, stage: string) => void;
  tasks?: CrmTask[];
  tours?: Tour[];
  locations?: Location[];
  today?: string;
  onOpenLead?: (leadId: string) => void;
  onAddLead?: () => void;
}

const DRAG_TYPE = 'application/x-sellspace-lead'

const CORE_STAGES = [
  'New Inquiry',
  'Qualified',
  'Tour Scheduled',
  'Tour Completed',
  'Agreement/Proposal Sent',
  'Won - Active Member',
  'Lost',
]

export function PipelineView({
  leads,
  pipelineMrr,
  handleMovePipelineStage,
  tasks = [],
  tours = [],
  locations = [],
  today = todayIso(),
  onOpenLead,
  onAddLead,
}: PipelineViewProps) {
  const [limits, setLimits] = useState<Record<string,number>>({})
  const [draggingId, setDraggingId] = useState<string | null>(null)
  const [dropStage, setDropStage] = useState<string | null>(null)
  const [hideEmpty, setHideEmpty] = useState(false)
  const [showAllStages, setShowAllStages] = useState(false)
  const [announcement, setAnnouncement] = useState('')
  const [pipeline, setPipeline] = useState<PipelineId>('membership')

  const openValue = useMemo(
    () => leads.filter(isOpenLead).reduce((total, lead) => total + leadMonthlyValue(lead).amount, 0),
    [leads],
  )
  const openQuoteValue = useMemo(
    () => leads.filter(lead => isEventLead(lead) && isOpenLead(lead)).reduce((total, lead) => total + (leadEventValue(lead) || 0), 0),
    [leads],
  )
  const pipelineCount = (id: PipelineId) => leads.filter(lead => (id === 'events') === isEventLead(lead)).length
  const pipelineLeads = leads.filter(lead => (pipeline === 'events') === isEventLead(lead))

  const moveLead = (leadId: string, stage: string) => {
    const lead = leads.find(item => item.id === leadId)
    if (!lead || lead.status === stage) return
    handleMovePipelineStage(leadId, stage)
    setAnnouncement(`${lead.name} moved to ${stage}.`)
  }

  const onDrop = (event: DragEvent<HTMLDivElement>, stage: string) => {
    event.preventDefault()
    const leadId = event.dataTransfer.getData(DRAG_TYPE) || draggingId
    setDropStage(null)
    setDraggingId(null)
    if (leadId) moveLead(leadId, stage)
  }

  const visibleStagePool = pipeline === 'events'
    ? eventStages
    : showAllStages
      ? pipelineStages
      : pipelineStages.filter(stage => CORE_STAGES.includes(stage) || leads.some(lead => lead.status === stage))

  const stages = hideEmpty ? visibleStagePool.filter(stage => pipelineLeads.some(lead => lead.status === stage)) : visibleStagePool

  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: 'calc(100vh - 150px)', minHeight: '420px' }}>
      <div className="crm-page-head">
        <div>
          <h2>Sales Pipeline Board</h2>
          <p>Drag deals across stages or use the stage selector on any card. Changes save automatically.</p>
          <div className="crm-segmented" role="tablist" aria-label="Pipeline" style={{ marginTop: '10px' }}>
            {PIPELINES.map(item => (
              <button
                key={item.id}
                type="button"
                role="tab"
                aria-selected={pipeline === item.id}
                className={`crm-segment${pipeline === item.id ? ' is-active' : ''}`}
                onClick={() => setPipeline(item.id)}
              >
                {item.label} <span className="crm-segment-count">{pipelineCount(item.id)}</span>
              </button>
            ))}
          </div>
        </div>
        <div className="crm-actions">
          {pipeline === 'membership' ? (
            <label style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', fontSize: '12px', color: 'var(--c-text-2)' }}>
              <input type="checkbox" checked={showAllStages} onChange={event => setShowAllStages(event.target.checked)} />
              All {pipelineStages.length} stages
            </label>
          ) : null}
          <label style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', fontSize: '12px', color: 'var(--c-text-2)' }}>
            <input type="checkbox" checked={hideEmpty} onChange={event => setHideEmpty(event.target.checked)} />
            Hide empty
          </label>
          {pipeline === 'membership' ? (
            <>
              <span className="crm-badge tone-muted" title="Sum of open membership deals at full value, per month">
                Open: {formatMoney(openValue)}/mo
              </span>
              <span className="crm-badge tone-accent" title="Open membership deals weighted by stage probability. A forecast, not income.">
                Expected MRR: <strong>{formatMoney(pipelineMrr)}</strong>
              </span>
            </>
          ) : (
            <span className="crm-badge tone-muted" title="Sum of recorded quotes on open bookings. One-off, not monthly.">
              Open quotes: {formatMoney(openQuoteValue)}
            </span>
          )}
          {onAddLead ? (
            <button type="button" className="button small primary" onClick={onAddLead}>
              + Add deal
            </button>
          ) : null}
        </div>
      </div>

      <div aria-live="polite" style={{ position: 'absolute', width: 1, height: 1, overflow: 'hidden', clip: 'rect(0 0 0 0)' }}>
        {announcement}
      </div>

      {pipelineLeads.length === 0 && pipeline === 'events' ? (
        <div className="crm-panel crm-empty">
          <strong>No meeting room or event bookings yet</strong>
          Add a deal and choose "Meeting room or event" to track quotes and bookings here.
        </div>
      ) : leads.length === 0 ? (
        <div className="crm-panel crm-empty">
          <strong>No deals yet</strong>
          Add a lead or import a CSV and it will appear here under New Inquiry.
        </div>
      ) : (
        <div className="kanban-board crm-board">
          {stages.map(stage => {
            const stageLeads = pipelineLeads.filter(lead => lead.status === stage)
            const columnValue = stageLeads.reduce(
              (total, lead) => total + (isEventLead(lead) ? leadEventValue(lead) || 0 : leadMonthlyValue(lead).amount),
              0,
            )
            const isTarget = dropStage === stage

            return (
              <div
                key={stage}
                className={`kanban-column crm-board-col${stageLeads.length === 0 ? ' is-empty' : ''}${isTarget ? ' is-drop-target' : ''}`}
                onDragOver={event => {
                  event.preventDefault()
                  event.dataTransfer.dropEffect = 'move'
                  if (dropStage !== stage) setDropStage(stage)
                }}
                onDragLeave={event => {
                  if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setDropStage(null)
                }}
                onDrop={event => onDrop(event, stage)}
                aria-label={`${stage}, ${stageLeads.length} deals`}
              >
                <header>
                  <h4>
                    <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{stage}</span>
                    <span>{stageLeads.length}</span>
                  </h4>
                  <span>{columnValue > 0 ? `Value: ${formatMoney(columnValue)}${pipeline === 'events' ? '' : '/mo'}` : stageLeads.length ? 'No value recorded' : 'No deals'}</span>
                </header>

                <div className="crm-board-cards">
                  {stageLeads.slice(0, limits[stage] ?? 40).map(lead => {
                    const value = leadMonthlyValue(lead)
                    const quote = leadEventValue(lead)
                    const age = leadAgeDays(lead, today)
                    const next = nextActionForLead(lead, tasks, tours, today)
                    const location = leadLocationName(lead, locations)

                    return (
                      <article
                        key={lead.id}
                        className={`kanban-card crm-deal${draggingId === lead.id ? ' is-dragging' : ''}`}
                        draggable
                        onDragStart={event => {
                          event.dataTransfer.setData(DRAG_TYPE, lead.id)
                          event.dataTransfer.effectAllowed = 'move'
                          setDraggingId(lead.id)
                        }}
                        onDragEnd={() => {
                          setDraggingId(null)
                          setDropStage(null)
                        }}
                      >
                        <div>
                          <button type="button" className="crm-deal-title" onClick={() => onOpenLead?.(lead.id)}>
                            {lead.name}
                          </button>
                          <div className="crm-row-sub">{lead.company || 'No company'}</div>
                        </div>

                        <div className="crm-deal-meta">
                          <span>
                            {lead.interest || 'No product'}
                            {lead.teamSize ? ` · ${lead.teamSize}` : ''}
                          </span>
                          {value.basis === 'event' ? (
                            <span className="tnum" title="Quote recorded on the deal. One-off, not monthly.">
                              {quote === null ? 'No quote yet' : `${formatMoney(quote)} quote`}
                            </span>
                          ) : (
                            <span className="tnum" title={value.basis === 'budget' ? 'Budget recorded on the lead' : 'List-price estimate from product and team size'}>
                              {formatMoney(value.amount)}/mo{value.basis === 'estimate' ? ' est.' : ''}
                            </span>
                          )}
                        </div>

                        <div className="crm-deal-meta">
                          <span>{location || 'No location set'}</span>
                          <span className="tnum">{age === null ? 'Age unknown' : `${age}d old`}</span>
                        </div>

                        {next.kind !== 'none' ? (
                          <div className={`crm-deal-next${next.overdue ? ' is-overdue' : ''}`}>
                            {next.kind === 'suggested' ? 'Suggested: ' : 'Next: '}
                            {next.label}
                            {next.due ? ` · ${formatShortDate(next.due)}${next.overdue ? ' (overdue)' : ''}` : ''}
                          </div>
                        ) : null}

                        <select
                          className="crm-select"
                          aria-label={`Stage for ${lead.name}`}
                          value={lead.status}
                          onChange={event => moveLead(lead.id, event.target.value)}
                        >
                          {(isEventLead(lead) ? eventStages : pipelineStages).map(option => (
                            <option key={option} value={option}>{option}</option>
                          ))}
                        </select>
                      </article>
                    )
                  })}
                  {stageLeads.length > (limits[stage] ?? 40) &&
                    <button className="button" onClick={() => setLimits(prev => ({...prev, [stage]:(prev[stage] ?? 40)+40}))}>
                      Show more deals
                    </button>}
                </div>
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}
