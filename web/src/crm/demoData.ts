import type {
  Location,
  InventoryUnit,
  Lead,
  Tour,
  Broker,
  Automation,
  CrmTask,
  OccupancyBrief,
  ProspectSignal,
  OccupancyRecommendation,
  IntegrationConnection,
  IntegrationSyncLog
} from './types'

export const defaultLocations: Location[] = [
  {
    id: 'loc-sellspace-ne',
    name: 'SellSpace Minneapolis Northeast',
    market: 'Minneapolis, MN',
    address: '1351 Northeast 2nd Street, Minneapolis, MN 55413',
    capacity: '90 desks, 15 offices',
    pricing: '$350-$3000/mo',
    platform: 'OfficeRnD',
    goals: ['Fill historic private suites', 'Boost corporate day passes', 'Promote event loft rentals'],
    faqs: ['Wifi password is: SellSpaceMemberNE2026', 'Access via Kisi App & Lobby desk', 'Mail collected daily at 3 PM'],
  },
  {
    id: 'loc-sellspace-dt',
    name: 'SellSpace Minneapolis Downtown',
    market: 'Minneapolis, MN',
    address: '400 S 4th St #401, Minneapolis, MN 55415',
    capacity: '80 desks, 12 offices',
    pricing: '$400-$3500/mo',
    platform: 'Nexudus',
    goals: ['Close corporate satellite deals', 'Increase meeting room volume', 'Accelerate speed-to-lead response'],
    faqs: ['Wifi password is: SellSpaceDowntown2026', 'Receptionist desk handles visitor check-in', 'Underground parking validations available'],
  },
]

export const defaultInventory: InventoryUnit[] = [
  { id: 'inv-1', name: 'Private Office 101 (The Vault)', type: 'Private Office', capacity: 4, status: 'Available', monthlyPrice: 1800 },
  { id: 'inv-2', name: 'Private Office 102 (The Loft)', type: 'Private Office', capacity: 6, status: 'Occupied', monthlyPrice: 2500 },
  { id: 'inv-3', name: 'Private Office 103 (The Den)', type: 'Private Office', capacity: 2, status: 'Reserved', monthlyPrice: 1100 },
  { id: 'inv-4', name: 'Executive Suite 201', type: 'Private Office', capacity: 8, status: 'Occupied', monthlyPrice: 3400 },
  { id: 'inv-5', name: 'Dedicated Desk N01', type: 'Dedicated Desk', capacity: 1, status: 'Available', monthlyPrice: 399 },
  { id: 'inv-6', name: 'Dedicated Desk N02', type: 'Dedicated Desk', capacity: 1, status: 'Occupied', monthlyPrice: 399 },
  { id: 'inv-7', name: 'Northeast Boardroom', type: 'Meeting Room', capacity: 10, status: 'Available', monthlyPrice: 60 },
  { id: 'inv-8', name: 'The Historic Brewhouse Lounge', type: 'Event Space', capacity: 50, status: 'Available', monthlyPrice: 250 },
]

