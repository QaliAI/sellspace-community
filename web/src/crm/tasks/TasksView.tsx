import type { CrmTask, Lead } from '../types'
import { formatShortDate, relativeDay, toDateOnly, todayIso } from '../metrics'

export interface TasksViewProps {
  tasks: CrmTask[];
  leads: Lead[];
  today?: string;
  setActiveTab: (tab: string) => void;
  setSelectedLeadId: (id: string | null) => void;
  handleCompleteTask: (taskId: string) => void;
}

export function TasksView({
  tasks,
  leads,
  today = todayIso(),
  setActiveTab,
  setSelectedLeadId,
  handleCompleteTask
}: TasksViewProps) {
  const openTasks = tasks
    .filter(task => !task.completed)
    .sort((a, b) => String(a.dueDate || '').localeCompare(String(b.dueDate || '')))

  return (
    <section className="crm-panel">
      <div className="crm-panel-head">
        <h3>Daily Task Queue</h3>
        <span className="crm-panel-meta">{openTasks.length} Pending</span>
      </div>
      <div className="crm-panel-body flush">
        {openTasks.length === 0 ? (
          <div className="crm-empty">
            <strong>No open tasks</strong>
            Tasks you add on a lead appear here by due date.
          </div>
        ) : (
          <div className="crm-rows">
            {openTasks.map(task => {
              const associatedLead = leads.find(l => l.id === task.leadId)
              const due = toDateOnly(task.dueDate)
              const overdue = Boolean(due && due < today)

              return (
                <div className="crm-row" key={task.id}>
                  <div className="crm-row-main">
                    <div className="crm-row-title">
                      <span className="crm-badge tone-muted">{task.category}</span>
                      <span>{task.title}</span>
                    </div>
                    <div className="crm-row-sub">
                      {associatedLead ? `${associatedLead.name}${associatedLead.company ? ` (${associatedLead.company})` : ''} · ` : ''}
                      <span style={overdue ? { color: 'var(--c-danger)', fontWeight: 500 } : undefined}>
                        Due {formatShortDate(task.dueDate) || 'not set'}{due ? ` · ${overdue ? 'Overdue, ' : ''}${relativeDay(task.dueDate, today)}` : ''}
                      </span>
                    </div>
                  </div>
                  <div className="crm-actions" style={{ flexShrink: 0 }}>
                    {associatedLead && (
                      <button type="button" className="button small" onClick={() => { setActiveTab('leads'); setSelectedLeadId(task.leadId) }}>
                        View
                      </button>
                    )}
                    <button type="button" className="button small primary" onClick={() => handleCompleteTask(task.id)}>
                      Resolve
                    </button>
                  </div>
                </div>
              )
            })}
          </div>
        )}
      </div>
    </section>
  )
}
