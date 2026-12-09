/* global Buffer, URLSearchParams */
// Team API: invitations, acceptance, roles and removal, with an in-memory
// database standing in for Supabase. The live flow is covered separately in
// golden-live.spec.ts against the local stack.
import test, { beforeEach } from 'node:test'
import assert from 'node:assert/strict'
import { createRequire } from 'module'

const require = createRequire(import.meta.url)
const auth = require('../../server/auth.js')

const WS = 'ws-1'
const OTHER_WS = 'ws-2'
const USERS = {
  owner: { id: 'u-owner', email: 'owner@example.test' },
  admin: { id: 'u-admin', email: 'admin@example.test' },
  operator: { id: 'u-op', email: 'op@example.test' },
  newbie: { id: 'u-new', email: 'New.Person@Example.test' },
  stranger: { id: 'u-x', email: 'x@example.test' },
}
let db

beforeEach(() => {
  db = {
    workspace_members: [
      { workspace_id: WS, user_id: USERS.owner.id, role: 'owner', created_at: '2026-01-01' },
      { workspace_id: WS, user_id: USERS.admin.id, role: 'admin', created_at: '2026-01-02' },
      { workspace_id: WS, user_id: USERS.operator.id, role: 'operator', created_at: '2026-01-03' },
      { workspace_id: OTHER_WS, user_id: USERS.stranger.id, role: 'owner', created_at: '2026-01-04' },
    ],
    workspace_invitations: [],
  }
})

function query(table) {
  const filters = []
  let mode = 'select'
  let patch = null
  const rows = () => db[table].filter(row => filters.every(filter => filter(row)))
  const run = () => {
    if (mode === 'update') {
      const hit = rows()
      hit.forEach(row => Object.assign(row, patch))
      return { data: hit, error: null }
    }
    if (mode === 'delete') {
      const hit = new Set(rows())
      db[table] = db[table].filter(row => !hit.has(row))
      return { data: [...hit], error: null }
    }
    return { data: rows().map(row => ({ ...row })), error: null }
  }
  const builder = {
    select() { return builder },
    eq(column, value) { filters.push(row => row[column] === value); return builder },
    is(column, value) { filters.push(row => (row[column] ?? null) === value); return builder },
    in(column, values) { filters.push(row => values.includes(row[column])); return builder },
    update(values) { mode = 'update'; patch = values; return builder },
    delete() { mode = 'delete'; return builder },
    insert(row) { db[table].push({ ...row }); return Promise.resolve({ error: null }) },
    maybeSingle() { const { data } = run(); return Promise.resolve({ data: data[0] || null, error: null }) },
    then(resolve, reject) { return Promise.resolve(run()).then(resolve, reject) },
  }
  return builder
}

const admin = {
  from: query,
  auth: { admin: { getUserById: async id => ({ data: { user: Object.values(USERS).find(user => user.id === id) || null } }) } },
}

function currentUser(request) {
  const id = request.headers.authorization?.replace('Bearer ', '')
  const user = Object.values(USERS).find(candidate => candidate.id === id)
  if (!user) throw new auth.ApiAuthError(401, 'Authentication is required.')
  return user
}

auth.requireUser = async request => ({ admin, user: currentUser(request) })
auth.requireWorkspaceMember = async (request, workspaceId, options = {}) => {
  if (!workspaceId) throw new auth.ApiAuthError(400, 'workspaceId is required.')
  const user = currentUser(request)
  const membership = db.workspace_members.find(row => row.workspace_id === workspaceId && row.user_id === user.id)
  if (!membership) throw new auth.ApiAuthError(403, 'You do not have access to this workspace.')
  if (options.roles && !options.roles.includes(membership.role)) throw new auth.ApiAuthError(403, 'Your workspace role is not permitted for this action.')
  return { admin, user, workspaceId, membership }
}

const team = require('../../server/team.js')

async function call(user, { method = 'POST', body = null, query: params = {} } = {}) {
  const payload = body ? JSON.stringify(body) : ''
  const request = {
    method,
    url: `/api/team?${new URLSearchParams(params)}`,
    query: params,
    headers: {
      'content-type': 'application/json',
      host: 'crm.example.test',
      ...(user ? { authorization: `Bearer ${user.id}` } : {}),
    },
    on(event, callback) {
      if (event === 'data' && payload) callback(Buffer.from(payload))
      if (event === 'end') callback()
      return this
    },
  }
  const response = {
    statusCode: 200,
    body: null,
    setHeader() { return this },
    status(code) { this.statusCode = code; return this },
    json(data) { this.body = data; return this },
  }
  await team(request, response)
  return response
}

const tokenFrom = url => decodeURIComponent(url.split('#invite=')[1])

