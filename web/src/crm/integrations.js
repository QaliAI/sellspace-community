// One honest status model for every integration surface in the CRM.
//
// Rule: saving a credential never makes an integration "connected". Only a
// successful, server-side verification could do that, and no provider in this
// release has one, so "Connected and verified" is reserved and unused for
// provider APIs. web/tests/integrationStates.test.mjs holds this in place.

export const INTEGRATION_STATES = {
  not_configured: { label: 'Not configured', tone: 'muted', description: 'Nothing has been set up.' },
  config_required: { label: 'Configuration required', tone: 'warn', description: 'Needs server settings or credentials before it can work.' },
  configured_unverified: { label: 'Configured, unverified', tone: 'info', description: 'Credentials are stored on the server. SellSpace has not confirmed they work.' },
  connected_verified: { label: 'Connected and verified', tone: 'ok', description: 'A server-side check succeeded.' },
  error: { label: 'Error', tone: 'danger', description: 'The last attempt failed.' },
  demo_only: { label: 'Demo only', tone: 'muted', description: 'Shown with sample data in the demo. Not a working connection.' },
  available_csv: { label: 'Available through CSV', tone: 'accent', description: 'No live connection. Export from the provider and import the CSV.' },
  coming_later: { label: 'Coming later', tone: 'muted', description: 'Not built in this release.' },
}

// kind:
//   'provider'  external system with stored credentials but no live sync built
//   'action'    SellSpace can call the provider for a single user action
//   'native'    built into SellSpace, no third party needed
//   'csv'       CSV import path only
//   'none'      not built
export const INTEGRATIONS = [
  {
    id: 'officernd', name: 'OfficeRnD', category: 'Workspace platform', kind: 'provider', vaultKey: 'officerndConnected',
    works: 'Preview OfficeRnD resources by organization slug with a read-only OAuth scope. Review each space before adding it.',
    alternative: 'Export members or leads from OfficeRnD and use Import & Migration (OfficeRnD field mapping included).',
    fees: 'OfficeRnD subscription and API access are billed by OfficeRnD.',
  },
  {
    id: 'nexudus', name: 'Nexudus', category: 'Workspace platform', kind: 'provider', vaultKey: 'nexudusConnected',
    works: 'Preview Nexudus resources using a bearer token with resource read access. Replace expired tokens here.',
    alternative: 'Export a CSV from Nexudus and use Import & Migration.',
    fees: 'Nexudus subscription is billed by Nexudus.',
  },
  {
    id: 'deskworks', name: 'Satellite Deskworks', category: 'Workspace platform', kind: 'provider', vaultKey: 'deskworksConnected',
    works: 'Requires a site-specific JSON inventory feed pinned in DESKWORKS_INVENTORY_URL. Use CSV if your site has no compatible feed.',
    alternative: 'Export a CSV and use Import & Migration.',
    fees: 'Deskworks subscription is billed by Deskworks.',
  },
  {
    id: 'kisi', name: 'Kisi access control', category: 'Access control', kind: 'provider', vaultKey: 'kisiConnected',
    works: 'Check that your key can read the selected Kisi place. SellSpace sends no door or access commands.',
    alternative: 'Manage access in Kisi directly.',
    fees: 'Kisi hardware and subscription are billed by Kisi.',
  },
  {
    id: 'hubspot-csv', name: 'HubSpot', category: 'CRM migration', kind: 'csv',
    works: 'CSV import with a HubSpot field mapping, duplicate detection and rollback.',
    alternative: 'Export contacts or deals from HubSpot as CSV.',
    fees: 'None from SellSpace.',
  },
  {
    id: 'pipedrive-csv', name: 'Pipedrive', category: 'CRM migration', kind: 'csv',
    works: 'CSV import with column mapping, duplicate detection and rollback.',
    alternative: 'Export people or deals from Pipedrive as CSV.',
    fees: 'None from SellSpace.',
  },
  {
    id: 'generic-csv', name: 'Any spreadsheet', category: 'CRM migration', kind: 'csv',
    works: 'CSV import with column mapping, duplicate detection and rollback.',
    alternative: 'Save the sheet as CSV.',
    fees: 'None.',
  },
  {
    id: 'website', name: 'Website lead form', category: 'Lead capture', kind: 'native',
    works: 'POST /api/webhooks/leads with a workspace ingestion credential. Credentials are hashed, revocable, rate limited, and requests can carry an Idempotency-Key.',
    alternative: 'Add leads manually or by CSV.',
    fees: 'None from SellSpace. Hosting costs are yours.',
    requires: 'SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY on the server, plus migration 20261019120000.',
  },
  {
    id: 'zapier', name: 'Zapier and webhooks', category: 'Automation', kind: 'native',
    works: 'Inbound: Zapier can post leads to the website lead endpoint with an ingestion credential. Outbound: CRM events can be posted to a webhook URL you provide.',
    alternative: 'CSV import.',
    fees: 'Zapier plans are billed by Zapier.',
  },
  {
    id: 'twilio', name: 'Twilio SMS', category: 'Messaging', kind: 'action', vaultKey: 'twilioConnected',
    works: 'Sends a single SMS that a staff member types and clicks Send on. Nothing is sent automatically. Delivery is not confirmed back to SellSpace.',
    alternative: 'Copy the reply draft and send it from your phone.',
    fees: 'Twilio charges per message and per number.',
  },
  {
    id: 'stripe', name: 'Stripe member deposits', category: 'Payments', kind: 'action', vaultKey: 'stripeConnected',
    works: 'Creates a Stripe Checkout link for a deposit when a staff member asks for one. SellSpace does not confirm payment; staff mark deposits paid by hand.',
    alternative: 'Collect deposits in your existing billing system.',
    fees: 'Stripe processing fees apply. SellSpace itself is free and has no paid checkout.',
  },
  {
    id: 'calendar', name: 'Google or Outlook calendar', category: 'Scheduling', kind: 'native',
    works: 'Subscribe by URL under Tours for one-way schedule updates without customer details.',
    alternative: 'Add the tour to your calendar yourself.',
    fees: 'None.',
  },
  {
    id: 'enrichment', name: 'Organization enrichment', category: 'Data', kind: 'action',
    works: 'Looks up company details for one lead when a server-side enrichment key is set. Nothing is filled in when it is not.',
    alternative: 'Enter company details by hand.',
    fees: 'Billed by the enrichment provider.',
    requires: 'APOLLO_API_KEY on the server.',
  },
  {
    id: 'ai', name: 'AI model provider', category: 'AI', kind: 'none',
    works: 'Not connected in this release. Reply drafts are templates filled from stored lead fields; the CoPilot rules preview runs locally and does not call a model.',
    alternative: 'Write replies yourself.',
    fees: 'None.',
  },
]

// State for one integration given what the server reported. `vault` is the
// connections object from GET /api/vault (booleans only, never secrets).
export function integrationState(integration, { vault = null, isSandbox = false } = {}) {
  if (integration.kind === 'csv') return 'available_csv'
  if (integration.kind === 'none') return 'coming_later'
  if (integration.id === 'calendar') return isSandbox ? 'demo_only' : 'config_required'
  if (integration.kind === 'native') return isSandbox ? 'demo_only' : 'config_required'
  if (isSandbox) return 'demo_only'
  const stored = Boolean(integration.vaultKey && vault && vault[integration.vaultKey] === true)
  if (integration.kind === 'provider') return stored ? 'configured_unverified' : 'available_csv'
  return stored ? 'configured_unverified' : 'not_configured'
}

export function stateMeta(state) {
  return INTEGRATION_STATES[state] || INTEGRATION_STATES.not_configured
}
