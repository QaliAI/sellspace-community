/* global process, Buffer */
// CSV import must not attach leads to a location owned by another workspace,
// and must not fall back to a hard-coded location id.
import test from 'node:test'
import assert from 'node:assert/strict'
import { createRequire } from 'module'

const require = createRequire(import.meta.url)
process.env.SUPABASE_URL = 'https://mock.supabase.co'
process.env.SUPABASE_SERVICE_ROLE_KEY = 'mock-service-role-key'

const auth = require('../../server/auth.js')

const LOCATIONS = [
  { id: 'loc-mine', workspace_id: 'ws-mine' },
  { id: 'loc-theirs', workspace_id: 'ws-theirs' },
]
let upserted = null

auth.requireWorkspaceMember = async () => {
  const query = table => {
    const filters = {}
    const builder = {
      select() { return builder }, order(){return builder}, range(){return {data:[],count:0}},
      eq(column, value) { filters[column] = value; return builder },
      maybeSingle() {
        const row = LOCATIONS.find(location => location.id === filters.id && location.workspace_id === filters.workspace_id)
        return Promise.resolve({ data: row || null, error: null })
      },
      then(resolve) {
        resolve({ data: table === 'leads' ? [] : [], error: null })
      },
      upsert(records) { upserted = records; return Promise.resolve({ error: null }) },
      update() { return builder },
    }
    return builder
  }
  return {user:{id:'actor'}, admin: { from: query, rpc(name,params) {
    assert.equal(name,'apply_lead_import')
    upserted=params.p_records
    return {error:null}
  } } }
}

const importHandler = require('../../api/leads/import.js')

function call(body) {
  const request = {
    method: 'POST',
    query: { action: 'ingest' },
    headers: { 'content-type': 'application/json', authorization: 'Bearer token' },
    on(event, callback) {
      if (event === 'data') callback(Buffer.from(JSON.stringify(body)))
      if (event === 'end') callback()
      return this
    },
  }
  const response = {
    statusCode: 200,
    payload: null,
    setHeader() { return this },
    status(code) { this.statusCode = code; return this },
    json(data) { this.payload = data; return this },
  }
  return importHandler(request, response).then(() => response)
}

const base = {
  workspaceId: 'ws-mine',
  objectType: 'Contacts',
  mappings: { Email: 'email', Name: 'full_name' },
  rows: [{ Email: 'new@example.test', Name: 'New Person' }],
}

test('a location from another workspace is refused and nothing is written', async () => {
  upserted = null
  const response = await call({ ...base, defaultLocationId: 'loc-theirs' })
  assert.equal(response.statusCode, 400)
  assert.match(response.payload.message, /does not belong to this workspace/)
  assert.equal(upserted, null)
})

test('an own location is accepted and stamped on imported leads', async () => {
  upserted = null
  const response = await call({ ...base, defaultLocationId: 'loc-mine' })
  assert.equal(response.statusCode, 200, JSON.stringify(response.payload))
  assert.ok(Array.isArray(upserted) && upserted.length === 1)
  assert.equal(upserted[0].locationId, 'loc-mine')
  assert.equal(upserted[0].workspace_id, 'ws-mine')
})

test('without a location, leads import with no location instead of a hard-coded id', async () => {
  upserted = null
  const response = await call(base)
  assert.equal(response.statusCode, 200, JSON.stringify(response.payload))
  assert.equal(upserted[0].locationId, null)
})
