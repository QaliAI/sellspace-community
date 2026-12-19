import type { SupabaseClient } from '@supabase/supabase-js'

type Row = Record<string, unknown>
type Version = { revision: number, snapshot: string }
export const workspaceTables = [
  'locations',
  'inventory',
  'leads',
  'tours',
  'brokers',
  'automations',
  'audit_logs',
  'custom_fields',
  'proposals',
  'tasks',
  'occupancy_briefs',
  'prospect_signals',
  'occupancy_recommendations',
  'integration_connections',
  'integration_sync_logs',
  'branding_settings'
] as const
type Table = typeof workspaceTables[number]
type Loaded = Record<Table, Record<string, any>[]>

// Short pages can also mean the operator set a low API row limit.
async function readTable(client: SupabaseClient, workspace: string, table: Table) {
  const rows: Record<string, any>[] = []
  const seen = new Set<string>()
  for (;;) {
    const { data, error, count } = await client.from(table).select('*,revision', { count: 'exact' })
      .eq('workspace_id', workspace).order('id').range(rows.length, rows.length + 499)
    if (error || !data || count === null) throw new Error('Could not read ' + table + '. Check your connection and database migrations.')
    for (const row of data) {
      if (seen.has(row.id)) throw new Error('Records changed during loading. Reload the workspace.')
      seen.add(row.id)
      rows.push(row)
    }
    if (rows.length === count) return rows
    if (!data.length || rows.length > count) throw new Error('Incomplete ' + table + ' data. Reload the workspace.')
  }
}

export async function loadWorkspace(client: SupabaseClient, workspace: string) {
  const entries = await Promise.all(workspaceTables.map(async table =>
    [table, await readTable(client, workspace, table)] as const))
  return Object.fromEntries(entries) as Loaded
}

// React runs related effects together. Drain their latest snapshots in one
// transaction per render, retaining in-flight edits until the RPC commits.
export function createWriter(client: SupabaseClient, workspace: string, loaded: Loaded,
  report: (message: string | null) => void) {
  const versions = new Map<Table, Map<unknown, Version>>()
  const pending = new Map<Table, Row[]>()
  let running = false
  let failed = false

  async function flush() {
    if (running || failed || !pending.size) return
    running = true
    try {
      while (pending.size) {
        const batch = new Map(pending)
        const changes: Partial<Record<Table, { row: Row, expected: number | null }[]>> = {}
        const committed: (() => void)[] = []
        for (const [table, rows] of batch) {
          const known = versions.get(table)!
          for (const row of rows) {
            const previous = known.get(row.id)
            const snapshot = JSON.stringify(row)
            if (previous?.snapshot === snapshot) continue
            const items = changes[table] ??= []
            items.push({ row, expected: previous?.revision ?? null })
            committed.push(() => known.set(row.id, { revision: (previous?.revision ?? -1) + 1, snapshot }))
          }
        }
        if (committed.length) {
          const { data, error } = await client.rpc('save_workspace_changes', {
            p_workspace_id: workspace, p_changes: changes,
          })
          if (error?.code === 'PT409' || error?.code === '23505') {
            failed = true
            report('Another operator changed a record or a previous save already completed. Copy your edits before reloading.')
            return
          }
          if (error || !data || [...batch.keys()].some(key => changes[key] && data[key] !== changes[key]?.length)) {
            throw new Error('Unconfirmed workspace save')
          }
          committed.forEach(commit => commit())
        }
        for (const [table, rows] of batch) if (pending.get(table) === rows) pending.delete(table)
      }
      report(null)
    } catch {
      failed = true
      report('Changes were not saved. Check your connection and retry before leaving.')
    } finally {
      running = false
    }
  }

  return {
    busy: () => running || pending.size > 0,
    retry() { failed = false; void flush() },
    save(table: Table, rows: Row[]) {
      if (!versions.has(table)) {
        const ids = new Map(loaded[table].map(row => [row.id, row.revision]))
        versions.set(table, new Map(rows.filter(row => ids.has(row.id)).map(row => [
          row.id, { revision: ids.get(row.id), snapshot: JSON.stringify(row) },
        ])))
        if (rows.every(row => ids.has(row.id))) return
      }
      pending.set(table, rows)
      queueMicrotask(flush)
    },
  }
}
