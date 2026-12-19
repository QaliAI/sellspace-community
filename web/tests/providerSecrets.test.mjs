import process from 'node:process'
import test from 'node:test'
import assert from 'node:assert/strict'
import { randomBytes } from 'node:crypto'
import secrets from '../../server/providerSecrets.js'

test('provider settings require a key and round-trip only for their workspace and field', () => {
  const old = process.env.SELLSPACE_VAULT_KEY
  try {
    const row = { workspace_id: 'alpha', twilio_auth_token: 'sample' }
    delete process.env.SELLSPACE_VAULT_KEY
    assert.throws(() => secrets.sealVault(row))
    process.env.SELLSPACE_VAULT_KEY = randomBytes(32).toString('base64')
    const saved = secrets.sealVault(row)
    assert.notEqual(saved.twilio_auth_token, row.twilio_auth_token)
    assert.equal(secrets.openSecret('alpha', 'twilio_auth_token', saved.twilio_auth_token), 'sample')
    assert.throws(() => secrets.openSecret('beta', 'twilio_auth_token', saved.twilio_auth_token))
    assert.throws(() => secrets.openSecret('alpha', 'wrong_field', saved.twilio_auth_token))
  } finally {
    if (old === undefined) delete process.env.SELLSPACE_VAULT_KEY
    else process.env.SELLSPACE_VAULT_KEY = old
  }
})
