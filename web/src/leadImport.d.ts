export const PIPELINE_STAGES: string[]

export interface ImportedLead {
  id: string
  name: string
  company: string
  email: string
  phone: string
  source: string
  interest: string
  teamSize: number
  startDate: string
  status: string
  urgencyScore: number
  intentScore: number
  summary: string
  missingInfo: string[]
  history: Array<{ date: string; action: string; note: string }>
  _issues: string[]
  _valid: boolean
  _duplicate?: boolean
}

export interface ImportResult {
  format: string
  platform: string
  headers: string[]
  rows: Array<Record<string, string>>
  headerToField: Record<string, string>
  firstNameHeader: string | null
  lastNameHeader: string | null
  total: number
  valid: number
  invalid: number
  duplicates: number
  unmappedHeaders: string[]
  missingImportant: string[]
  leads: ImportedLead[]
  preview: ImportedLead[]
  batchId?: string
}

export function parseTable(text: string, fileName?: string): {
  headers: string[]
  rows: Array<Record<string, string>>
  format: string
}
export function autoMapHeaders(headers: string[]): {
  headerToField: Record<string, string>
  firstNameHeader: string | null
  lastNameHeader: string | null
}
export function detectPlatform(headers: string[]): string
export function mapStatus(raw: string): string
export function mapInterest(raw: string): string
export function normalizeRow(
  row: Record<string, string>,
  headerToField: Record<string, string>,
  ctx?: { platform?: string; firstNameHeader?: string | null; lastNameHeader?: string | null },
): ImportedLead
export function buildImport(text: string, fileName?: string, existingEmails?: string[]): ImportResult
