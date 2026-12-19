import type { CrmTask, InventoryUnit, Lead, Location, ProposalQuote, Tour } from './types'

export const EVENT_STAGES: string[]
export const WON_STAGES: string[]
export const LOST_STAGES: string[]
export const NURTURE_STAGES: string[]
export const TOUR_STAGES: string[]
export const DEMO_TODAY: string
export const DEFAULT_MONTHLY_PRICE: Record<string, number>
export const DEFAULT_MONTHLY_PRICE_OTHER: number
export const STALE_AFTER_DAYS: number

export function todayIso(now?: Date): string
export function toDateOnly(value: unknown): string | null
export function daysBetween(fromDate: unknown, toDate: unknown): number | null
export function isWonLead(lead: Lead): boolean
export function isLostLead(lead: Lead): boolean
export function isOpenLead(lead: Lead): boolean
export function stageProbability(status: string): number

export interface LeadValue {
  amount: number
  basis: 'budget' | 'estimate' | 'event'
}
export function leadMonthlyValue(lead: Lead): LeadValue
export function isEventLead(lead: Lead): boolean
export function leadEventValue(lead: Lead): number | null
export function firstActivityDate(lead: Lead): string | null
export function lastActivityDate(lead: Lead): string | null
export function leadAgeDays(lead: Lead, today: string): number | null
export function daysSinceActivity(lead: Lead, today: string): number | null

export interface NextAction {
  kind: 'task' | 'tour' | 'suggested' | 'none'
  label: string
  due: string | null
  overdue: boolean
}
export function nextActionForLead(lead: Lead, tasks?: CrmTask[], tours?: Tour[], today?: string): NextAction
export function leadLocationName(lead: Lead, locations?: Location[]): string
export function leadFieldValue(lead: Lead, key: string): string

export interface PerformanceRow {
  label: string
  total: number
  open: number
  won: number
  lost: number
  winRate: number | null
  openValue: number
}

export interface InventoryTypeRow {
  type: string
  total: number
  available: number
  occupied: number
  reserved: number
  maintenance: number
}

export interface DashboardSummary {
  today: string
  counts: {
    leads: number
    open: number
    openMemberships: number
    won: number
    lost: number
    newInquiries: number
    unansweredInquiries: number
    overdueTasks: number
    tasksDueToday: number
    openTasks: number
    toursToday: number
    upcomingTours: number
    pastDueTours: number
    outstandingProposals: number
    sentProposals: number
    draftProposals: number
    staleDeals: number
  }
  revenue: {
    openPipelineValue: number
    projectedMrr: number
    wonMrr: number
    outstandingProposalValue: number
    estimatedValueCount: number
  }
  tourConversionRate: number | null
  tourConversionSample: number
  lists: {
    newInquiries: Lead[]
    unansweredInquiries: Lead[]
    overdueTasks: CrmTask[]
    tasksDueToday: CrmTask[]
    toursToday: Tour[]
    upcomingTours: Tour[]
    pastDueTours: Tour[]
    outstandingProposals: ProposalQuote[]
    staleDeals: Array<{ lead: Lead; idleDays: number }>
    missingInfoDeals: Lead[]
  }
  sourcePerformance: PerformanceRow[]
  locationPerformance: PerformanceRow[]
  inventoryByType: InventoryTypeRow[]
  events: {
    open: number
    booked: number
    lost: number
    openQuoteValue: number
    bookedValue: number
    unquoted: number
  }
  activityLast7Days: number
  salesActivity: Array<{ action: string; count: number }>
}

export function buildDashboardSummary(input?: {
  leads?: Lead[]
  tours?: Tour[]
  tasks?: CrmTask[]
  proposals?: ProposalQuote[]
  inventory?: InventoryUnit[]
  locations?: Location[]
  today?: string
}): DashboardSummary

export const LEAD_SORTS: Array<{ id: string; label: string }>
export interface LeadFilterOptions {
  query?: string
  stage?: string
  source?: string
  interest?: string
  sort?: string
}
export function filterAndSortLeads(
  leads: Lead[],
  options?: LeadFilterOptions,
  context?: { stageOrder?: string[]; locations?: Location[] },
): Lead[]

export function formatMoney(amount: number): string
export function formatShortDate(value: unknown): string
export function relativeDay(value: unknown, today?: string): string

export function hasReply(lead: Lead): boolean
