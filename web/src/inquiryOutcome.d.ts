export type InquiryOutcomeKind = 'both' | 'database' | 'email' | 'neither' | 'unknown'

export interface InquiryOutcome {
  kind: InquiryOutcomeKind
  /** true when the request is known to be stored or the server accepted it without detail */
  ok: boolean
  headline: string
  detail: string
}

export function parseChannels(value: unknown): Array<'database' | 'email'>
export function describeInquiryOutcome(body: unknown): InquiryOutcome
