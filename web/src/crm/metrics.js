// Pure CRM calculations shared by the dashboard, lead list and pipeline board.
// Everything here is derived from stored records. Nothing is invented: when the
// data cannot support a number the function returns null and the UI says so.

export const EVENT_STAGES = ['Quote Requested', 'Site Visit Scheduled', 'Quote Sent', 'Negotiating', 'Booked', 'Event Completed', 'Event Lost']
export const WON_STAGES = ['Won - Move-In Scheduled', 'Won - Active Member', 'Booked', 'Event Completed']
export const LOST_STAGES = ['Lost', 'Event Lost']
export const NURTURE_STAGES = ['Nurture', 'Churn Rescue / VO Downgrade']
export const TOUR_STAGES = ['Tour Scheduled', 'Tour Confirmed', 'Tour Completed']

// Reference "today" for the synthetic demo workspace, whose sample records are
// all dated around this day. Live workspaces always use the real date.
export const DEMO_TODAY = '2026-05-29'

// Fallback list prices used only when a lead has no budget recorded. They are
// labelled as estimates wherever they are shown.
export const DEFAULT_MONTHLY_PRICE = {
  'Private Office': 1800,
  'Dedicated Desk': 399,
  'Virtual Office': 99,
}
export const DEFAULT_MONTHLY_PRICE_OTHER = 250

const STAGE_PROBABILITY = {
  'New Inquiry': 0.1,
  Qualified: 0.25,
  'Tour Scheduled': 0.5,
  'Tour Confirmed': 0.5,
  'Tour Completed': 0.75,
  'Agreement/Proposal Sent': 0.75,
  'Negotiation / Objections': 0.75,
  'Retainer/Deposit Pending': 0.95,
  'Won - Move-In Scheduled': 0.95,
  'Won - Active Member': 1,
  Nurture: 0.1,
  'Churn Rescue / VO Downgrade': 0.1,
  Lost: 0,
  'Quote Requested': 0.2,
  'Site Visit Scheduled': 0.3,
  'Quote Sent': 0.5,
  Negotiating: 0.75,
  Booked: 1,
  'Event Completed': 1,
  'Event Lost': 0,
}

const STAGE_SUGGESTION = {
  'New Inquiry': 'Reply to the inquiry',
  Qualified: 'Schedule a tour',
  'Tour Scheduled': 'Confirm the tour',
  'Tour Confirmed': 'Run the tour and log the outcome',
  'Tour Completed': 'Send a proposal',
  'Agreement/Proposal Sent': 'Follow up on the proposal',
  'Negotiation / Objections': 'Resolve open objections',
  'Retainer/Deposit Pending': 'Collect the deposit',
  'Won - Move-In Scheduled': 'Prepare move-in',
  Nurture: 'Check in',
  'Churn Rescue / VO Downgrade': 'Offer a retention option',
  'Quote Requested': 'Send a quote',
  'Site Visit Scheduled': 'Confirm the site visit',
  'Quote Sent': 'Follow up on the quote',
  Negotiating: 'Agree the terms',
  Booked: 'Confirm setup and catering',
}