test('owner invites; the link carries the token only in the fragment and the token is stored hashed', async () => {
  const response = await call(USERS.owner, { body: { action: 'invite', workspaceId: WS, email: ' New.Person@example.test ', role: 'admin' } })
  assert.equal(response.statusCode, 201, JSON.stringify(response.body))
  assert.match(response.body.acceptUrl, /^https:\/\/crm\.example\.test\/app#invite=ss_inv_/)
  assert.equal(response.body.delivery, 'not_sent')
  const token = tokenFrom(response.body.acceptUrl)
  const stored = db.workspace_invitations[0]
  assert.equal(stored.email, 'new.person@example.test')
  assert.equal(stored.token_hash, team.hashToken(token))
  assert.ok(!JSON.stringify(db.workspace_invitations).includes(token), 'raw token stored')
})

test('operators cannot invite; admins cannot invite admins', async () => {
  const fromOperator = await call(USERS.operator, { body: { action: 'invite', workspaceId: WS, email: 'a@example.test' } })
  assert.equal(fromOperator.statusCode, 403)
  const adminInvitesAdmin = await call(USERS.admin, { body: { action: 'invite', workspaceId: WS, email: 'a@example.test', role: 'admin' } })
  assert.equal(adminInvitesAdmin.statusCode, 403)
  const adminInvitesOperator = await call(USERS.admin, { body: { action: 'invite', workspaceId: WS, email: 'a@example.test', role: 'operator' } })
  assert.equal(adminInvitesOperator.statusCode, 201)
})

test('members of another workspace and anonymous callers are refused', async () => {
  assert.equal((await call(USERS.stranger, { body: { action: 'invite', workspaceId: WS, email: 'a@example.test' } })).statusCode, 403)
  assert.equal((await call(null, { body: { action: 'invite', workspaceId: WS, email: 'a@example.test' } })).statusCode, 401)
  assert.equal((await call(USERS.stranger, { method: 'GET', query: { workspaceId: WS } })).statusCode, 403)
})

test('invalid email, unknown role, existing member and bad JSON are rejected', async () => {
  assert.equal((await call(USERS.owner, { body: { action: 'invite', workspaceId: WS, email: 'nope' } })).statusCode, 400)
  assert.equal((await call(USERS.owner, { body: { action: 'invite', workspaceId: WS, email: 'a@example.test', role: 'god' } })).statusCode, 400)
  assert.equal((await call(USERS.owner, { body: { action: 'invite', workspaceId: WS, email: 'OP@example.test' } })).statusCode, 409)
  assert.equal((await call(USERS.owner, { body: { action: 'unknown', workspaceId: WS } })).statusCode, 400)
})

test('accept requires a session and sends the hashed token and authenticated email to Postgres', async () => {
  const token = 'ss_inv_a_synthetic_invitation_token'
  admin.rpc = async (name, params) => {
    assert.equal(name, 'team_accept_invite')
    assert.deepEqual(params, {
      p_token_hash: team.hashToken(token),
      p_user_id: USERS.newbie.id,
      p_user_email: 'new.person@example.test',
    })
    return { data: { workspaceId: WS, role: 'operator' }, error: null }
  }
  assert.equal((await call(null, { body: { action: 'accept', token } })).statusCode, 401)
  assert.equal((await call(USERS.newbie, { body: { action: 'accept', token: 'not-a-token' } })).statusCode, 400)
  const response = await call(USERS.newbie, { body: { action: 'accept', token } })
  assert.equal(response.statusCode, 200, JSON.stringify(response.body))
  assert.deepEqual(response.body, { status: 'success', workspaceId: WS, role: 'operator' })
})

test('re-inviting the same address replaces the earlier link', async () => {
  const first = await call(USERS.owner, { body: { action: 'invite', workspaceId: WS, email: 'twice@example.test' } })
  await call(USERS.owner, { body: { action: 'invite', workspaceId: WS, email: 'TWICE@example.test' } })
  const firstRow = db.workspace_invitations.find(row => row.id === first.body.invite.id)
  assert.ok(firstRow.revoked_at, 'first invite still active')
})

test('a revoke cannot reach another workspace\'s invitation', async () => {
  db.workspace_invitations.push({ id: 'foreign', workspace_id: OTHER_WS, email: 'z@example.test', role: 'operator', token_hash: 'h', expires_at: '2099-01-01' })
  await call(USERS.owner, { body: { action: 'revoke-invite', workspaceId: WS, inviteId: 'foreign' } })
  assert.equal(db.workspace_invitations.find(row => row.id === 'foreign').revoked_at, undefined)
})

test('membership change passes the authenticated actor and translates database refusals', async () => {
  admin.rpc = async (name, params) => {
    assert.equal(name, 'team_update_member')
    assert.deepEqual(params, {
      p_workspace_id: WS,
      p_actor_id: USERS.admin.id,
      p_member_id: USERS.owner.id,
      p_action: 'remove-member',
      p_role: null,
    })
    return { error: { code: 'PT403', message: 'Admins can only remove operators.' } }
  }
  const response = await call(USERS.admin, { body: { action: 'remove-member', workspaceId: WS, userId: USERS.owner.id } })
  assert.equal(response.statusCode, 403)
  assert.equal(response.body.message, 'Admins can only remove operators.')
})

test('listing: members see the team; only owners and admins see pending invitations', async () => {
  await call(USERS.owner, { body: { action: 'invite', workspaceId: WS, email: 'pending@example.test' } })
  const asOwner = await call(USERS.owner, { method: 'GET', query: { workspaceId: WS } })
  assert.equal(asOwner.statusCode, 200)
  assert.equal(asOwner.body.members.length, 3)
  assert.equal(asOwner.body.members.find(member => member.isYou).email, USERS.owner.email)
  assert.equal(asOwner.body.invites.length, 1)
  assert.ok(!('token_hash' in asOwner.body.invites[0]), 'token hash exposed')
  const asOperator = await call(USERS.operator, { method: 'GET', query: { workspaceId: WS } })
  assert.equal(asOperator.body.invites.length, 0)
  assert.equal(asOperator.body.yourRole, 'operator')
})
