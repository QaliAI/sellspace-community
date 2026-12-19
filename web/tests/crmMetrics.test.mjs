import test from 'node:test'
import assert from 'node:assert/strict'
import {
  buildDashboardSummary,
  daysBetween,
  filterAndSortLeads,
  leadMonthlyValue,
  nextActionForLead,
  toDateOnly,
} from '../src/crm/metrics.js'

const TODAY = '2026-05-29'

function lead(overrides = {}) {
  return {
    id: 'l1',
    name: 'Ada Stone',
    company: 'Stoneworks',
    email: 'ada@example.test',
    phone: '',
    source: 'Website',
    interest: 'Private Office',
    teamSize: 4,
    startDate: '2026-07-01',
    status: 'Qualified',
    urgencyScore: 0,
    intentScore: 0,
    summary: '',
    missingInfo: [],
    history: [{ date: '2026-05-20', action: 'Inquiry Captured', note: '' }],
    ...overrides,
  }
}

test('dates: ISO, datetime and locale strings normalise to a date', () => {
  assert.equal(toDateOnly('2026-05-29T14:00'), '2026-05-29')
  assert.equal(toDateOnly('5/29/2026'), '2026-05-29')
  assert.equal(toDateOnly('not a date'), null)
  assert.equal(daysBetween('2026-05-20', '2026-05-29'), 9)
})

test('value: a recorded budget wins over the list-price estimate', () => {
  assert.deepEqual(leadMonthlyValue(lead()), { amount: 7200, basis: 'estimate' })
  assert.deepEqual(leadMonthlyValue(lead({ customFields: { budget: '$6,800 / mo' } })), { amount: 6800, basis: 'budget' })
})

test('next action: a stored task beats a tour, which beats a suggestion', () => {
  const subject = lead()
  const tasks = [{ id: 't1', leadId: 'l1', title: 'Call about parking', completed: false, dueDate: '2026-05-27', category: 'Call' }]
  const tours = [{ id: 'tr1', leadId: 'l1', leadName: 'Ada', company: '', scheduledAt: '2026-06-02T10:00', status: 'Confirmed', type: 'In-Person' }]

  const fromTask = nextActionForLead(subject, tasks, tours, TODAY)
  assert.equal(fromTask.kind, 'task')
  assert.equal(fromTask.overdue, true)

  const fromTour = nextActionForLead(subject, [], tours, TODAY)
  assert.equal(fromTour.kind, 'tour')
  assert.equal(fromTour.overdue, false)

  const suggested = nextActionForLead(subject, [], [], TODAY)
  assert.equal(suggested.kind, 'suggested')
  assert.equal(suggested.label, 'Schedule a tour')

  assert.equal(nextActionForLead(lead({ status: 'Lost' }), [], [], TODAY).kind, 'none')
})

test('dashboard: an empty workspace reports zeros and no invented rates', () => {
  const summary = buildDashboardSummary({ today: TODAY })
  assert.equal(summary.counts.leads, 0)
  assert.equal(summary.revenue.projectedMrr, 0)
  assert.equal(summary.revenue.wonMrr, 0)
  assert.equal(summary.tourConversionRate, null)
  assert.deepEqual(summary.sourcePerformance, [])
  assert.deepEqual(summary.inventoryByType, [])
})

