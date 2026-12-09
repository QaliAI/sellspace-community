import type { AuditLog, Automation, CrmTask, InventoryUnit, Lead, Tour } from './types'

export type PersistedTable =
  | 'inventory'
  | 'leads'
  | 'tours'
  | 'tasks'
  | 'automations'
  | 'audit_logs'
  | 'occupancy_briefs'
  | 'prospect_signals'
  | 'occupancy_recommendations'
  | 'integration_connections'
  | 'integration_sync_logs'

export const TABLE_COLUMNS: Record<PersistedTable, string[]>

export function toDbRows(
  table: PersistedTable,
  items: unknown[],
  workspaceId: string,
  context?: { locationIds?: string[] },
): Array<Record<string, unknown>>

type DbRow = Record<string, any>

export function inventoryFromDb(row: DbRow): InventoryUnit
export function leadFromDb(row: DbRow): Lead
export function tourFromDb(row: DbRow, leads?: Lead[]): Tour
export function taskFromDb(row: DbRow): CrmTask
export function automationFromDb(row: DbRow): Automation
export function auditLogFromDb(row: DbRow): AuditLog
