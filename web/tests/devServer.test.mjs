/* global process, fetch */
// The local API runner must route like vercel.json, refuse paths outside api/,
// and leave the handlers' own fail-closed behavior intact.
import test, { after, before } from 'node:test'
import assert from 'node:assert/strict'
import { createRequire } from 'module'

const require = createRequire(import.meta.url)
delete process.env.SUPABASE_URL
delete process.env.SUPABASE_SERVICE_ROLE_KEY
const { createServer, resolveRoute } = require('../../server/dev-server.js')

let server
let base

before(async () => {
  server = createServer()
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve))
  base = `http://127.0.0.1:${server.address().port}`
})

after(() => new Promise(resolve => server.close(resolve)))

const posix = file => file.split('\\').join('/')

test('rewrites from vercel.json resolve to the same handler and query', () => {
  const credentials = resolveRoute('/api/ingestion/credentials')
  assert.match(posix(credentials.file), /api\/vault\.js$/)
  assert.equal(credentials.extraQuery.get('action'), 'ingestion-credentials')
  const upload = resolveRoute('/api/leads/upload')
  assert.match(posix(upload.file), /api\/leads\/import\.js$/)
  assert.equal(upload.extraQuery.get('action'), 'upload')
  assert.match(posix(resolveRoute('/api/webhooks/leads').file), /api\/webhooks\/leads\.js$/)
})

test('paths outside api/ or to missing handlers are refused', async () => {
  for (const bad of ['/api/../server/auth', '/api/%2e%2e/server/auth', '/api/nope', '/api/vault.js/../../package']) {
    assert.equal(resolveRoute(bad), null, bad)
  }
  const response = await fetch(`${base}/api/does-not-exist`)
  assert.equal(response.status, 404)
  const root = await fetch(`${base}/`)
  assert.equal(root.status, 404)
})

test('handlers run and fail closed without authentication or a database', async () => {
  const noAuth = await fetch(`${base}/api/ingestion/credentials?workspaceId=aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa`)
  assert.equal(noAuth.status, 401)

  const forged = await fetch(`${base}/api/vault?workspaceId=aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa`, {
    headers: { Authorization: 'Bearer not-a-real-session' },
  })
  assert.ok([401, 503].includes(forged.status), `got ${forged.status}`)

  const intake = await fetch(`${base}/api/webhooks/leads?key=loc_legacy`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name: 'Test', email: 'test@example.test' }),
  })
  assert.ok([401, 503].includes(intake.status), `legacy query key accepted: ${intake.status}`)

  const checkout = await fetch(`${base}/api/stripe?action=subscribe`, { method: 'POST', body: '{}' })
  const body = await checkout.json().catch(() => ({}))
  assert.notEqual(checkout.status, 200)
  assert.equal(body.url, undefined, 'a checkout URL was returned')
})
