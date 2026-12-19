export const dashboardWidgetOptions = [
  { id: 'command', label: 'Needs attention', description: 'Overdue follow-ups, unanswered inquiries and stalled deals.' },
  { id: 'tours-followup', label: 'Tours schedule', description: 'Tours today and in the next seven days.' },
  { id: 'revenue', label: 'Revenue summary', description: 'Projected, won and actual revenue, kept separate.' },
  { id: 'pipeline', label: 'Task queue', description: 'Open tasks for the team.' },
  { id: 'proposal-risk', label: 'Outstanding proposals', description: 'Sent proposals awaiting an answer.' },
  { id: 'partners', label: 'Source performance', description: 'Leads, wins and win rate by lead source.' },
  { id: 'owner-brief', label: 'Location performance', description: 'Leads and wins by preferred location.' },
  { id: 'occupancy', label: 'Inventory availability', description: 'Available, reserved and occupied units by type.' },
  { id: 'prospecting', label: 'Sales activity', description: 'Logged activity over the last seven days.' },
  { id: 'integration-health', label: 'Change log', description: 'Recent changes with undo.' },
] as const

export type DashboardWidgetId = (typeof dashboardWidgetOptions)[number]['id']