export const defaultLeads: Lead[] = [
  {
    id: 'lead-1',
    name: 'Sarah Jenkins',
    company: 'Minneapolis Tech Solutions',
    email: 'sarah@minneapolistech.io',
    phone: '612-555-0192',
    source: 'Google Ads',
    interest: 'Private Office',
    teamSize: 4,
    startDate: '2026-06-15',
    locationId: 'loc-sellspace-ne',
    customFields: { budget: '6800', contractTerm: '12 months', owner: 'Dana Whitfield' },
    status: 'Qualified',
    urgencyScore: 85,
    intentScore: 90,
    summary: 'Growing Twin Cities software agency seeking historic private office space for 4 people starting in June.',
    missingInfo: [],
    history: [
      { date: '2026-05-28', action: 'Inquiry Captured', note: 'Form submission from Google Ads landing page.' },
      { date: '2026-05-28', action: 'Reply Draft Prepared', note: 'Reply template prepared from the inquiry. A person reviews and sends it.' },
    ],
  },
  {
    id: 'lead-2',
    name: 'Elena Morales',
    company: 'Cedar Ridge Advisory',
    email: 'elena@cedarridgeadvisory.com',
    phone: '612-555-9281',
    source: 'Referral',
    interest: 'Virtual Office',
    teamSize: 1,
    startDate: '2026-06-01',
    locationId: 'loc-sellspace-ne',
    customFields: { brokerReferral: 'Existing member referral' },
    status: 'New Inquiry',
    urgencyScore: 45,
    intentScore: 60,
    summary: 'Needs a professional business mailing address at the Northeast location with weekly mail scanning.',
    missingInfo: ['Preferred mail scanning frequency'],
    history: [
      { date: '2026-05-29', action: 'Inquiry Captured', note: 'Inbound local Minneapolis referral form.' },
    ],
  },
  {
    id: 'lead-3',
    name: 'Marcus Holloway',
    company: 'Northstar Architectural',
    email: 'marcus@northstararch.com',
    phone: '612-555-8321',
    source: 'Google Search',
    interest: 'Private Office',
    teamSize: 6,
    startDate: '2026-07-01',
    locationId: 'loc-sellspace-ne',
    customFields: { owner: 'Dana Whitfield' },
    status: 'Tour Scheduled',
    urgencyScore: 95,
    intentScore: 75,
    summary: 'Regional studio lead looking to relocate a 6-person architecture team into a serviced private suite.',
    missingInfo: ['Final budget approval details'],
    history: [
      { date: '2026-05-27', action: 'Inquiry Captured', note: 'Organic search inquiry for NE Minneapolis coworking.' },
      { date: '2026-05-28', action: 'Tour Booked', note: 'In-person tour booked at Minneapolis NE for 2026-05-30 at 2:00 PM.' },
    ],
  },
  {
    id: 'lead-4',
    name: 'Daniel Okafor',
    company: 'Lakeside Ventures',
    email: 'daniel@lakesidevc.com',
    phone: '612-555-1109',
    source: 'Broker',
    interest: 'Dedicated Desk',
    teamSize: 1,
    startDate: '2026-05-01',
    locationId: 'loc-sellspace-dt',
    customFields: { budget: '399', contractTerm: '12 months', brokerReferral: 'Colliers Minneapolis', owner: 'Dana Whitfield' },
    status: 'Won - Active Member',
    urgencyScore: 100,
    intentScore: 100,
    summary: 'Seeking quiet dedicated desk setup at SellSpace Downtown with underground parking.',
    missingInfo: [],
    history: [
      { date: '2026-04-20', action: 'Inquiry Staged', note: 'Broker referral via Colliers Minneapolis.' },
      { date: '2026-04-22', action: 'Tour Completed', note: 'Toured dedicated desk floor and member lounge.' },
      { date: '2026-04-25', action: 'Agreement Won', note: 'Signed 12-month dedicated desk contract.' },
    ],
  },
  {
    id: 'lead-5',
    name: 'Priya Raman',
    company: 'Lakeshore Health Partners',
    email: 'priya@lakeshorehealth.example',
    phone: '612-555-0147',
    source: 'Website',
    interest: 'Meeting Room',
    teamSize: 12,
    startDate: '2026-06-18',
    locationId: 'loc-sellspace-ne',
    customFields: { budget: '1450', owner: 'Dana Whitfield' },
    status: 'Quote Sent',
    urgencyScore: 70,
    intentScore: 65,
    summary: 'Quarterly board meeting for 12 with AV and lunch. Sample data.',
    missingInfo: ['Catering headcount'],
    history: [
      { date: '2026-05-26', action: 'Inquiry Captured', note: 'Meeting room request from the website form.' },
      { date: '2026-05-27', action: 'Quote Sent', note: 'Full-day boardroom with AV, $1,450.' },
    ],
  },
  {
    id: 'lead-6',
    name: 'Tomas Rivera',
    company: 'Northloop Founders Meetup',
    email: 'tomas@northloopfounders.example',
    phone: '612-555-0173',
    source: 'Referral',
    interest: 'Event Space',
    teamSize: 60,
    startDate: '2026-06-11',
    locationId: 'loc-sellspace-ne',
    customFields: { budget: '3200' },
    status: 'Booked',
    urgencyScore: 50,
    intentScore: 90,
    summary: 'Evening founder meetup for 60 in the event loft. Sample data.',
    missingInfo: [],
    history: [
      { date: '2026-05-18', action: 'Inquiry Captured', note: 'Event space referral from a member.' },
      { date: '2026-05-24', action: 'Event Booked', note: 'Deposit received outside SellSpace.' },
    ],
  },
]

export const defaultTours: Tour[] = [
  {
    id: 'tour-1',
    leadId: 'lead-3',
    leadName: 'Marcus Holloway',
    company: 'Northstar Architectural',
    scheduledAt: '2026-05-30T14:00',
    status: 'Confirmed',
    type: 'In-Person',
  },
  {
    id: 'tour-2',
    leadId: 'lead-1',
    leadName: 'Sarah Jenkins',
    company: 'Minneapolis Tech Solutions',
    scheduledAt: '2026-05-28T11:00',
    status: 'Completed',
    type: 'In-Person',
    objections: ['Price is slightly over budget'],
    unitsShown: ['Private Office 101 (The Vault)', 'Private Office 103 (The Den)'],
    proposals: ['Good: Office 103 ($1100/mo)', 'Best: Office 101 with free day-passes ($1800/mo)'],
  },
]