export function todayIso(now = new Date()) {
  const year = now.getFullYear()
  const month = String(now.getMonth() + 1).padStart(2, '0')
  const day = String(now.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

// Accepts ISO dates, ISO datetimes and locale strings such as 11/16/2026.
export function toDateOnly(value) {
  if (!value) return null
  const text = String(value).trim()
  const iso = text.match(/^(\d{4})-(\d{2})-(\d{2})/)
  if (iso) return `${iso[1]}-${iso[2]}-${iso[3]}`
  const parsed = new Date(text)
  if (Number.isNaN(parsed.getTime())) return null
  return todayIso(parsed)
}

export function daysBetween(fromDate, toDate) {
  const from = toDateOnly(fromDate)
  const to = toDateOnly(toDate)
  if (!from || !to) return null
  const ms = Date.UTC(...splitDate(to)) - Date.UTC(...splitDate(from))
  return Math.round(ms / 86400000)
}

function splitDate(iso) {
  const [year, month, day] = iso.split('-').map(Number)
  return [year, month - 1, day]
}

export function isWonLead(lead) {
  return WON_STAGES.includes(lead.status)
}

export function isLostLead(lead) {
  return LOST_STAGES.includes(lead.status)
}

export function isOpenLead(lead) {
  return !isWonLead(lead) && !isLostLead(lead)
}

export function stageProbability(status) {
  return STAGE_PROBABILITY[status] ?? 0.1
}

function customValue(lead, key) {
  const fields = lead && lead.customFields
  if (!fields || typeof fields !== 'object') return ''
  const value = fields[key]
  return value === undefined || value === null ? '' : String(value)
}

function parseMoney(value) {
  const cleaned = String(value || '').replace(/[^0-9.]/g, '')
  if (!cleaned) return null
  const amount = Number(cleaned)
  return Number.isFinite(amount) && amount > 0 ? amount : null
}

export function isEventLead(lead) {
  return EVENT_STAGES.includes(lead.status)
}

// One-off value of a meeting room, event or day booking: the recorded quote
// or budget. Null when nothing is recorded; no list price is guessed.
export function leadEventValue(lead) {
  if (!isEventLead(lead)) return null
  return parseMoney(customValue(lead, 'budget'))
}

// Monthly value of a lead. A recorded budget wins; otherwise a list-price
// estimate from product and team size, flagged as an estimate. Event and
// meeting-room bookings are one-off, so they add nothing to monthly figures.
export function leadMonthlyValue(lead) {
  if (isEventLead(lead)) return { amount: 0, basis: 'event' }
  const budget = parseMoney(customValue(lead, 'budget'))
  if (budget !== null) return { amount: budget, basis: 'budget' }
  const unit = DEFAULT_MONTHLY_PRICE[lead.interest] ?? DEFAULT_MONTHLY_PRICE_OTHER
  const seats = Number(lead.teamSize) > 0 ? Number(lead.teamSize) : 1
  return { amount: unit * seats, basis: 'estimate' }
}

function historyDates(lead) {
  const history = Array.isArray(lead.history) ? lead.history : []
  return history.map(item => toDateOnly(item && item.date)).filter(Boolean).sort()
}

export function firstActivityDate(lead) {
  const dates = historyDates(lead)
  return dates.length ? dates[0] : toDateOnly(lead.created_at)
}

export function lastActivityDate(lead) {
  const dates = historyDates(lead)
  return dates.length ? dates[dates.length - 1] : toDateOnly(lead.created_at)
}

export function leadAgeDays(lead, today) {
  const first = firstActivityDate(lead)
  if (!first) return null
  const days = daysBetween(first, today)
  return days === null ? null : Math.max(0, days)
}

export function daysSinceActivity(lead, today) {
  const last = lastActivityDate(lead)
  if (!last) return null
  const days = daysBetween(last, today)
  return days === null ? null : Math.max(0, days)
}

// Next action for a lead. Stored facts (an open task, a booked tour) take
// priority. With neither, a stage-based suggestion is returned and marked as
// a suggestion so the UI never presents it as something a person recorded.
export function nextActionForLead(lead, tasks = [], tours = [], today = todayIso()) {
  const openTasks = tasks
    .filter(task => task.leadId === lead.id && !task.completed)
    .sort((a, b) => String(a.dueDate || '').localeCompare(String(b.dueDate || '')))
  if (openTasks.length) {
    const task = openTasks[0]
    const due = toDateOnly(task.dueDate)
    return { kind: 'task', label: task.title, due, overdue: Boolean(due && due < today) }
  }

  const upcomingTours = tours
    .filter(tour => tour.leadId === lead.id && (tour.status === 'Scheduled' || tour.status === 'Confirmed'))
    .sort((a, b) => String(a.scheduledAt).localeCompare(String(b.scheduledAt)))
  if (upcomingTours.length) {
    const tour = upcomingTours[0]
    const due = toDateOnly(tour.scheduledAt)
    return { kind: 'tour', label: `${tour.type} tour`, due, overdue: Boolean(due && due < today) }
  }

  if (!isOpenLead(lead)) return { kind: 'none', label: '', due: null, overdue: false }
  const suggestion = lead.status === 'New Inquiry' && hasReply(lead)
    ? 'Follow up on the reply'
    : STAGE_SUGGESTION[lead.status]
  if (!suggestion) return { kind: 'none', label: '', due: null, overdue: false }
  return { kind: 'suggested', label: suggestion, due: null, overdue: false }
}

export function leadLocationName(lead, locations = []) {
  const id = lead.locationId || customValue(lead, 'locationId')
  if (!id) return ''
  const match = locations.find(location => location.id === id)
  return match ? match.name : ''
}

export function leadFieldValue(lead, key) {
  return customValue(lead, key)
}

export function hasReply(lead) {
  return (lead.history || []).some(entry =>
    ['Reply confirmed', 'Twilio accepted SMS', 'Email Sent', 'SMS Sent'].includes(entry.action),
  )
}

function groupBy(items, keyOf) {
  const groups = new Map()
  for (const item of items) {
    const key = keyOf(item) || 'Unknown'
    if (!groups.has(key)) groups.set(key, [])
    groups.get(key).push(item)
  }
  return groups
}

function sumValue(leads) {
  return leads.reduce((total, lead) => total + leadMonthlyValue(lead).amount, 0)
}

function performanceRows(groups) {
  return [...groups.entries()]
    .map(([label, leads]) => {
      const won = leads.filter(isWonLead)
      const lost = leads.filter(isLostLead)
      const open = leads.filter(isOpenLead)
      const closed = won.length + lost.length
      return {
        label,
        total: leads.length,
        open: open.length,
        won: won.length,
        lost: lost.length,
        winRate: closed > 0 ? Math.round((won.length / closed) * 100) : null,
        openValue: sumValue(open),
      }
    })
    .sort((a, b) => b.total - a.total || a.label.localeCompare(b.label))
}

export const STALE_AFTER_DAYS = 7

export function buildDashboardSummary({
  leads = [],
  tours = [],
  tasks = [],
  proposals = [],
  inventory = [],
  locations = [],
  today = todayIso(),
} = {}) {
  const openLeads = leads.filter(isOpenLead)
  const wonLeads = leads.filter(isWonLead)
  const openMembershipLeads = openLeads.filter(lead => !isEventLead(lead))
  const lostLeads = leads.filter(isLostLead)
  const newInquiries = leads.filter(lead => lead.status === 'New Inquiry')
  const unansweredInquiries = newInquiries.filter(lead => !hasReply(lead))

  const openTasks = tasks.filter(task => !task.completed)
  const overdueTasks = openTasks.filter(task => {
    const due = toDateOnly(task.dueDate)
    return Boolean(due && due < today)
  })
  const tasksDueToday = openTasks.filter(task => toDateOnly(task.dueDate) === today)

  const activeTours = tours.filter(tour => tour.status === 'Scheduled' || tour.status === 'Confirmed')
  const toursToday = activeTours.filter(tour => toDateOnly(tour.scheduledAt) === today)
  const upcomingTours = activeTours
    .filter(tour => {
      const days = daysBetween(today, tour.scheduledAt)
      return days !== null && days > 0 && days <= 7
    })
    .sort((a, b) => String(a.scheduledAt).localeCompare(String(b.scheduledAt)))
  const pastDueTours = activeTours.filter(tour => {
    const date = toDateOnly(tour.scheduledAt)
    return Boolean(date && date < today)
  })

  // Tour conversion: of leads that had a completed tour and reached a closed
  // outcome, the share that were won. Null until at least one has closed.
  const touredLeadIds = new Set(tours.filter(tour => tour.status === 'Completed').map(tour => tour.leadId))
  const touredClosed = leads.filter(lead => touredLeadIds.has(lead.id) && (isWonLead(lead) || isLostLead(lead)))
  const touredWon = touredClosed.filter(isWonLead)
  const tourConversionRate = touredClosed.length ? Math.round((touredWon.length / touredClosed.length) * 100) : null

  const openPipelineValue = sumValue(openLeads)
  const projectedMrr = Math.round(
    openLeads.reduce((total, lead) => total + leadMonthlyValue(lead).amount * stageProbability(lead.status), 0),
  )
  const wonMrr = sumValue(wonLeads.filter(lead => !isEventLead(lead)))
  const estimatedValueCount = [...openLeads, ...wonLeads].filter(lead => leadMonthlyValue(lead).basis === 'estimate').length

  const draftProposals = proposals.filter(proposal => proposal.status === 'Draft')
  const sentProposals = proposals.filter(proposal => proposal.status === 'Sent')
  const outstandingProposals = sentProposals
  const outstandingProposalValue = outstandingProposals.reduce((total, proposal) => total + (Number(proposal.monthlyPrice) || 0), 0)

  const staleDeals = openLeads
    .filter(lead => lead.status !== 'New Inquiry' && !NURTURE_STAGES.includes(lead.status))
    .map(lead => ({ lead, idleDays: daysSinceActivity(lead, today) }))
    .filter(item => item.idleDays !== null && item.idleDays >= STALE_AFTER_DAYS)
    .sort((a, b) => b.idleDays - a.idleDays)

  const missingInfoDeals = openLeads.filter(lead => Array.isArray(lead.missingInfo) && lead.missingInfo.length > 0)

  const sourcePerformance = performanceRows(groupBy(leads, lead => lead.source))
  const locationPerformance = performanceRows(
    groupBy(leads, lead => leadLocationName(lead, locations) || 'No location set'),
  )

  const inventoryByType = [...groupBy(inventory, unit => unit.type).entries()]
    .map(([type, units]) => ({
      type,
      total: units.length,
      available: units.filter(unit => unit.status === 'Available').length,
      occupied: units.filter(unit => unit.status === 'Occupied').length,
      reserved: units.filter(unit => unit.status === 'Reserved').length,
      maintenance: units.filter(unit => unit.status === 'Maintenance').length,
    }))
    .sort((a, b) => a.type.localeCompare(b.type))

  let activityLast7Days = 0
  const activityByAction = new Map()
  for (const lead of leads) {
    for (const item of Array.isArray(lead.history) ? lead.history : []) {
      const age = daysBetween(item && item.date, today)
      if (age === null || age < 0 || age > 6) continue
      activityLast7Days += 1
      const action = (item.action || 'Activity').trim()
      activityByAction.set(action, (activityByAction.get(action) || 0) + 1)
    }
  }
  const eventLeads = leads.filter(isEventLead)
  const openEvents = eventLeads.filter(isOpenLead)
  const bookedEvents = eventLeads.filter(isWonLead)
  const sumQuotes = list => list.reduce((total, lead) => total + (leadEventValue(lead) || 0), 0)
  const events = {
    open: openEvents.length,
    booked: bookedEvents.length,
    lost: eventLeads.filter(isLostLead).length,
    openQuoteValue: sumQuotes(openEvents),
    bookedValue: sumQuotes(bookedEvents),
    unquoted: openEvents.filter(lead => leadEventValue(lead) === null).length,
  }

  const salesActivity = [...activityByAction.entries()]
    .map(([action, count]) => ({ action, count }))
    .sort((a, b) => b.count - a.count || a.action.localeCompare(b.action))

  return {
    today,
    counts: {
      leads: leads.length,
      open: openLeads.length,
      openMemberships: openMembershipLeads.length,
      won: wonLeads.length,
      lost: lostLeads.length,
      newInquiries: newInquiries.length,
      unansweredInquiries: unansweredInquiries.length,
      overdueTasks: overdueTasks.length,
      tasksDueToday: tasksDueToday.length,
      openTasks: openTasks.length,
      toursToday: toursToday.length,
      upcomingTours: upcomingTours.length,
      pastDueTours: pastDueTours.length,
      outstandingProposals: outstandingProposals.length,
      sentProposals: sentProposals.length,
      draftProposals: draftProposals.length,
      staleDeals: staleDeals.length,
    },
    revenue: {
      openPipelineValue,
      projectedMrr,
      wonMrr,
      outstandingProposalValue,
      estimatedValueCount,
    },
    tourConversionRate,
    tourConversionSample: touredClosed.length,
    lists: {
      newInquiries,
      unansweredInquiries,
      overdueTasks,
      tasksDueToday,
      toursToday,
      upcomingTours,
      pastDueTours,
      outstandingProposals,
      staleDeals,
      missingInfoDeals,
    },
    sourcePerformance,
    locationPerformance,
    inventoryByType,
    events,
    activityLast7Days,
    salesActivity,
  }
}

export const LEAD_SORTS = [
  { id: 'recent', label: 'Latest activity' },
  { id: 'oldest', label: 'Longest idle' },
  { id: 'value', label: 'Value, high to low' },
  { id: 'name', label: 'Name, A to Z' },
  { id: 'stage', label: 'Pipeline stage' },
]

export function filterAndSortLeads(leads, options = {}, context = {}) {
  const { query = '', stage = 'all', source = 'all', interest = 'all', sort = 'recent' } = options
  const { stageOrder = [], locations = [] } = context
  const needle = query.trim().toLowerCase()

  const filtered = leads.filter(lead => {
    if (stage === 'open' && !isOpenLead(lead)) return false
    if (stage === 'won' && !isWonLead(lead)) return false
    if (stage === 'events' && !isEventLead(lead)) return false
    if (stage === 'memberships' && isEventLead(lead)) return false
    if (stage === 'lost' && !isLostLead(lead)) return false
    if (!['all', 'open', 'won', 'lost', 'events', 'memberships'].includes(stage) && lead.status !== stage) return false
    if (source !== 'all' && (lead.source || 'Unknown') !== source) return false
    if (interest !== 'all' && lead.interest !== interest) return false
    if (!needle) return true
    const haystack = [
      lead.name,
      lead.company,
      lead.email,
      lead.phone,
      lead.source,
      lead.interest,
      lead.status,
      leadLocationName(lead, locations),
      customValue(lead, 'owner'),
      customValue(lead, 'brokerReferral'),
    ]
      .join(' ')
      .toLowerCase()
    return haystack.includes(needle)
  })

  const byName = (a, b) => String(a.name || '').localeCompare(String(b.name || ''))
  const sorted = [...filtered]
  if (sort === 'name') {
    sorted.sort(byName)
  } else if (sort === 'value') {
    const sortValue = lead => (isEventLead(lead) ? leadEventValue(lead) || 0 : leadMonthlyValue(lead).amount)
    sorted.sort((a, b) => sortValue(b) - sortValue(a) || byName(a, b))
  } else if (sort === 'stage') {
    const rank = lead => {
      const index = stageOrder.indexOf(lead.status)
      return index === -1 ? stageOrder.length : index
    }
    sorted.sort((a, b) => rank(a) - rank(b) || byName(a, b))
  } else {
    const dates = new Map(filtered.map(lead => [lead, lastActivityDate(lead) || '']))
    const key = lead => dates.get(lead)
    sorted.sort((a, b) => (sort === 'oldest' ? key(a).localeCompare(key(b)) : key(b).localeCompare(key(a))) || byName(a, b))
  }
  return sorted
}

export function formatMoney(amount) {
  return `$${Math.round(Number(amount) || 0).toLocaleString('en-US')}`
}

export function formatShortDate(value) {
  const iso = toDateOnly(value)
  if (!iso) return ''
  const [year, month, day] = splitDate(iso)
  return new Date(year, month, day).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
}

export function relativeDay(value, today = todayIso()) {
  const days = daysBetween(today, value)
  if (days === null) return ''
  if (days === 0) return 'Today'
  if (days === 1) return 'Tomorrow'
  if (days === -1) return 'Yesterday'
  if (days < 0) return `${Math.abs(days)}d ago`
  return `In ${days}d`
}
