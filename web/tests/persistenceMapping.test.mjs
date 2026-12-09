// Every column the CRM writes must exist in web/supabase_schema.sql. PostgREST
// rejects a whole upsert batch for one unknown key, so a drift here silently
// stops a table from saving. This runs without a database.
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import path from 'node:path'
import { TABLE_COLUMNS, toDbRows } from '../src/crm/persistence.js'

const schema = readFileSync(path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../supabase_schema.sql'), 'utf8').split('\r\n').join('\n')

function columnsOf(table) {
  const start = schema.indexOf(`CREATE TABLE IF NOT EXISTS ${table} (`)
  const end = start === -1 ? -1 : schema.indexOf('\n);', start)
  const match = start === -1 || end === -1 ? null : [null, schema.slice(start, end)]
  assert.ok(match, `table ${table} not found in supabase_schema.sql`)
  return match[1]
    .split('\n')
    .map(line => line.trim().match(/^"?([A-Za-z_][A-Za-z0-9_]*)"?\s/))
    .filter(Boolean)
    .map(found => found[1])
}

test('every mapped column exists in the schema', () => {
  for (const [table, columns] of Object.entries(TABLE_COLUMNS)) {
    const actual = new Set(columnsOf(table))
    for (const column of [...columns, 'workspace_id']) {
      assert.ok(actual.has(column), `${table}.${column} is written by the CRM but not defined in the schema`)
    }
  }
})

test('mapped rows contain only known columns, whatever the UI record carries', () => {
  const noisy = { id: 'x', name: 'n', title: 't', provider: 'p', companyName: 'c', signalType: 's', summary: 's', date: '2026-01-01',
    scheduledAt: '2026-01-01T09:00', monthlyPrice: 1, actions: ['a'], unitsShown: ['u'], runsCount: 9, revertible: false,
    workspace_id: 'forged', somethingElse: 1 }
  for (const table of Object.keys(TABLE_COLUMNS)) {
    const [row] = toDbRows(table, [noisy], 'ws-1')
    const allowed = new Set([...TABLE_COLUMNS[table], 'workspace_id'])
    for (const key of Object.keys(row)) assert.ok(allowed.has(key), `${table} row carries unknown key ${key}`)
    assert.equal(row.workspace_id, 'ws-1')
  }
})

test('records without an id are not written', () => {
  assert.deepEqual(toDbRows('leads', [{ name: 'no id' }, null], 'ws-1'), [])
})
