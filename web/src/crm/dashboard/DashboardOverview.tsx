import { useMemo } from 'react'
import type { Dispatch, ReactNode, SetStateAction } from 'react'
import type {
  AuditLog,
  Broker,
  CrmTask,
  IntegrationConnection,
  InventoryUnit,
  Lead,
  Location,
  OccupancyRecommendation,
  ProposalQuote,
  ProspectSignal,
  Tour,
} from '../types'
import { TasksView } from '../tasks/TasksView'
import {
  buildDashboardSummary,
  formatMoney,
  formatShortDate,
  leadMonthlyValue,
  relativeDay,
  STALE_AFTER_DAYS,
} from '../metrics'

// Ids are stable because the saved widget preferences reference them.
export const dashboardWidgetOptions = [
  { id: 'command', label: 'Needs attention', description: 'Overdue follow-ups, unanswered inquiries and stalled deals.' },
  { id: 'tours-followup', label: 'Tours schedule', description: 'Tours today and in the next seven days.' },
  { id: 'revenue', label: 'Revenue summary', description: 'Projected, won and actual revenue, kept separate.' },
  { id: 'pipeline', label: 'Task queue', description: 'Open tasks for the team.' },
  { id: 'proposal-risk', label: 'Outstanding proposals', description: 'Draft and sent proposals awaiting an answer.' },
  { id: 'partners', label: 'Source performance', description: 'Leads, wins and win rate by lead source.' },
  { id: 'owner-brief', label: 'Location performance', description: 'Leads and wins by preferred location.' },
  { id: 'occupancy', label: 'Inventory availability', description: 'Available, reserved and occupied units by type.' },
  { id: 'prospecting', label: 'Sales activity', description: 'Logged activity over the last seven days.' },
  { id: 'integration-health', label: 'Change log', description: 'Recent changes with undo.' },
] as const

export type DashboardWidgetId = (typeof dashboardWidgetOptions)[number]['id']

export interface DashboardOverviewProps {
  leads: Lead[]
  tours: Tour[]
  proposals: ProposalQuote[]
  inventory: InventoryUnit[]
  tasks: CrmTask[]
  brokers: Broker[]
  integrationConnections: IntegrationConnection[]
  prospectSignals: ProspectSignal[]
  occupancyRecommendations: OccupancyRecommendation[]
  currentLocation: Location
  locations?: Location[]
  today: string
  isDemo: boolean
  auditLogs: AuditLog[]
  enabledDashboardWidgets: string[]
  setActiveTab: (tab: string) => void
  setSelectedLeadId: (id: string | null) => void
  setLoggingTourId: (id: string | null) => void
  handleMovePipelineStage: (leadId: string, stage: string) => void
  setProposals: Dispatch<SetStateAction<ProposalQuote[]>>
  logSystemAction: (actionName: string, detailText: string, stateSnapshotObj?: unknown) => void
  handleCompleteTask: (taskId: string) => void
  handleRollback: (logItem: AuditLog) => void
  setOnboardingStep: Dispatch<SetStateAction<number | null>> | ((step: number | null) => void)
}

type Tone = 'danger' | 'warn' | 'info' | 'accent' | 'muted'

type AttentionItem = {
  key: string
  tone: Tone
  label: string
  title: string
  detail: string
  actions: ReactNode
}

function Panel({ title, meta, children, flush = false }: { title: string; meta?: ReactNode; children: ReactNode; flush?: boolean }) {
  return (
    <section className="crm-panel">
      <div className="crm-panel-head">
        <h3>{title}</h3>
        {meta ? <span className="crm-panel-meta">{meta}</span> : null}
      </div>
      <div className={`crm-panel-body${flush ? ' flush' : ''}`}>{children}</div>
    </section>
  )
}

