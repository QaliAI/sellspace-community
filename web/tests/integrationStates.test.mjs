// Holds the integration status model honest: storing a credential must never
// read as "connected", and nothing in this release claims a verified connection.
import test from 'node:test'
import assert from 'node:assert/strict'
import { INTEGRATIONS, integrationState, stateMeta } from '../src/crm/integrations.js'

const byId = id => INTEGRATIONS.find(item => item.id === id)

test('a stored credential is "configured, unverified", never connected', () => {
  for (const id of ['officernd', 'nexudus', 'deskworks', 'kisi', 'twilio', 'stripe']) {
    const integration = byId(id)
    const state = integrationState(integration, { vault: { [integration.vaultKey]: true } })
    assert.equal(state, 'configured_unverified', id)
    assert.doesNotMatch(stateMeta(state).label, /^connected/i)
  }
})

test('no integration reports a verified connection in any input combination', () => {
  const allTrue = Object.fromEntries(INTEGRATIONS.filter(item => item.vaultKey).map(item => [item.vaultKey, true]))
  for (const integration of INTEGRATIONS) {
    for (const options of [{}, { vault: allTrue }, { vault: allTrue, isSandbox: true }, { isSandbox: true }]) {
      assert.notEqual(integrationState(integration, options), 'connected_verified', integration.id)
    }
  }
})

test('workspace platforms without credentials point to CSV import, not to a sync', () => {
  for (const id of ['officernd', 'nexudus', 'deskworks', 'hubspot-csv', 'pipedrive-csv', 'generic-csv']) {
    assert.equal(integrationState(byId(id), { vault: {} }), 'available_csv', id)
  }
})

test('the demo workspace never shows a working connection', () => {
  for (const integration of INTEGRATIONS) {
    const state = integrationState(integration, { isSandbox: true, vault: { stripeConnected: true } })
    assert.ok(['demo_only', 'available_csv', 'coming_later'].includes(state), `${integration.id}: ${state}`)
  }
})

test('calendar requires configuration and AI remains unavailable, and every entry explains itself', () => {
  assert.equal(integrationState(byId('calendar')), 'config_required')
  assert.equal(integrationState(byId('ai')), 'coming_later')
  for (const integration of INTEGRATIONS) {
    for (const field of ['works', 'alternative', 'fees']) {
      assert.ok(typeof integration[field] === 'string' && integration[field].trim().length > 0, `${integration.id}.${field} missing`)
    }
  }
})
