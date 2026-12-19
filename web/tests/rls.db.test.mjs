/* global process, URL */
// Row-level security and persistence tests against a real Postgres database.
//
// This needs a DISPOSABLE Supabase Postgres (the supabase/postgres image, which
// has the anon/authenticated roles and auth.uid()). It wipes the public schema.
// Never point it at a database that holds anything you want to keep.
//
//   docker run -d --rm --name sellspace-rls-test -e POSTGRES_PASSWORD=<local-only> \
//     -p 127.0.0.1:54329:5432 public.ecr.aws/supabase/postgres:17.11.0.006
//   RLS_TEST_DATABASE_URL=postgres://postgres:<local-only>@127.0.0.1:54329/postgres \
//     node --test web/tests/rls.db.test.mjs
//
// Without RLS_TEST_DATABASE_URL every test is skipped and says why.
// The URL must point at localhost; anything else is refused.

import test, { after, before } from 'node:test'
import assert from 'node:assert/strict'
import { readdirSync, readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import path from 'node:path'
import { toDbRows } from '../src/crm/persistence.js'

const here = path.dirname(fileURLToPath(import.meta.url))
const webRoot = path.resolve(here, '..')
const url = process.env.RLS_TEST_DATABASE_URL || ''

function isLocal(connectionString) {
  try {
    const host = new URL(connectionString).hostname
    return host === 'localhost' || host === '127.0.0.1' || host === '::1' || host === '[::1]'
  } catch {
    return false
  }
}

const skip = !url
  ? 'RLS_TEST_DATABASE_URL is not set. See the header of this file for a disposable local database.'
  : !isLocal(url)
    ? 'RLS_TEST_DATABASE_URL must point at localhost. This test wipes the public schema.'
    : false

const USER_A = '11111111-1111-4111-8111-111111111111'
const USER_B = '22222222-2222-4222-8222-222222222222'
const USER_A_VIEWER = '33333333-3333-4333-8333-333333333333'
const WS_A = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'
const WS_B = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'

const TENANT_TABLES = [
  'locations', 'inventory', 'leads', 'tours', 'brokers', 'automations', 'audit_logs', 'custom_fields',
  'proposals', 'tasks', 'branding_settings', 'occupancy_briefs', 'prospect_signals',
  'occupancy_recommendations', 'integration_connections', 'integration_sync_logs', 'import_batches',
]

let client

async function asUser(userId, fn) {
  await client.query('BEGIN')
  try {
    if (userId) {
      await client.query('SET LOCAL ROLE authenticated')
      await client.query(`SELECT set_config('request.jwt.claim.sub', $1, true)`, [userId])
      await client.query(`SELECT set_config('request.jwt.claim.role', 'authenticated', true)`)
    } else {
      await client.query('SET LOCAL ROLE anon')
    }
    return await fn()
  } finally {
    await client.query('ROLLBACK')
  }
}

// Runs a statement in a savepoint and reports whether Postgres refused it.
async function refused(sql, params = []) {
  await client.query('SAVEPOINT attempt')
  try {
    await client.query(sql, params)
    await client.query('RELEASE SAVEPOINT attempt')
    return false
  } catch (error) {
    await client.query('ROLLBACK TO SAVEPOINT attempt')
    return /row-level security|permission denied/i.test(error.message) ? true : error
  }
}

before(async () => {
  if (skip) return
  const pg = (await import('pg')).default
  client = new pg.Client({ connectionString: url })
  await client.connect()

  await client.query('DROP SCHEMA IF EXISTS public CASCADE')
  await client.query('CREATE SCHEMA public')
  // Match hosted projects where newly created tables require explicit grants.
  await client.query('ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE ALL ON TABLES FROM anon, authenticated, service_role')

  // Fresh install order: base schema, then every migration in filename order.
  await client.query(readFileSync(path.join(webRoot, 'supabase_schema.sql'), 'utf8'))
  const migrationDir = path.join(webRoot, 'supabase', 'migrations')
  for (const file of readdirSync(migrationDir).filter(name => name.endsWith('.sql')).sort()) {
    await client.query(readFileSync(path.join(migrationDir, file), 'utf8'))
  }

  await client.query(`DELETE FROM auth.users WHERE id = ANY($1::uuid[])`, [[USER_A, USER_B, USER_A_VIEWER]])
  for (const [id, email] of [[USER_A, 'a@example.test'], [USER_B, 'b@example.test'], [USER_A_VIEWER, 'viewer@example.test']]) {
    await client.query(`INSERT INTO auth.users (id, email) VALUES ($1, $2)`, [id, email])
  }
  await client.query(`INSERT INTO workspaces (id, name) VALUES ($1, 'Workspace A'), ($2, 'Workspace B')`, [WS_A, WS_B])
  await client.query(
    `INSERT INTO workspace_members (workspace_id, user_id, role) VALUES ($1, $2, 'owner'), ($3, $4, 'owner'), ($1, $5, 'operator')`,
    [WS_A, USER_A, WS_B, USER_B, USER_A_VIEWER],
  )
  for (const [ws, suffix] of [[WS_A, 'a'], [WS_B, 'b']]) {
    await client.query(`INSERT INTO locations (id, workspace_id, name) VALUES ($1, $2, $3)`, [`loc-${suffix}`, ws, `Location ${suffix}`])
    await client.query(`INSERT INTO leads (id, workspace_id, name, email, status) VALUES ($1, $2, $3, $4, 'New Inquiry')`, [`lead-${suffix}`, ws, `Lead ${suffix}`, `${suffix}@lead.test`])
    await client.query(`INSERT INTO tasks (id, workspace_id, "leadId", title) VALUES ($1, $2, $3, 'Call')`, [`task-${suffix}`, ws, `lead-${suffix}`])
    await client.query(`INSERT INTO import_batches (workspace_id, file_name) VALUES ($1, 'import.csv')`, [ws])
    await client.query(`INSERT INTO operator_vault (workspace_id, twilio_auth_token) VALUES ($1, 'not-a-real-token')`, [ws])
  }
})

after(async () => {
  if (client) await client.end()
})

test('fresh install: schema and migrations apply in order on an empty database', { skip }, async () => {
  const { rows } = await client.query(
    `SELECT table_name FROM information_schema.tables WHERE table_schema = 'public' AND table_name = ANY($1)`,
    [['ingestion_credentials', 'ingestion_events', 'marketing_inquiries', 'workspace_invitations', 'import_batches', ...TENANT_TABLES]],
  )
  assert.equal(rows.length, TENANT_TABLES.length + 4)
  const { rows: rls } = await client.query(
    `SELECT relname FROM pg_class WHERE relnamespace = 'public'::regnamespace AND relkind = 'r' AND NOT relrowsecurity`,
  )
  assert.deepEqual(rls.map(row => row.relname), [], 'every public table has RLS enabled')
})

async function runAsService(sql, params) {
  const pg = (await import('pg')).default
  const session = new pg.Client({ connectionString: url })
  await session.connect()
  try {
    await session.query('SET ROLE service_role')
    return await session.query(sql, params)
  } finally {
    await session.end()
  }
}

test('team database functions are callable only by the server role', { skip }, async () => {
  const { rows } = await client.query(`
    SELECT has_function_privilege(role_name, 'public.team_update_member(uuid,uuid,uuid,text,text)', 'EXECUTE') AS can_update,
      has_function_privilege(role_name, 'public.team_accept_invite(text,uuid,text)', 'EXECUTE') AS can_accept
    FROM unnest(ARRAY['anon','authenticated','service_role']) WITH ORDINALITY AS roles(role_name, position)
    ORDER BY position
  `)
  assert.deepEqual(rows, [
    { can_update: false, can_accept: false },
    { can_update: false, can_accept: false },
    { can_update: true, can_accept: true },
  ])
})

test('concurrent membership changes preserve ownership and recheck the acting role', { skip }, async () => {
  const { rows: [workspace] } = await client.query(`INSERT INTO workspaces (name) VALUES ('Team role test') RETURNING id`)
  const { id } = workspace
  await client.query(`INSERT INTO workspace_members (workspace_id, user_id, role) VALUES ($1, $2, 'owner'), ($1, $3, 'owner')`, [id, USER_A, USER_B])
  const statement = `SELECT public.team_update_member($1,$2,$3,$4,$5)`
  try {
    for (const action of ['set-role', 'remove-member']) {
      const role = action === 'set-role' ? 'operator' : null
      const outcomes = await Promise.allSettled([
        runAsService(statement, [id, USER_A, USER_B, action, role]),
        runAsService(statement, [id, USER_B, USER_A, action, role]),
      ])
      assert.equal(outcomes.filter(result => result.status === 'fulfilled').length, 1)
      assert.equal(outcomes.find(result => result.status === 'rejected')?.reason.code, 'PT403')
      const { rows } = await client.query(`SELECT user_id FROM workspace_members WHERE workspace_id = $1 AND role = 'owner'`, [id])
      assert.equal(rows.length, 1)
      const otherUser = rows[0].user_id === USER_A ? USER_B : USER_A
      await client.query(`INSERT INTO workspace_members (workspace_id, user_id, role) VALUES ($1,$2,'owner')
        ON CONFLICT (workspace_id,user_id) DO UPDATE SET role = 'owner'`, [id, otherUser])
    }
  } finally {
    await client.query('DELETE FROM workspaces WHERE id = $1', [id])
  }
})

test('invitation acceptance records membership and consumes the link together', { skip }, async () => {
  const { rows: [{ id }] } = await client.query(`INSERT INTO workspaces (name) VALUES ('Invitation test') RETURNING id`)
  await client.query(`INSERT INTO workspace_invitations (workspace_id, email, role, token_hash, expires_at)
    VALUES ($1, ' A@Example.Test ', 'operator', 'fixture-one', now() + interval '1 day'),
      ($1, 'b@example.test', 'operator', 'fixture-two', now() - interval '1 day')`, [id])
  const accept = (hash, user, email) => runAsService(`SELECT public.team_accept_invite($1,$2,$3) AS result`, [hash, user, email])
  try {
    await assert.rejects(accept('fixture-one', USER_B, 'b@example.test'), { code: 'PT403' })
    await assert.rejects(accept('fixture-two', USER_B, 'b@example.test'), { code: 'PT410' })
    const results = await Promise.allSettled([
      accept('fixture-one', USER_A, 'a@example.test'),
      accept('fixture-one', USER_A, 'a@example.test'),
    ])
    assert.deepEqual(results.find(result => result.status === 'fulfilled')?.value.rows[0].result, { workspaceId: id, role: 'operator' })
    assert.equal(results.find(result => result.status === 'rejected')?.reason.code, 'PT409')
    const { rows: members } = await client.query('SELECT user_id, role FROM workspace_members WHERE workspace_id = $1', [id])
    assert.deepEqual(members, [{ user_id: USER_A, role: 'operator' }])
    const { rows: invites } = await client.query('SELECT accepted_by FROM workspace_invitations WHERE workspace_id = $1 ORDER BY token_hash', [id])
    assert.deepEqual(invites, [{ accepted_by: USER_A }, { accepted_by: null }])
  } finally {
    await client.query('DELETE FROM workspaces WHERE id = $1', [id])
  }
})

test('cross-tenant reads: a member sees only their own workspace in every tenant table', { skip }, async () => {
  await asUser(USER_A, async () => {
    for (const table of TENANT_TABLES) {
      const { rows } = await client.query(`SELECT DISTINCT workspace_id FROM ${table}`)
      for (const row of rows) assert.equal(row.workspace_id, WS_A, `${table} leaked another workspace`)
    }
    const { rows: leads } = await client.query('SELECT id FROM leads')
    assert.deepEqual(leads.map(row => row.id), ['lead-a'])
    const { rows: workspaces } = await client.query('SELECT id FROM workspaces')
    assert.deepEqual(workspaces.map(row => row.id), [WS_A])
    const { rows: members } = await client.query('SELECT user_id FROM workspace_members')
    assert.deepEqual(members.map(row => row.user_id), [USER_A])
  })
})

test('cross-tenant export: filtering by another workspace id returns nothing', { skip }, async () => {
  await asUser(USER_A, async () => {
    for (const table of ['leads', 'tasks', 'locations', 'import_batches']) {
      const { rows } = await client.query(`SELECT * FROM ${table} WHERE workspace_id = $1`, [WS_B])
      assert.equal(rows.length, 0, `${table} returned rows from workspace B`)
    }
  })
})

test('cross-tenant writes: insert, update, move and delete into another workspace are refused', { skip }, async () => {
  await asUser(USER_A, async () => {
    assert.equal(await refused(`INSERT INTO leads (id, workspace_id, name) VALUES ('evil', $1, 'x')`, [WS_B]), true)
    assert.equal(await refused(`INSERT INTO tasks (id, workspace_id, title) VALUES ('evil', $1, 'x')`, [WS_B]), true)

    const updated = await client.query(`UPDATE leads SET name = 'hijacked' WHERE id = 'lead-b'`)
    assert.equal(updated.rowCount, 0, 'update reached a row in workspace B')
    const deleted = await client.query(`DELETE FROM leads WHERE id = 'lead-b'`)
    assert.equal(deleted.rowCount, 0, 'delete reached a row in workspace B')

    assert.equal(
      await refused(`UPDATE leads SET workspace_id = $1 WHERE id = 'lead-a'`, [WS_B]),
      true,
      'a member moved their own row into another workspace',
    )
  })
  const { rows } = await client.query(`SELECT name FROM leads WHERE id = 'lead-b'`)
  assert.equal(rows[0].name, 'Lead b')
})

test('role escalation: members cannot join other workspaces, change roles or create workspaces', { skip }, async () => {
  await asUser(USER_A_VIEWER, async () => {
    assert.equal(await refused(`INSERT INTO workspace_members (workspace_id, user_id, role) VALUES ($1, $2, 'owner')`, [WS_B, USER_A_VIEWER]), true)
    assert.equal(await refused(`UPDATE workspace_members SET role = 'owner' WHERE user_id = $1`, [USER_A_VIEWER]), true)
    assert.equal(await refused(`INSERT INTO workspaces (name) VALUES ('mine')`), true)
  })
  const { rows } = await client.query(`SELECT role FROM workspace_members WHERE user_id = $1`, [USER_A_VIEWER])
  assert.deepEqual(rows.map(row => row.role), ['operator'])
})

test('credential storage: browsers can never read stored provider secrets', { skip }, async () => {
  for (const user of [USER_A, USER_A_VIEWER, null]) {
    await asUser(user, async () => {
      const result = await client.query('SAVEPOINT s').then(() => client.query('SELECT * FROM operator_vault')).catch(error => error)
      if (result instanceof Error) {
        await client.query('ROLLBACK TO SAVEPOINT s')
        assert.match(result.message, /permission denied/)
      } else {
        assert.equal(result.rows.length, 0, 'operator_vault rows were readable from the browser role')
      }
    })
  }
})

test('credential management: the browser cannot access stored credentials, even as owner', { skip }, async () => {
  for (const user of [USER_A_VIEWER, USER_A]) {
    await asUser(user, async () => {
      for (const ws of [WS_A, WS_B]) {
        assert.equal(await refused(`UPDATE operator_vault SET stripe_secret_key = 'x' WHERE workspace_id = $1`, [ws]), true)
        assert.equal(await refused(`DELETE FROM operator_vault WHERE workspace_id = $1`, [ws]), true)
        assert.equal(await refused(`INSERT INTO operator_vault (workspace_id) VALUES ($1)`, [ws]), true)
      }
    })
  }
})

test('ingestion credentials, replay events, inquiries and invitations are server-only', { skip }, async () => {
  for (const user of [USER_A, null]) {
    await asUser(user, async () => {
      for (const table of ['ingestion_credentials', 'ingestion_events', 'marketing_inquiries', 'workspace_invitations']) {
        assert.equal(await refused(`SELECT * FROM ${table}`), true, `${table} readable from browser role`)
      }
    })
  }
})

test('anonymous visitors read no tenant data', { skip }, async () => {
  await asUser(null, async () => {
    for (const table of TENANT_TABLES) {
      const outcome = await refused(`SELECT * FROM ${table}`)
      if (outcome === true) continue
      const { rows } = await client.query(`SELECT * FROM ${table}`)
      assert.equal(rows.length, 0, `${table} readable anonymously`)
    }
  })
})

test('persistence: mapped CRM records save and reload through RLS as a member', { skip }, async () => {
  const context = { locationIds: ['loc-a'] }
  const records = {
    leads: [{
      id: 'lead-new', name: 'Ada Stone', company: 'Stoneworks', email: 'ada@example.test', phone: '', source: 'Website',
      interest: 'Private Office', teamSize: 4, startDate: '2026-07-01', status: 'Qualified', urgencyScore: 60,
      intentScore: 50, summary: '', missingInfo: [], locationId: 'loc-a',
      customFields: { budget: '6800', owner: 'Dana' },
      history: [{ date: '2026-05-29', action: 'Lead Created', note: 'Added manually by staff.' }],
    }],
    tours: [{ id: 'tour-new', leadId: 'lead-new', leadName: 'Ada Stone', company: 'Stoneworks', scheduledAt: '2026-06-02T10:30', status: 'Confirmed', type: 'In-Person', objections: ['Price'] }],
    tasks: [{ id: 'task-new', leadId: 'lead-new', title: 'Send proposal', completed: false, dueDate: '2026-06-03', category: 'Proposal', locationId: 'loc-unknown' }],
    inventory: [{ id: 'inv-new', name: 'Office 1', type: 'Private Office', capacity: 4, status: 'Available', monthlyPrice: 1800 }],
    automations: [{ id: 'aut-new', name: 'Follow up', trigger: 'Tour Completed', actions: ['Create task'], status: 'Active', runsCount: 3 }],
    audit_logs: [{ id: 'log-new', timestamp: 'now', action: 'Lead Created', details: 'x', revertible: true, stateSnapshot: '{"leads":[]}' }],
    integration_connections: [{ id: 'conn-new', provider: 'Website form', status: 'Disconnected' }],
  }

  await asUser(USER_A, async () => {
    for (const [table, items] of Object.entries(records)) {
      const rows = toDbRows(table, items, WS_A, context)
      for (const row of rows) {
        const columns = Object.keys(row)
        const placeholders = columns.map((_, index) => `$${index + 1}`)
        const values = columns.map(column => {
          const value = row[column]
          return value !== null && typeof value === 'object' ? JSON.stringify(value) : value
        })
        await client.query(
          `INSERT INTO ${table} (${columns.map(column => `"${column}"`).join(', ')}) VALUES (${placeholders.join(', ')})`,
          values,
        )
      }
    }
    const { rows: lead } = await client.query(`SELECT "customFields", "locationId", "startDate"::text AS start FROM leads WHERE id = 'lead-new'`)
    assert.deepEqual(lead[0].customFields, { budget: '6800', owner: 'Dana' })
    assert.equal(lead[0].locationId, 'loc-a')
    assert.equal(lead[0].start, '2026-07-01')
    const { rows: task } = await client.query(`SELECT "locationId" FROM tasks WHERE id = 'task-new'`)
    assert.equal(task[0].locationId, null, 'an unknown location id must not break the foreign key')
    const { rows: tour } = await client.query(`SELECT date::text AS date, time FROM tours WHERE id = 'tour-new'`)
    assert.deepEqual(tour[0], { date: '2026-06-02', time: '10:30' })

    // Mapped rows always carry the caller's workspace, so a forged id on the record cannot redirect them.
    const forged = toDbRows('leads', [{ id: 'forged', name: 'x', workspace_id: WS_B }], WS_A)
    assert.equal(forged[0].workspace_id, WS_A)
  })
})

test('viewer can read but cannot save directly or through the transaction', { skip }, async () => {
  await client.query("UPDATE workspace_members SET role='viewer' WHERE user_id=$1", [USER_A_VIEWER])
  try {
    await asUser(USER_A_VIEWER, async () => {
      assert.ok((await client.query('SELECT id FROM leads')).rowCount)
      assert.equal((await client.query("UPDATE leads SET name='changed'")).rowCount, 0)
      assert.equal((await client.query('DELETE FROM tasks')).rowCount, 0)
      assert.equal(await refused("INSERT INTO leads(id,workspace_id,name) VALUES ('deny',$1,'deny')", [WS_A]), true)
      const denied = await refused("SELECT save_workspace_changes($1,'{}')", [WS_A])
      assert.equal(denied === true || denied.code === '42501', true)
    })
  } finally {
    await client.query("UPDATE workspace_members SET role='operator' WHERE user_id=$1", [USER_A_VIEWER])
  }
})

test('a conflict rolls back earlier writes, then a corrected batch commits together', { skip }, async () => {
  await asUser(USER_A, async () => {
    const changes = {
      leads: [{row:{id:'atomic-lead', workspace_id: WS_A, name:'Batch'}}],
      tasks: [{row:{id:'task-a', workspace_id: WS_A, title:'Updated'}, expected: -1}],
    }
    const sql = 'SELECT save_workspace_changes($1,$2)'
    assert.equal((await refused(sql,[WS_A, changes])).code, 'PT409')
    assert.equal((await client.query("SELECT * FROM leads WHERE id='atomic-lead'")).rowCount,0)
    changes.tasks[0].expected = (await client.query("SELECT revision FROM tasks WHERE id='task-a'")).rows[0].revision
    await client.query(sql,[WS_A,changes])
    assert.equal((await client.query("SELECT title FROM tasks WHERE id='task-a'")).rows[0].title,'Updated')
    assert.equal((await client.query("SELECT * FROM leads WHERE id='atomic-lead'")).rowCount,1)
  })
})

test('service intake atomically de-duplicates events and writes an audit record', {skip}, async () => {
  await client.query('BEGIN')
  try {
    await client.query('SET LOCAL ROLE service_role')
    const {rows} = await client.query("INSERT INTO ingestion_credentials(workspace_id,name,token_prefix,token_hash) VALUES ($1,'test','test','test') RETURNING id",[WS_A])
    for (const id of ['intake-one','intake-two']) {
      const result = await client.query("SELECT accept_lead_webhook($1,'once',$2) AS saved",[rows[0].id,{workspace_id:WS_A,id,name:'Example',locationId:'loc-a'}])
      assert.equal(result.rows[0].saved,'intake-one')
    }
    assert.equal((await client.query("SELECT id FROM audit_logs WHERE details LIKE '%intake-one%'")).rowCount,1)
    assert.equal((await client.query("SELECT id FROM leads WHERE id LIKE 'intake-%'")).rowCount,1)
  } finally { await client.query('ROLLBACK') }
})