export function DashboardOverview({
  leads,
  tours,
  proposals,
  inventory,
  tasks,
  currentLocation,
  locations = [],
  today,
  isDemo,
  auditLogs,
  enabledDashboardWidgets,
  setActiveTab,
  setSelectedLeadId,
  setLoggingTourId,
  handleCompleteTask,
  handleRollback,
}: DashboardOverviewProps) {
  const summary = useMemo(
    () => buildDashboardSummary({ leads, tours, tasks, proposals, inventory, locations, today }),
    [leads, tours, tasks, proposals, inventory, locations, today],
  )

  const enabledSet = new Set(enabledDashboardWidgets)
  const show = (id: DashboardWidgetId) => enabledSet.size === 0 || enabledSet.has(id)

  const openTab = (tab: string) => {
    setActiveTab(tab)
    setSelectedLeadId(null)
  }
  const openLead = (leadId: string) => {
    setActiveTab('leads')
    setSelectedLeadId(leadId)
  }
  const leadById = (id: string) => leads.find(lead => lead.id === id)

  const attention: AttentionItem[] = []

  for (const task of summary.lists.overdueTasks) {
    const lead = leadById(task.leadId)
    attention.push({
      key: `task-${task.id}`,
      tone: 'danger',
      label: 'Overdue follow-up',
      title: task.title,
      detail: `${lead ? `${lead.name} · ` : ''}Due ${formatShortDate(task.dueDate)} (${relativeDay(task.dueDate, today)})`,
      actions: (
        <>
          {lead ? (
            <button type="button" className="button small" onClick={() => openLead(lead.id)}>
              Open lead
            </button>
          ) : null}
          <button type="button" className="button small primary" onClick={() => handleCompleteTask(task.id)}>
            Mark done
          </button>
        </>
      ),
    })
  }

  for (const lead of summary.lists.unansweredInquiries) {
    attention.push({
      key: `inquiry-${lead.id}`,
      tone: 'warn',
      label: 'Unanswered inquiry',
      title: `${lead.name}${lead.company ? ` · ${lead.company}` : ''}`,
      detail: `${lead.interest || 'No product recorded'} · ${lead.source || 'Unknown source'} · No reply logged yet`,
      actions: (
        <button type="button" className="button small primary" onClick={() => openLead(lead.id)}>
          Reply
        </button>
      ),
    })
  }

  for (const tour of summary.lists.pastDueTours) {
    attention.push({
      key: `tour-outcome-${tour.id}`,
      tone: 'warn',
      label: 'Tour outcome missing',
      title: `${tour.leadName}${tour.company ? ` · ${tour.company}` : ''}`,
      detail: `${tour.type} tour was scheduled ${formatShortDate(tour.scheduledAt)}. Log what happened.`,
      actions: (
        <button type="button" className="button small primary" onClick={() => setLoggingTourId(tour.id)}>
          Log outcome
        </button>
      ),
    })
  }

  if (show('proposal-risk')) {
    for (const proposal of summary.lists.outstandingProposals) {
      const lead = leadById(proposal.leadId)
      attention.push({
        key: `proposal-${proposal.id}`,
        tone: proposal.status === 'Sent' ? 'info' : 'muted',
        label: proposal.status === 'Sent' ? 'Proposal awaiting answer' : 'Proposal in draft',
        title: lead ? `${lead.name}${lead.company ? ` · ${lead.company}` : ''}` : 'Lead not found',
        detail: `${formatMoney(proposal.monthlyPrice)}/mo${proposal.validUntil ? ` · Valid until ${formatShortDate(proposal.validUntil)}` : ''}`,
        actions: lead ? (
          <button type="button" className="button small" onClick={() => openLead(lead.id)}>
            Open lead
          </button>
        ) : null,
      })
    }
  }

  for (const { lead, idleDays } of summary.lists.staleDeals) {
    attention.push({
      key: `stale-${lead.id}`,
      tone: 'muted',
      label: 'No recent activity',
      title: `${lead.name}${lead.company ? ` · ${lead.company}` : ''}`,
      detail: `${lead.status} · ${idleDays} days since last logged activity · ${formatMoney(leadMonthlyValue(lead).amount)}/mo`,
      actions: (
        <button type="button" className="button small" onClick={() => openLead(lead.id)}>
          Open lead
        </button>
      ),
    })
  }

  const { counts, revenue } = summary
  const dateLabel = new Date(`${today}T12:00:00`).toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' })

  const kpis: Array<{ label: string; value: string; note: string; tab: string; alert?: boolean }> = [
    {
      label: 'New inquiries',
      value: String(counts.newInquiries),
      note: counts.unansweredInquiries ? `${counts.unansweredInquiries} unanswered` : 'All answered',
      tab: 'leads',
      alert: counts.unansweredInquiries > 0,
    },
    {
      label: 'Overdue follow-ups',
      value: String(counts.overdueTasks),
      note: `${counts.openTasks} open tasks`,
      tab: 'home',
      alert: counts.overdueTasks > 0,
    },
    {
      label: "Today's tours",
      value: String(counts.toursToday),
      note: `${counts.upcomingTours} in the next 7 days`,
      tab: 'tours',
    },
    {
      label: 'Tour to won',
      value: summary.tourConversionRate === null ? '—' : `${summary.tourConversionRate}%`,
      note: summary.tourConversionRate === null ? 'No toured deals closed yet' : `From ${summary.tourConversionSample} closed toured deals`,
      tab: 'tours',
    },
    {
      label: 'Open pipeline',
      value: formatMoney(revenue.openPipelineValue),
      note: `${counts.openMemberships} open membership deals, per month`,
      tab: 'pipeline',
    },
    {
      label: 'Projected MRR',
      value: formatMoney(revenue.projectedMrr),
      note: 'Stage-weighted forecast',
      tab: 'pipeline',
    },
    {
      label: 'Outstanding proposals',
      value: String(counts.outstandingProposals),
      note: counts.outstandingProposals ? `${formatMoney(revenue.outstandingProposalValue)}/mo quoted` : 'None open',
      tab: 'leads',
    },
    {
      label: 'Deals needing attention',
      value: String(counts.staleDeals),
      note: `No activity in ${STALE_AFTER_DAYS}+ days`,
      tab: 'pipeline',
      alert: counts.staleDeals > 0,
    },
  ]

  const schedule = [...summary.lists.toursToday, ...summary.lists.upcomingTours]

  return (
    <div>
      <div className="crm-page-head">
        <div>
          <h2>Today's Command Center</h2>
          <p>
            {dateLabel} · {currentLocation.name}
            {isDemo ? ' · Sample data' : ''}
          </p>
        </div>
        <div className="crm-actions">
          <button type="button" className="button" onClick={() => openTab('settings')}>
            Customize
          </button>
          <button type="button" className="button" onClick={() => openTab('tours')}>
            Schedule tour
          </button>
          <button type="button" className="button primary" onClick={() => { setActiveTab('leads'); setSelectedLeadId('new') }}>
            Add lead
          </button>
        </div>
      </div>

      <div className="crm-kpis" aria-label="Key sales numbers">
        {kpis.map(kpi => (
          <button
            key={kpi.label}
            type="button"
            className="crm-kpi"
            onClick={() => openTab(kpi.tab)}
            title={`${kpi.label}: ${kpi.value}. ${kpi.note}`}
          >
            <span className="crm-kpi-label">{kpi.label}</span>
            <span className={`crm-kpi-value${kpi.alert ? ' is-alert' : ''}`}>{kpi.value}</span>
            <span className="crm-kpi-note">{kpi.note}</span>
          </button>
        ))}
      </div>

      <div className="crm-grid cols-2" style={{ marginBottom: '14px' }}>
        <div className="crm-stack">
          {show('command') ? (
            <Panel title="Needs attention" meta={attention.length ? `${attention.length} items` : undefined} flush>
              {attention.length === 0 ? (
                <div className="crm-empty">
                  <strong>Nothing is waiting on you</strong>
                  No overdue follow-ups, unanswered inquiries or stalled deals.
                </div>
              ) : (
                <div className="crm-rows">
                  {attention.map(item => (
                    <div className="crm-row" key={item.key}>
                      <div className="crm-row-main">
                        <div className="crm-row-title">
                          <span className={`crm-badge tone-${item.tone}`}>{item.label}</span>
                          <span>{item.title}</span>
                        </div>
                        <div className="crm-row-sub">{item.detail}</div>
                      </div>
                      <div className="crm-actions" style={{ flexShrink: 0 }}>{item.actions}</div>
                    </div>
                  ))}
                </div>
              )}
            </Panel>
          ) : null}

          {show('revenue') ? (
            <Panel title="Revenue" meta="Monthly recurring, per month">
              <div className="crm-grid cols-3">
                <div>
                  <div className="crm-kpi-label">Projected</div>
                  <div className="crm-kpi-value">{formatMoney(revenue.projectedMrr)}</div>
                  <div className="crm-row-sub">Open deals weighted by stage. A forecast, not income.</div>
                </div>
                <div>
                  <div className="crm-kpi-label">Won deals</div>
                  <div className="crm-kpi-value">{formatMoney(revenue.wonMrr)}</div>
                  <div className="crm-row-sub">{counts.won} deals marked won. Not checked against signed contracts.</div>
                </div>
                <div>
                  <div className="crm-kpi-label">Actual revenue</div>
                  <div className="crm-kpi-value" style={{ color: 'var(--c-text-3)' }}>Not tracked</div>
                  <div className="crm-row-sub">SellSpace does not read invoices or payments.</div>
                </div>
              </div>
              {revenue.estimatedValueCount > 0 ? (
                <p className="crm-row-sub" style={{ margin: '10px 0 0' }}>
                  {revenue.estimatedValueCount} of these deals have no budget recorded, so their value is a list-price estimate from product and team size. Add a budget on the lead to replace it.
                </p>
              ) : null}
            </Panel>
          ) : null}

          {show('revenue') && (summary.events.open + summary.events.booked + summary.events.lost) > 0 ? (
            <Panel
              title="Meeting rooms & events"
              meta={
                <button type="button" className="button small ghost" onClick={() => openTab('pipeline')}>
                  Open board
                </button>
              }
            >
              <div className="crm-grid cols-3">
                <div>
                  <div className="crm-kpi-label">Open quotes</div>
                  <div className="crm-kpi-value">{summary.events.open}</div>
                  <div className="crm-row-sub">{formatMoney(summary.events.openQuoteValue)} quoted{summary.events.unquoted ? ` · ${summary.events.unquoted} without a quote` : ''}</div>
                </div>
                <div>
                  <div className="crm-kpi-label">Booked</div>
                  <div className="crm-kpi-value">{summary.events.booked}</div>
                  <div className="crm-row-sub">{formatMoney(summary.events.bookedValue)} in recorded quotes</div>
                </div>
                <div>
                  <div className="crm-kpi-label">Lost</div>
                  <div className="crm-kpi-value">{summary.events.lost}</div>
                  <div className="crm-row-sub">One-off bookings are kept out of MRR.</div>
                </div>
              </div>
            </Panel>
          ) : null}

          {show('partners') ? (
            <Panel title="Lead sources" meta="All time" flush>
              {summary.sourcePerformance.length === 0 ? (
                <div className="crm-empty">No leads yet.</div>
              ) : (
                <div className="crm-table-wrap">
                  <table className="crm-table">
                    <thead>
                      <tr>
                        <th>Source</th>
                        <th className="num">Leads</th>
                        <th className="num">Open</th>
                        <th className="num">Won</th>
                        <th className="num">Win rate</th>
                        <th className="num">Open value</th>
                      </tr>
                    </thead>
                    <tbody>
                      {summary.sourcePerformance.map(row => (
                        <tr key={row.label}>
                          <td>{row.label}</td>
                          <td className="num">{row.total}</td>
                          <td className="num">{row.open}</td>
                          <td className="num">{row.won}</td>
                          <td className="num">{row.winRate === null ? '—' : `${row.winRate}%`}</td>
                          <td className="num">{formatMoney(row.openValue)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </Panel>
          ) : null}

          {show('owner-brief') ? (
            <Panel title="Locations" meta="By preferred location" flush>
              <div className="crm-table-wrap">
                <table className="crm-table">
                  <thead>
                    <tr>
                      <th>Location</th>
                      <th className="num">Leads</th>
                      <th className="num">Open</th>
                      <th className="num">Won</th>
                      <th className="num">Open value</th>
                    </tr>
                  </thead>
                  <tbody>
                    {summary.locationPerformance.length === 0 ? (
                      <tr>
                        <td colSpan={5} className="crm-empty">No leads yet.</td>
                      </tr>
                    ) : (
                      summary.locationPerformance.map(row => (
                        <tr key={row.label}>
                          <td>{row.label}</td>
                          <td className="num">{row.total}</td>
                          <td className="num">{row.open}</td>
                          <td className="num">{row.won}</td>
                          <td className="num">{formatMoney(row.openValue)}</td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </Panel>
          ) : null}
        </div>

        <div className="crm-stack">
          {show('tours-followup') ? (
            <Panel title="Tours" meta="Today and next 7 days" flush>
              {schedule.length === 0 ? (
                <div className="crm-empty">
                  <strong>No tours scheduled</strong>
                  <button type="button" className="button small" style={{ marginTop: '8px' }} onClick={() => openTab('tours')}>
                    Schedule a tour
                  </button>
                </div>
              ) : (
                <div className="crm-rows">
                  {schedule.map(tour => (
                    <div className="crm-row" key={tour.id}>
                      <div className="crm-row-main">
                        <div className="crm-row-title">
                          <span className={`crm-badge ${relativeDay(tour.scheduledAt, today) === 'Today' ? 'tone-accent' : 'tone-muted'}`}>
                            {relativeDay(tour.scheduledAt, today)}
                          </span>
                          <span>{tour.leadName}</span>
                        </div>
                        <div className="crm-row-sub">
                          {formatShortDate(tour.scheduledAt)} {String(tour.scheduledAt).slice(11, 16)} · {tour.type} · {tour.status}
                        </div>
                      </div>
                      <button type="button" className="button small" onClick={() => setLoggingTourId(tour.id)}>
                        Log outcome
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </Panel>
          ) : null}

          {show('pipeline') ? (
            <TasksView
              tasks={tasks}
              leads={leads}
              today={today}
              setActiveTab={setActiveTab}
              setSelectedLeadId={setSelectedLeadId}
              handleCompleteTask={handleCompleteTask}
            />
          ) : null}

          {show('occupancy') ? (
            <Panel
              title="Inventory availability"
              meta={
                <button type="button" className="button small ghost" onClick={() => openTab('inventory')}>
                  Open space
                </button>
              }
              flush
            >
              {summary.inventoryByType.length === 0 ? (
                <div className="crm-empty">No inventory recorded for this workspace.</div>
              ) : (
                <div className="crm-table-wrap">
                  <table className="crm-table">
                    <thead>
                      <tr>
                        <th>Type</th>
                        <th className="num">Available</th>
                        <th className="num">Reserved</th>
                        <th className="num">Occupied</th>
                        <th className="num">Total</th>
                      </tr>
                    </thead>
                    <tbody>
                      {summary.inventoryByType.map(row => (
                        <tr key={row.type}>
                          <td>{row.type}</td>
                          <td className="num">{row.available}</td>
                          <td className="num">{row.reserved}</td>
                          <td className="num">{row.occupied}</td>
                          <td className="num">{row.total}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </Panel>
          ) : null}

          {show('prospecting') ? (
            <Panel title="Sales activity" meta={`${summary.activityLast7Days} logged in the last 7 days`} flush>
              {summary.salesActivity.length === 0 ? (
                <div className="crm-empty">No activity logged in the last 7 days.</div>
              ) : (
                <div className="crm-rows">
                  {summary.salesActivity.slice(0, 6).map(item => (
                    <div className="crm-row" key={item.action}>
                      <span>{item.action}</span>
                      <span className="tnum" style={{ color: 'var(--c-text-3)' }}>{item.count}</span>
                    </div>
                  ))}
                </div>
              )}
            </Panel>
          ) : null}

          {show('integration-health') ? (
            <Panel title="Change log" meta={isDemo ? 'This session only' : undefined} flush>
              {auditLogs.length === 0 ? (
                <div className="crm-empty">No changes logged yet.</div>
              ) : (
                <div className="crm-rows" style={{ maxHeight: '260px', overflowY: 'auto' }}>
                  {auditLogs.slice(0, 20).map(log => (
                    <div className="crm-row" key={log.id}>
                      <div className="crm-row-main">
                        <div className="crm-row-title">{log.action}</div>
                        <div className="crm-row-sub">
                          {log.timestamp} · {log.details}
                        </div>
                      </div>
                      {log.revertible ? (
                        <button type="button" className="button small" onClick={() => handleRollback(log)}>
                          Undo Action
                        </button>
                      ) : null}
                    </div>
                  ))}
                </div>
              )}
            </Panel>
          ) : null}
        </div>
      </div>
    </div>
  )
}
