// Regression tests for the invitation-first workspace resolution: an invited
// person must join the inviting workspace, and no workspace may be provisioned
// before the invitation has been attempted.
import test from 'node:test'
import assert from 'node:assert/strict'
import { createRequire } from 'module'

const require = createRequire(import.meta.url)
const { resolveSignInWorkspace } = require('../src/crm/team/workspaceResolution.js')

function harness({ inviteToken = null, accept = null, workspace = null, provisionError = null } = {}) {
  const calls = { accepted: 0, provisioned: 0 }
  return {
    calls,
    options: {
      inviteToken,
      acceptInvitation: async token => {
        calls.accepted += 1
        calls.lastToken = token
        return accept ? accept() : { ok: false, status: 400, message: 'unused' }
      },
      pickWorkspace: async () => workspace,
      provision: async name => {
        calls.provisioned += 1
        calls.provisionName = name
        if (provisionError) throw provisionError
        return 'ws-new'
      },
      allowProvision: true,
      provisionName: 'New Cowork',
    },
  }
}

test('an invited new user joins the inviting workspace and no workspace is created', async () => {
  const run = harness({ inviteToken: 'ss_inv_abc', accept: () => ({ ok: true, status: 200, workspaceId: 'ws-invited' }) })
  const result = await resolveSignInWorkspace(run.options)
  assert.equal(result.workspaceId, 'ws-invited')
  assert.equal(result.invitation, 'accepted')
  assert.equal(run.calls.accepted, 1)
  assert.equal(run.calls.provisioned, 0, 'an orphan workspace was provisioned')
})

test('an existing user accepting an invitation joins the invited workspace, not their oldest one', async () => {
  const run = harness({
    inviteToken: 'ss_inv_abc',
    accept: () => ({ ok: true, status: 200, workspaceId: 'ws-shared' }),
    workspace: 'ws-own',
  })
  const result = await resolveSignInWorkspace(run.options)
  assert.equal(result.workspaceId, 'ws-shared')
  assert.equal(run.calls.provisioned, 0)
})

test('a used, revoked or expired invitation falls back to an existing workspace and says why', async () => {
  for (const status of [400, 404, 409, 410]) {
    const run = harness({
      inviteToken: 'ss_inv_abc',
      accept: () => ({ ok: false, status, message: 'This invitation has expired.' }),
      workspace: 'ws-existing',
    })
    const result = await resolveSignInWorkspace(run.options)
    assert.equal(result.workspaceId, 'ws-existing', `status ${status}`)
    assert.equal(result.invitation, 'failed')
    assert.match(result.notice, /expired/i)
    assert.equal(run.calls.provisioned, 0, 'fell through to provisioning with a workspace available')
  }
})

test('an expired invitation with no existing workspace provisions one, and reports the failure', async () => {
  const run = harness({ inviteToken: 'ss_inv_abc', accept: () => ({ ok: false, status: 410, message: 'This invitation has expired.' }) })
  const result = await resolveSignInWorkspace(run.options)
  assert.equal(result.workspaceId, 'ws-new')
  assert.equal(run.calls.provisioned, 1)
  assert.equal(result.invitation, 'failed')
  assert.match(result.notice, /expired/i)
})

test('an invitation for a different address stops sign-in instead of silently creating a workspace', async () => {
  const run = harness({
    inviteToken: 'ss_inv_abc',
    accept: () => ({ ok: false, status: 403, message: 'This invitation was sent to other@example.test.' }),
  })
  await assert.rejects(resolveSignInWorkspace(run.options), error => {
    assert.equal(error.code, 'invite_wrong_email')
    assert.equal(error.status, 403)
    assert.equal(error.keepInvite, true)
    assert.match(error.message, /other@example\.test/)
    return true
  })
  assert.equal(run.calls.provisioned, 0)
})

test('an invitation that cannot be reached is not treated as accepted', async () => {
  const run = harness({
    inviteToken: 'ss_inv_abc',
    accept: () => ({ ok: false, status: 0, message: 'The invitation could not be accepted. Check your connection and try again.' }),
    workspace: 'ws-existing',
  })
  const result = await resolveSignInWorkspace(run.options)
  assert.equal(result.workspaceId, 'ws-existing')
  assert.match(result.notice, /connection/i)
})

test('a new account without an invitation is still provisioned a workspace', async () => {
  const run = harness()
  const result = await resolveSignInWorkspace(run.options)
  assert.equal(result.workspaceId, 'ws-new')
  assert.equal(result.invitation, 'none')
  assert.equal(run.calls.provisionName, 'New Cowork')
})

test('without provisioning rights an uninvited account is told to ask for an invitation', async () => {
  const run = harness({ inviteToken: 'ss_inv_abc', accept: () => ({ ok: false, status: 410, message: 'This invitation has expired.' }) })
  run.options.allowProvision = false
  await assert.rejects(resolveSignInWorkspace(run.options), /expired/i)
  assert.equal(run.calls.provisioned, 0)

  const plain = harness()
  plain.options.allowProvision = false
  await assert.rejects(resolveSignInWorkspace(plain.options), /not part of a workspace yet/i)
})
