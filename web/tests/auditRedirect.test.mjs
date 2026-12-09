/* global process, Buffer */
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'module';

const require = createRequire(import.meta.url);
const auth = require('../../server/auth.js');
const handler = require('../../api/revenue-leak-audit.js');

let sequence = 0;

function formPost() {
  sequence += 1;
  const body = 'email=ada%40example.com&company=Analytical+Engines';
  const request = {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded', 'x-forwarded-for': `203.0.113.${sequence}` },
    socket: {},
    on(event, callback) {
      if (event === 'data') callback(Buffer.from(body));
      if (event === 'end') callback();
      return this;
    },
  };
  const response = {
    statusCode: 200,
    headers: {},
    setHeader() { return this; },
    status(code) { this.statusCode = code; return this; },
    json(data) { this.payload = data; return this; },
    writeHead(code, headers) { this.statusCode = code; this.headers = headers; return this; },
    end() { return this; },
  };
  return { request, response };
}

function configure({ email, database }) {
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
  auth.createAdminClient = () => ({ from: () => ({ insert: async () => ({ error: null }) }) });
  globalThis.fetch = async () => ({ ok: true });
}

test('form post redirect carries only the channels that succeeded', async () => {
  for (const [flags, expected] of [
    [{ email: true, database: true }, 'email%2Cdatabase'],
    [{ email: false, database: true }, 'database'],
    [{ email: true, database: false }, 'email'],
  ]) {
    configure(flags);
    const { request, response } = formPost();
    await handler(request, response);
    assert.equal(response.statusCode, 303);
    assert.equal(response.headers.Location, `/coworking-revenue-leak-audit?submitted=1&channels=${expected}`);
  }
});

test('form post redirect reports a failure when nothing was stored or sent', async () => {
  configure({ email: false, database: false });
  const { request, response } = formPost();
  await handler(request, response);
  assert.equal(response.statusCode, 303);
  assert.equal(response.headers.Location, '/coworking-revenue-leak-audit?error=not_delivered');
});
