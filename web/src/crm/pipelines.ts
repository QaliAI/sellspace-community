import { pipelineStages } from './constants'

// Meeting rooms, event space and day bookings: one-off sales, quoted per booking.
export const eventStages = [
  'Quote Requested',
  'Site Visit Scheduled',
  'Quote Sent',
  'Negotiating',
  'Booked',
  'Event Completed',
  'Event Lost',
]

export type PipelineId = 'membership' | 'events'

export const PIPELINES: Array<{ id: PipelineId; label: string; stages: string[] }> = [
  { id: 'membership', label: 'Memberships', stages: pipelineStages },
  { id: 'events', label: 'Meeting rooms & events', stages: eventStages },
]

export const allStages = [...pipelineStages, ...eventStages]

export function pipelineForStatus(status: string): PipelineId {
  return eventStages.includes(status) ? 'events' : 'membership'
}

export const LOST_REASONS = ['Timing', 'Budget', 'Competition', 'Space unavailable', 'Capacity', 'Product mismatch', 'No response', 'Other']
