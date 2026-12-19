// Core TypeScript Interfaces
export interface Location {
  id: string
  name: string
  market: string
  address: string
  capacity: string
  pricing: string
  platform: string
  goals: string[]
  faqs: string[]
  [key: string]: string | string[] | undefined
}

export interface InventoryUnit {
  locationId?: string
  id: string
  name: string
  type: 'Private Office' | 'Dedicated Desk' | 'Hot Desk' | 'Meeting Room' | 'Event Space' | 'Virtual Office'
  capacity: number
  status: 'Available' | 'Occupied' | 'Reserved' | 'Maintenance'
  monthlyPrice: number
}

export interface Lead {
  id: string
  name: string
  company: string
  email: string
  phone: string
  source: string
  interest: string
  teamSize: number
  startDate: string
  status: string // matches pipeline stages
  urgencyScore: number
  intentScore: number
  summary: string
  missingInfo: string[]
  history: Array<{ date: string; action: string; note: string }>
  customFields?: Record<string, any>
  [key: string]: string | number | boolean | string[] | Array<{ date: string; action: string; note: string }> | Record<string, any> | undefined
}

export interface Tour {
  id: string
  leadId: string
  leadName: string
  company: string
  scheduledAt: string
  status: 'Scheduled' | 'Confirmed' | 'Completed' | 'No-Show' | 'Canceled'
  type: 'In-Person' | 'Virtual' | 'Phone'
  objections?: string[]
  unitsShown?: string[]
  proposals?: string[]
}

export interface Broker {
  id: string
  name: string
  company: string
  email: string
  phone?: string
  referrals: number
  closedRevenue: number
  commissionRate: number
  lastContact: string
}

export interface Automation {
  id: string
  name: string
  trigger: string
  actions: string[]
  status: 'Active' | 'Paused'
  runsCount: number
}

export interface AuditLog {
  id: string
  timestamp: string
  action: string
  details: string
  revertible: boolean
  stateSnapshot?: string // stringified JSON snapshot for undo
}

export interface CustomField {
  id: string
  fieldName: string
  keyName: string
  type: 'url' | 'number' | 'text'
  objectType: 'Location' | 'Lead'
}

export interface ReviewRequest {
  id: string
  name: string
  email: string
  dateSent: string
  sentiment: 'Happy' | 'Neutral' | 'Unhappy' | 'Pending'
  status: 'Sent' | 'Opened' | 'Reviewed' | 'Opt-Out'
}

export interface GoogleReview {
  id: string
  author: string
  rating: number
  comment: string
  date: string
  responded: boolean
  replyText?: string
}

export interface ProposalQuote {
  tiers?: Array<'good' | 'better' | 'best'>
  id: string
  leadId: string
  monthlyPrice: number
  goodOptionId: string
  goodPrice: number
  betterOptionId: string
  betterPrice: number
  bestOptionId: string
  bestPrice: number
  introductoryPrice?: number
  concessions?: string
  status: 'Draft' | 'Sent' | 'Accepted' | 'Declined'
  validUntil: string
  details: string
  customLogo?: string
  customHero?: string
}

export interface CrmTask {
  id: string
  leadId: string
  title: string
  completed: boolean
  dueDate: string
  category: 'Call' | 'Email' | 'Tour' | 'Proposal'
  locationId?: string
}

export interface OccupancyBrief {
  id: string
  locationId?: string
  date: string
  summary: string
  priorityScore: number
  generatedBy?: string
}

export interface ProspectSignal {
  id: string
  companyName: string
  domain?: string
  industry?: string
  location?: string
  distanceMiles?: number
  employeeEstimate?: number
  signalType: 'website visitor' | 'new business filing' | 'hiring growth' | 'local news mention' | 'funding announcement' | 'broker referral' | 'manual upload' | 'inbound lead'
  signalSource?: string
  signalDescription?: string
  confidenceScore: number | null
  coworkingFitScore: number
  recommendedProduct: 'private office' | 'dedicated desk' | 'coworking membership' | 'virtual office' | 'meeting room' | 'event space' | 'podcast studio'
  recommendedAction?: string
  enrichmentStatus: 'Pending' | 'Enriched' | 'Failed'
  rawPayload?: Record<string, unknown>
  createdAt?: string
  status?: 'Active' | 'Dismissed' | 'Converted'
}

export interface OccupancyRecommendation {
  id: string
  locationId?: string
  recommendationType: 'fill_vacancy' | 'promote_meeting_room' | 'virtual_office_surge' | 'event_space_promo'
  title: string
  description?: string
  reasoning?: string
  priority: 'High' | 'Medium' | 'Low'
  relatedInventoryId?: string
  relatedProspectSignalId?: string
  status: 'Active' | 'Dismissed' | 'Converted'
}

export interface IntegrationConnection {
  id: string
  provider: string
  status: 'Connected' | 'Disconnected' | 'Error'
  config?: Record<string, unknown>
  lastSyncAt?: string
}

export interface IntegrationSyncLog {
  id: string
  provider: string
  status: 'Success' | 'Failed'
  recordsProcessed: number
  errorMessage?: string
  startedAt: string
  completedAt: string
}