export const defaultBrokers: Broker[] = [
  { id: 'brk-1', name: 'Colliers International', company: 'Colliers', email: 'james.vance@colliers.com', referrals: 8, closedRevenue: 28000, commissionRate: 10, lastContact: '2026-05-15' },
  { id: 'brk-2', name: 'JLL', company: 'Jones Lang LaSalle', email: 'amanda.mercer@jll.com', referrals: 12, closedRevenue: 45000, commissionRate: 10, lastContact: '2026-05-20' },
]

export const defaultAutomations: Automation[] = [
  { id: 'aut-1', name: 'Speed-to-Lead Response', trigger: 'Inbound Lead (All Types)', actions: ['Send Instant SMS', 'Send Calendar Booking Link', 'Notify Staff on Slack'], status: 'Active', runsCount: 42 },
  { id: 'aut-2', name: 'Tour Reminder & Prep', trigger: 'Tour Scheduled', actions: ['Send parking & directions morning-of', 'Remind CM to stage Office 301'], status: 'Active', runsCount: 28 },
  { id: 'aut-3', name: 'Post-Tour Outcome Follow-up', trigger: 'Tour Completed', actions: ['Proposal draft template', 'Create follow-up task (Day 1, 3, 7)'], status: 'Active', runsCount: 15 },
  { id: 'aut-4', name: 'Virtual Office Downgrade Rescue', trigger: 'Notice of Cancellation Received', actions: ['Suggest Virtual Office address retention continuity plan'], status: 'Paused', runsCount: 6 },
]

export const defaultTasks: CrmTask[] = [
  { id: 'task-1', leadId: 'lead-3', title: 'Objections follow-up Call: Private Office 303 pricing details', completed: false, dueDate: '2026-05-30', category: 'Call', locationId: 'loc-sellspace-ne' },
  { id: 'task-2', leadId: 'lead-2', title: 'Pre-Tour logistics Email: Confirm parking and workspace access', completed: false, dueDate: '2026-05-30', category: 'Email', locationId: 'loc-sellspace-ne' },
  { id: 'task-3', leadId: 'lead-1', title: 'Create 3-Tier Multi-Option Proposal: Good/Better/Best private suites', completed: false, dueDate: '2026-06-01', category: 'Proposal', locationId: 'loc-sellspace-dt' }
]

export const defaultBriefs: OccupancyBrief[] = [
  {
    id: 'brief-1',
    locationId: 'loc-sellspace-ne',
    date: '2026-05-30',
    summary: 'Synthetic example brief. Nothing here was found by a live search. It shows how a daily brief reads: 12 sample opportunities within 10 miles, three strong private office prospects, four virtual office candidates, and two companies that visited a pricing page more than once.',
    priorityScore: 92,
    generatedBy: 'Synthetic example (no AI model)'
  }
]

