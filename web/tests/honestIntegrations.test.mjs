/* global Buffer, process, URLSearchParams */
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'module';

const require = createRequire(import.meta.url);
const auth = require('../../server/auth.js');
let vault;

auth.requireWorkspaceMember = async (_request, workspaceId) => ({
  admin: {
    from() {
      return {
        update: () => ({ eq: async () => ({ error: null }) }),
        select() {
          return {
            eq() {
              return {
                maybeSingle: async () => ({ data: vault || null, error: null }),
              };
            },
          };
        },
      };
    },
  },
  user: { id: 'user-1' },
  workspaceId,
  membership: { role: 'owner' },
});

const syncHandler = require('../../api/sync.js');
const smsHandler = require('../../api/twilio/send-sms.js');
const stripeHandler = require('../../api/stripe.js');
const minerHandler = require('../../api/opportunity-miner.js');
const registerDomain = require('../../api/domains/register.js');

function createMocks(body, url = '/api/test') {
  const request = {
    method: 'POST',
    url,
    headers: { 'content-type': 'application/json', authorization: 'Bearer session' },
    on(event, callback) {
      if (event === 'data') callback(Buffer.from(JSON.stringify(body)));
      if (event === 'end') callback();
      return this;
    },
  };
  const response = {
    statusCode: 200,
    payload: null,
    setHeader() { return this; },
    status(code) { this.statusCode = code; return this; },
    json(data) { this.payload = data; return this; },
  };
  return { request, response };
}

test('provider sync does not invent inventory or members', async () => {
  const { request, response } = createMocks(
    { workspaceId: 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', clientId: 'mock' },
    '/api/sync?provider=officernd',
  );
  await syncHandler(request, response);
  assert.equal(response.statusCode, 501);
  assert.equal(response.payload.persisted, false);
  assert.equal(response.payload.simulated, false);
  const serialized = JSON.stringify(response.payload);
  assert.equal(serialized.includes('Alice Smith'), false);
  assert.equal(serialized.includes('Office 401'), false);
});

test('missing Twilio credentials do not report a sent message', async () => {
  const { request, response } = createMocks({
    workspaceId: 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',
    to: '+15555550123',
    message: 'Tour tomorrow',
  });
  await smsHandler(request, response);
  assert.equal(response.statusCode, 503);
  assert.equal(response.payload.delivered, false);
  assert.equal(response.payload.sid, null);
});

test('missing Stripe credentials do not return a checkout.stripe.com URL', async () => {
  const { request, response } = createMocks({
    workspaceId: 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',
    leadId: 'lead-1',
    amount: 1200,
  });
  await stripeHandler(request, response);
  assert.equal(response.statusCode, 503);
  assert.equal(response.payload.url, null);
  assert.equal(response.payload.checkoutUrl, undefined);
  assert.doesNotMatch(JSON.stringify(response.payload), /checkout[.]stripe[.]com/i);
});

test('Community Edition does not create a SellSpace subscription checkout', async () => {
  const { request, response } = createMocks(
    { workspaceId: 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', planTier: 'Growth', price: 499 },
    '/api/stripe?action=subscription',
  );
  await stripeHandler(request, response);
  assert.equal(response.statusCode, 410);
  assert.equal(response.payload.url, null);
});

test('Stripe redirects to the configured self-host and needs an explicit app origin', async (t) => {
  const previousAppUrl = process.env.APP_URL;
  t.after(() => {
    vault = undefined;
    if (previousAppUrl === undefined) delete process.env.APP_URL;
    else process.env.APP_URL = previousAppUrl;
  });
  vault = { stripe_secret_key: 'sk_example_fixture' };
  const send = t.mock.method(globalThis, 'fetch', async (_url, options) => {
    const body = new URLSearchParams(options.body);
    assert.equal(body.get('success_url'), 'https://crm.example.test/app?stripe_success=true');
    assert.equal(body.get('cancel_url'), 'https://crm.example.test/app?stripe_cancel=true');
    return { ok: true, json: async () => ({ url: 'https://checkout.stripe.com/example' }) };
  });
  const call = () => createMocks({ workspaceId: 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', leadId: 'lead-1', amount: 1200 });
  delete process.env.APP_URL;
  const withoutOrigin = call();
  await stripeHandler(withoutOrigin.request, withoutOrigin.response);
  assert.equal(withoutOrigin.response.statusCode, 503);
  assert.equal(send.mock.callCount(), 0);

  process.env.APP_URL = 'https://crm.example.test/';
  const withOrigin = call();
  await stripeHandler(withOrigin.request, withOrigin.response);
  assert.equal(withOrigin.response.statusCode, 200);
  assert.equal(send.mock.callCount(), 1);
});

test('news and filing prospecting does not invent companies', async () => {
  const { request, response } = createMocks({ action: 'rss_fetch' });
  await minerHandler(request, response);
  assert.equal(response.statusCode, 501);
  assert.deepEqual(response.payload.signals, []);
  assert.equal(JSON.stringify(response.payload).includes('Vance Financial'), false);
});

test('custom domains use operator-supplied DNS settings and do not claim DNS is provisioned', async (t) => {
  const names = ['VERCEL_ACCESS_TOKEN', 'VERCEL_PROJECT_ID', 'VERCEL_DOMAIN_CNAME_TARGET'];
  const original = Object.fromEntries(names.map(name => [name, process.env[name]]));
  t.after(() => {
    for (const name of names) {
      if (original[name] === undefined) delete process.env[name];
      else process.env[name] = original[name];
    }
  });
  for (const name of names) delete process.env[name];
  const fetch = t.mock.method(globalThis, 'fetch', async () => ({ ok: true, json: async () => ({}) }));
  const requestBody = { workspaceId: 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', customDomain: 'crm.example.test' };
  const defaultInstall = createMocks(requestBody);
  await registerDomain(defaultInstall.request, defaultInstall.response);
  assert.equal(defaultInstall.response.payload.dnsInstructions.pointsTo, null);
  assert.equal(fetch.mock.callCount(), 0);

  process.env.VERCEL_ACCESS_TOKEN = 'fixture-token';
  process.env.VERCEL_PROJECT_ID = 'fixture-project';
  process.env.VERCEL_DOMAIN_CNAME_TARGET = 'dns.example.test';
  const configuredInstall = createMocks(requestBody);
  await registerDomain(configuredInstall.request, configuredInstall.response);
  assert.equal(configuredInstall.response.payload.dnsInstructions.pointsTo, 'dns.example.test');
  assert.equal(configuredInstall.response.payload.vercelAllocation, true);
  assert.equal(configuredInstall.response.payload.dnsProvisioned, false);
  assert.equal(fetch.mock.callCount(), 1);
});
