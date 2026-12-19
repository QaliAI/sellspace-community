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

// Serialize table changes so dependencies (location, lead, then tour) are saved in order.
// A failed write stays at the front of the queue. Retry uses the same IDs and versions.
export function createWriter(client: SupabaseClient, workspace: string, loaded: Loaded,
  report: (message: string | null) => void) {
  const versions = new Map<Table, Map<unknown, Version>>()
  const pending = new Map<Table, Row[]>()
  let running = false
  let failed = false

  async function flush() {
    if (running || failed) return
    running = true
    let current = ''
    try {
      while (pending.size) {
        const [table, rows] = pending.entries().next().value!
        current = table
        const known = versions.get(table)!
        const fresh = rows.filter(row => !known.has(row.id))
        for (let offset = 0; offset < fresh.length; offset += 100) {
          const batch = fresh.slice(offset, offset + 100)
          const { data, error } = await client.from(table).insert(batch).select('id,revision')
          if (error || data?.length !== batch.length) throw new Error('Could not insert records.')
          for (const row of batch) {
            const saved = data.find(item => item.id === row.id)!
            known.set(row.id, { revision: saved.revision, snapshot: JSON.stringify(row) })
          }
        }
        for (const row of rows) {
          const previous = known.get(row.id)!
          const snapshot = JSON.stringify(row)
          if (snapshot === previous.snapshot) continue
          const { data, error } = await client.from(table).update(row)
            .eq('workspace_id', workspace).eq('id', row.id).eq('revision', previous.revision)
            .select('revision').maybeSingle()
          if (error) throw new Error('Could not update record.')
          if (!data) {
            failed = true
            report('Another operator changed or removed a record in ' + table + '. Your changes are unsaved. Copy your edits before reloading.')
            return
          }
          known.set(row.id, { revision: data.revision, snapshot })
        }
        if (pending.get(table) === rows) pending.delete(table)
      }
      report(null)
    } catch {
      failed = true
      report('Changes to ' + current + ' were not saved. Check your connection and retry before leaving.')
    } finally {
      running = false
    }
  }

  return {
    busy: () => running || pending.size > 0,
    retry() { failed = false; void flush() },
    save(table: Table, rows: Row[]) {
      if (!versions.has(table)) {
        // First render is the normalized view of the data just read.
        const ids = new Map(loaded[table].map(row => [row.id, row.revision]))
        versions.set(table, new Map(rows.filter(row => ids.has(row.id)).map(row => [
          row.id, { revision: ids.get(row.id), snapshot: JSON.stringify(row) },
        ])))
        return
      }
      if (!pending.has(table) && rows.every(row => versions.get(table)?.get(row.id)?.snapshot === JSON.stringify(row))) return
      pending.set(table, rows)
      void flush()
    },
  }
}
