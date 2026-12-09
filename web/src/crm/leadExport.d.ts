import type { Lead } from './types'

export function csvCell(value: unknown): string
export function leadsToCsv(leads: Lead[]): string
export function leadExportFilename(date?: Date): string
