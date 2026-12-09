/* global process */
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'module';

const require = createRequire(import.meta.url);
const auth = require('../../server/auth.js');
const { acceptMarketingInquiry } = require('../../server/inquiries.js');

let sequence = 0;
const inserted = [];

function request() {
  sequence += 1;
  return { headers: { 'x-forwarded-for': `198.51.100.${sequence}` }, socket: {} };
}

function configure({ email, database, databaseFails = false, emailFails = false }) {
  delete process.env.VITE_SUPABASE_URL;
  if (database) {
    process.env.SUPABASE_URL = 'https://mock.supabase.co';
    process.env.SUPABASE_SERVICE_ROLE_KEY = 'mock-service-role-key';
  } else {
    delete process.env.SUPABASE_URL;
    delete process.env.SUPABASE_SERVICE_ROLE_KEY;
  }
  if (email) {
    process.env.RESEND_API_KEY = 'mock-resend-key';
    process.env.RESEND_FROM_EMAIL = 'inquiries@example.test';
    process.env.LEAD_NOTIFY_EMAIL = 'operator@example.test';
  } else {
    delete process.env.RESEND_API_KEY;
    delete process.env.RESEND_FROM_EMAIL;
    delete process.env.LEAD_NOTIFY_EMAIL;
  }

  inserted.length = 0;
  auth.createAdminClient = () => ({
    from: () => ({
      insert: async (row) => {
        if (databaseFails) return { error: { message: 'insert failed' } };
        inserted.push(row);
        return { error: null };
      },
    }),
  });
  globalThis.fetch = async () => ({ ok: !emailFails });
}

const fields = { name: 'Grace', email: 'grace@example.com', company: 'Hopper Space', message: 'Need a tour' };

test('database and email accepted: both channels, wording does not promise inbox delivery', async () => {
  configure({ email: true, database: true });
  const result = await acceptMarketingInquiry(request(), fields);
  assert.equal(result.status, 200);
  assert.deepEqual(result.body.channels, ['email', 'database']);
  assert.equal(inserted.length, 1);
  assert.equal(inserted[0].delivery_channel, 'email+database');
  assert.match(result.body.message, /does not confirm it reached an inbox/);
  assert.doesNotMatch(result.body.message, /was saved and emailed/);
});

test('database only: saved, and the message says no email was sent', async () => {
  configure({ email: false, database: true });
  const result = await acceptMarketingInquiry(request(), fields);
  assert.equal(result.status, 200);
  assert.deepEqual(result.body.channels, ['database']);
  assert.match(result.body.message, /No email notification was sent/);
});

test('email only: the message does not say the request was saved', async () => {
  configure({ email: true, database: false });
  const result = await acceptMarketingInquiry(request(), fields);
  assert.equal(result.status, 200);
  assert.equal(result.body.delivered, true);
  assert.deepEqual(result.body.channels, ['email']);
  assert.equal(inserted.length, 0);
  assert.match(result.body.message, /not saved to the database/);
  assert.doesNotMatch(result.body.message, /Your request was saved/);
});

test('email only because the database insert failed behaves the same', async () => {
  configure({ email: true, database: true, databaseFails: true });
  const result = await acceptMarketingInquiry(request(), fields);
  assert.deepEqual(result.body.channels, ['email']);
  assert.match(result.body.message, /not saved to the database/);
});

test('neither channel: 503 and not delivered', async () => {
  configure({ email: false, database: false });
  const result = await acceptMarketingInquiry(request(), fields);
  assert.equal(result.status, 503);
  assert.equal(result.body.delivered, false);
  assert.equal(result.body.channels, undefined);
  assert.match(result.body.message, /Nothing was saved or emailed/);
});

test('email provider rejects and no database: not delivered', async () => {
  configure({ email: true, database: false, emailFails: true });
  const result = await acceptMarketingInquiry(request(), fields);
  assert.equal(result.status, 503);
  assert.equal(result.body.delivered, false);
});

test('an API key alone cannot send a self-hosted inquiry to a default address', async (t) => {
  configure({ email: true, database: true });
  delete process.env.LEAD_NOTIFY_EMAIL;
  const deliver = t.mock.method(globalThis, 'fetch', async () => ({ ok: true }));
  const result = await acceptMarketingInquiry(request(), fields);
  assert.deepEqual(result.body.channels, ['database']);
  assert.equal(deliver.mock.callCount(), 0);
});

test('a network failure delivering email leaves database capture available', async () => {
  configure({ email: true, database: true });
  globalThis.fetch = async () => { throw new Error('provider unavailable'); };
  const result = await acceptMarketingInquiry(request(), fields);
  assert.deepEqual(result.body.channels, ['database']);
});