export const defaultSignals: ProspectSignal[] = [
  {
    id: 'sig-1',
    companyName: 'Apex Capital Ventures',
    domain: 'apexventures.com',
    industry: 'Financial Services',
    location: '2.1 miles from Northeast',
    distanceMiles: 2.1,
    employeeEstimate: 14,
    signalType: 'website visitor',
    signalSource: 'Synthetic example (no visitor tracker connected)',
    signalDescription: '3 separate team members visited the Private Office pricing page 4 times in the past 24 hours. High intent signal.',
    confidenceScore: 95,
    coworkingFitScore: 98,
    recommendedProduct: 'private office',
    recommendedAction: 'Draft personalized Private Office 101 pitch & parking inclusion concession.',
    enrichmentStatus: 'Enriched',
    createdAt: '2026-05-30T08:30:00Z'
  },
  {
    id: 'sig-2',
    companyName: 'Rivera Creative Agency',
    domain: 'riveracreative.co',
    industry: 'Marketing Agencies',
    location: '4.8 miles from Northeast',
    distanceMiles: 4.8,
    employeeEstimate: 6,
    signalType: 'hiring growth',
    signalSource: 'Apollo',
    signalDescription: 'Just posted 2 new local job listings for senior creative associates in Minneapolis. Team expansion indicator.',
    confidenceScore: 88,
    coworkingFitScore: 90,
    recommendedProduct: 'dedicated desk',
    recommendedAction: 'Send Dedicated Desk bundle discount for remote-first creative agencies.',
    enrichmentStatus: 'Enriched',
    createdAt: '2026-05-30T09:15:00Z'
  },
  {
    id: 'sig-3',
    companyName: 'Minneapolis Legal Partners',
    domain: 'minneapolislegal.com',
    industry: 'Legal',
    location: '1.2 miles from Downtown',
    distanceMiles: 1.2,
    employeeEstimate: 8,
    signalType: 'new business filing',
    signalSource: 'Secretary of State Registry',
    signalDescription: 'Registered as a new active professional corporation. High-fit professional services segment.',
    confidenceScore: 92,
    coworkingFitScore: 94,
    recommendedProduct: 'virtual office',
    recommendedAction: 'Draft cold email presenting professional business address and boardroom credit packages.',
    enrichmentStatus: 'Enriched',
    createdAt: '2026-05-29T16:45:00Z'
  },
  {
    id: 'sig-4',
    companyName: 'Sovereign Tech Labs',
    domain: 'sovereignlabs.io',
    industry: 'Startups',
    location: '8.4 miles from Northeast',
    distanceMiles: 8.4,
    employeeEstimate: 22,
    signalType: 'funding announcement',
    signalSource: 'Local Business Journal',
    signalDescription: 'Announced a $1.5M Seed Round to expand local engineering presence. Well-funded expansion risk/opportunity.',
    confidenceScore: 85,
    coworkingFitScore: 85,
    recommendedProduct: 'coworking membership',
    recommendedAction: 'Draft broker referral pitch outlining multi-desk workspace layouts.',
    enrichmentStatus: 'Enriched',
    createdAt: '2026-05-29T11:00:00Z'
  }
]

export const defaultRecommendations: OccupancyRecommendation[] = [
  {
    id: 'rec-1',
    locationId: 'loc-sellspace-ne',
    recommendationType: 'fill_vacancy',
    title: 'Match Private Office 101 with Apex Capital Ventures',
    description: 'Private Office 101 (The Vault) has been vacant for 14 days. Apex Capital (14 employees) has visited your office pricing sheet 4 times today.',
    reasoning: 'Proximity (2.1 mi), high team fit, and high intent matching available 4-desk premium private suite.',
    priority: 'High',
    relatedInventoryId: 'inv-1',
    relatedProspectSignalId: 'sig-1',
    status: 'Active'
  },
  {
    id: 'rec-2',
    locationId: 'loc-sellspace-ne',
    recommendationType: 'virtual_office_surge',
    title: 'Promote Business Address Packages to Minneapolis Legal Partners',
    description: 'Minneapolis Legal Partners just registered a local filing within 1.2 miles of Downtown.',
    reasoning: 'Attorneys have high regulatory compliance needs for a professional commercial address instead of residential. Direct virtual office fit.',
    priority: 'High',
    relatedProspectSignalId: 'sig-3',
    status: 'Active'
  }
]

export const defaultConnections: IntegrationConnection[] = [
  { id: 'conn-1', provider: 'RB2B', status: 'Connected', lastSyncAt: '2026-05-30T10:00:00Z' },
  { id: 'conn-2', provider: 'Warmly', status: 'Disconnected' },
  { id: 'conn-3', provider: 'Clearbit Reveal', status: 'Connected', lastSyncAt: '2026-05-30T10:00:00Z' },
  { id: 'conn-4', provider: 'Apollo', status: 'Connected', lastSyncAt: '2026-05-30T10:00:00Z' },
  { id: 'conn-5', provider: 'Clay', status: 'Disconnected' },
  { id: 'conn-6', provider: 'Local Business Registries', status: 'Connected', lastSyncAt: '2026-05-30T10:00:00Z' }
]

export const defaultSyncLogs: IntegrationSyncLog[] = [
  { id: 'log-1', provider: 'RB2B', status: 'Success', recordsProcessed: 42, startedAt: '2026-05-30T10:00:00Z', completedAt: '2026-05-30T10:00:04Z' },
  { id: 'log-2', provider: 'Apollo', status: 'Success', recordsProcessed: 18, startedAt: '2026-05-30T09:30:00Z', completedAt: '2026-05-30T09:30:12Z' },
  { id: 'log-3', provider: 'Local Business Registries', status: 'Success', recordsProcessed: 5, startedAt: '2026-05-30T08:00:00Z', completedAt: '2026-05-30T08:00:08Z' }
]