test('dashboard: counts, projected and won revenue come from stored records only', () => {
  const leads = [
    lead({ id: 'new', status: 'New Inquiry', interest: 'Virtual Office', teamSize: 1, history: [{ date: TODAY, action: 'Inquiry Captured', note: '' }] }),
    lead({ id: 'answered', status: 'New Inquiry', interest: 'Virtual Office', teamSize: 1, history: [{ date: '2026-05-28', action: 'Inquiry Captured', note: '' }, { date: TODAY, action: 'Reply confirmed', note: 'Called back' }] }),
    lead({ id: 'stale', status: 'Tour Completed', customFields: { budget: '2000' }, history: [{ date: '2026-05-01', action: 'Tour Completed', note: '' }] }),
    lead({ id: 'won', status: 'Won - Active Member', interest: 'Dedicated Desk', teamSize: 1, source: 'Broker' }),
    lead({ id: 'lost', status: 'Lost', source: 'Broker' }),
  ]
  const tours = [
    { id: 'a', leadId: 'won', leadName: '', company: '', scheduledAt: '2026-05-10T10:00', status: 'Completed', type: 'In-Person' },
    { id: 'b', leadId: 'lost', leadName: '', company: '', scheduledAt: '2026-05-11T10:00', status: 'Completed', type: 'In-Person' },
    { id: 'c', leadId: 'new', leadName: '', company: '', scheduledAt: `${TODAY}T15:00`, status: 'Confirmed', type: 'In-Person' },
    { id: 'd', leadId: 'stale', leadName: '', company: '', scheduledAt: '2026-06-02T15:00', status: 'Scheduled', type: 'Virtual' },
    { id: 'e', leadId: 'stale', leadName: '', company: '', scheduledAt: '2026-05-20T15:00', status: 'Scheduled', type: 'Virtual' },
  ]
  const tasks = [
    { id: 't1', leadId: 'stale', title: 'Send proposal', completed: false, dueDate: '2026-05-25', category: 'Proposal' },
    { id: 't2', leadId: 'new', title: 'Reply', completed: false, dueDate: TODAY, category: 'Email' },
    { id: 't3', leadId: 'new', title: 'Old', completed: true, dueDate: '2026-05-01', category: 'Email' },
  ]
  const proposals = [
    { id: 'p1', leadId: 'stale', monthlyPrice: 2000, status: 'Sent' },
    { id: 'p2', leadId: 'new', monthlyPrice: 99, status: 'Accepted' },
  ]
  const inventory = [
    { id: 'i1', name: 'Office 1', type: 'Private Office', capacity: 4, status: 'Available', monthlyPrice: 1800 },
    { id: 'i2', name: 'Office 2', type: 'Private Office', capacity: 4, status: 'Occupied', monthlyPrice: 1800 },
  ]

  const summary = buildDashboardSummary({ leads, tours, tasks, proposals, inventory, today: TODAY })

  assert.equal(summary.counts.newInquiries, 2)
  assert.equal(summary.counts.unansweredInquiries, 1)
  assert.equal(summary.counts.overdueTasks, 1)
  assert.equal(summary.counts.tasksDueToday, 1)
  assert.equal(summary.counts.toursToday, 1)
  assert.equal(summary.counts.upcomingTours, 1)
  assert.equal(summary.counts.pastDueTours, 1)
  assert.equal(summary.counts.outstandingProposals, 1)
  assert.equal(summary.counts.staleDeals, 1)
  assert.equal(summary.lists.staleDeals[0].idleDays, 28)

  // Tour conversion: one toured deal won, one lost.
  assert.equal(summary.tourConversionRate, 50)
  assert.equal(summary.tourConversionSample, 2)

  // Open pipeline excludes won and lost; projected is stage weighted.
  assert.equal(summary.revenue.openPipelineValue, 99 + 99 + 2000)
  assert.equal(summary.revenue.projectedMrr, Math.round(99 * 0.1 + 99 * 0.1 + 2000 * 0.75))
  assert.equal(summary.revenue.wonMrr, 399)
  assert.equal(summary.revenue.outstandingProposalValue, 2000)

  const broker = summary.sourcePerformance.find(row => row.label === 'Broker')
  assert.deepEqual({ total: broker.total, won: broker.won, lost: broker.lost, winRate: broker.winRate }, { total: 2, won: 1, lost: 1, winRate: 50 })
  const website = summary.sourcePerformance.find(row => row.label === 'Website')
  assert.equal(website.winRate, null, 'no closed deals means no win rate, not 0%')

  assert.deepEqual(summary.inventoryByType, [
    { type: 'Private Office', total: 2, available: 1, occupied: 1, reserved: 0, maintenance: 0 },
  ])
})

test('lead list: search, stage, source filters and sorting', () => {
  const leads = [
    lead({ id: 'a', name: 'Zed', company: 'Acme', status: 'New Inquiry', source: 'Website', history: [{ date: '2026-05-01', action: 'x', note: '' }] }),
    lead({ id: 'b', name: 'Amy', company: 'Birch', status: 'Lost', source: 'Broker', history: [{ date: '2026-05-20', action: 'x', note: '' }] }),
    lead({ id: 'c', name: 'Moe', company: 'Cedar', status: 'Tour Scheduled', source: 'Website', customFields: { budget: '9000', owner: 'Priya' }, history: [{ date: '2026-05-10', action: 'x', note: '' }] }),
  ]
  const ids = (options) => filterAndSortLeads(leads, options, { stageOrder: ['New Inquiry', 'Tour Scheduled', 'Lost'] }).map(item => item.id)

  assert.deepEqual(ids({}), ['b', 'c', 'a'], 'default sort is latest activity first')
  assert.deepEqual(ids({ sort: 'oldest' }), ['a', 'c', 'b'])
  assert.deepEqual(ids({ sort: 'name' }), ['b', 'c', 'a'])
  assert.deepEqual(ids({ sort: 'value' }), ['c', 'b', 'a'], 'equal values fall back to name order')
  assert.deepEqual(ids({ sort: 'stage' }), ['a', 'c', 'b'])
  assert.deepEqual(ids({ stage: 'open' }), ['c', 'a'])
  assert.deepEqual(ids({ stage: 'lost' }), ['b'])
  assert.deepEqual(ids({ stage: 'Tour Scheduled' }), ['c'])
  assert.deepEqual(ids({ source: 'Broker' }), ['b'])
  assert.deepEqual(ids({ query: 'cedar' }), ['c'])
  assert.deepEqual(ids({ query: 'priya' }), ['c'], 'search covers the assigned owner')
  assert.deepEqual(ids({ query: 'nobody' }), [])
})

test('event bookings: one-off quotes stay out of MRR and count in their own summary', async () => {
  const { leadEventValue, isEventLead } = await import('../src/crm/metrics.js')
  const membership = lead({ id: 'm', status: 'Qualified', customFields: { budget: '2000' } })
  const quoted = lead({ id: 'q', status: 'Quote Sent', interest: 'Meeting Room', customFields: { budget: '$1,450' } })
  const unquoted = lead({ id: 'u', status: 'Quote Requested', interest: 'Event Space' })
  const booked = lead({ id: 'b', status: 'Booked', interest: 'Event Space', customFields: { budget: '3200' } })
  const lostEvent = lead({ id: 'l', status: 'Event Lost', interest: 'Meeting Room' })

  assert.equal(isEventLead(quoted), true)
  assert.equal(isEventLead(membership), false)
  assert.deepEqual(leadMonthlyValue(quoted), { amount: 0, basis: 'event' })
  assert.equal(leadEventValue(quoted), 1450)
  assert.equal(leadEventValue(unquoted), null, 'no list price is guessed for events')
  assert.equal(leadEventValue(membership), null)

  const summary = buildDashboardSummary({ leads: [membership, quoted, unquoted, booked, lostEvent], today: TODAY })
  assert.equal(summary.revenue.openPipelineValue, 2000, 'event quotes are not monthly revenue')
  assert.equal(summary.revenue.projectedMrr, Math.round(2000 * 0.25))
  assert.equal(summary.revenue.wonMrr, 0)
  assert.equal(summary.counts.openMemberships, 1)
  assert.deepEqual(summary.events, { open: 2, booked: 1, lost: 1, openQuoteValue: 1450, bookedValue: 3200, unquoted: 1 })

  const ids = options => filterAndSortLeads([membership, quoted, unquoted, booked, lostEvent], options).map(item => item.id).sort()
  assert.deepEqual(ids({ stage: 'events' }), ['b', 'l', 'q', 'u'])
  assert.deepEqual(ids({ stage: 'memberships' }), ['m'])
  assert.deepEqual(ids({ stage: 'won' }), ['b'])
  assert.deepEqual(ids({ stage: 'lost' }), ['l'])
})
