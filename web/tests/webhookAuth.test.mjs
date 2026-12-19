/* global process, Buffer */
import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { createRequire } from 'module';

const require = createRequire(import.meta.url);

process.env.SUPABASE_URL = 'https://mock.supabase.co';
process.env.SUPABASE_SERVICE_ROLE_KEY = 'mock-service-role-key';
delete process.env.VITE_SUPABASE_URL;
delete process.env.RESEND_API_KEY;

const WORKSPACE_A = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa';
const WORKSPACE_B = 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb';
const TOKEN = `ss_ing_${'a'.repeat(43)}`;
const TOKEN_HASH = crypto.createHash('sha256').update(TOKEN).digest('hex');

const state = {
  credentials: [
    {
      id: 'cred-a',
      workspace_id: WORKSPACE_A,
      location_id: 'loc-a',
      name: 'Website form',
      token_prefix: TOKEN.slice(0, 12),
      token_hash: TOKEN_HASH,
      revoked_at: null,
      expires_at: null,
    },
  ],
  events: [],
  leads: [],
  audits: [],
  inquiries: [],
};

function resetMutable() {
  state.events.length = 0;
  state.leads.length = 0;
  state.audits.length = 0;
  state.inquiries.length = 0;
  state.credentials[0].revoked_at = null;
  state.credentials[0].expires_at = null;
}

function matches(row, filters) {
  return filters.every(([column, value, op]) => {
    if (op === 'gte') return String(row[column]) >= String(value);
    return row[column] === value;
  });
}

function createMockAdmin() {
  return {
    rpc(name,{p_credential,p_key,p_lead}) {
      assert.equal(name,'accept_lead_webhook');
      state.leads.push(p_lead);
      state.events.push({credential_id:p_credential, workspace_id:p_lead.workspace_id,
        idempotency_key:p_key,lead_id:p_lead.id,created_at:new Date().toISOString()});
      state.audits.push({workspace_id:p_lead.workspace_id});
      return {data:p_lead.id,error:null};
    },
    from(table) {
      const ctx = { table, filters: [], head: false };
      const api = {
        select(_columns, options) {
          ctx.head = Boolean(options && options.head);
          return api;
        },
        insert(row) {
          if (table === 'leads') state.leads.push(row);
          if (table === 'ingestion_events') state.events.push(row);
          if (table === 'audit_logs') state.audits.push(row);
          if (table === 'marketing_inquiries') state.inquiries.push(row);
          return Promise.resolve({ error: null });
        },
        update(fields) {
          const filters = [];
          const builder = {
            eq(column, value) {
              filters.push([column, value]);
              return builder;
            },
            then(onFulfilled, onRejected) {
              if (table === 'ingestion_credentials') {
                state.credentials.forEach((row) => {
                  if (matches(row, filters)) Object.assign(row, fields);
                });
              }
              return Promise.resolve({ error: null }).then(onFulfilled, onRejected);
            },
          };
          return builder;
        },
        eq(column, value) {
          ctx.filters.push([column, value]);
          return api;
        },
        gte(column, value) {
          ctx.filters.push([column, value, 'gte']);
          return api;
        },
        limit() {
          return api;
        },
        maybeSingle() {
          return Promise.resolve(lookup(ctx));
        },
        then(onFulfilled, onRejected) {
          if (ctx.head) {
            const count = state.events.filter((row) => matches(row, ctx.filters)).length;
            return Promise.resolve({ count, error: null }).then(onFulfilled, onRejected);
          }
          return Promise.resolve({ data: [], error: null }).then(onFulfilled, onRejected);
        },
      };
      return api;
    },
  };
}

function lookup(ctx) {
  if (ctx.table === 'ingestion_credentials') {
    const row = state.credentials.find((item) => matches(item, ctx.filters)) || null;
    return { data: row, error: null };
  }
  if (ctx.table === 'ingestion_events') {
    const row = state.events.find((item) => matches(item, ctx.filters)) || null;
    return { data: row, error: null };
  }
  if (ctx.table === 'locations') {
    const workspaceId = ctx.filters.find(([column]) => column === 'workspace_id')?.[1];
    const locationId = ctx.filters.find(([column]) => column === 'id')?.[1];
    if (workspaceId === WORKSPACE_A && (!locationId || locationId === 'loc-a')) {
      return { data: { id: 'loc-a' }, error: null };
    }
    return { data: null, error: null };
  }
  return { data: null, error: null };
}

const auth = require('../../server/auth.js');
auth.createAdminClient = () => createMockAdmin();
const handler = require('../../api/webhooks/leads.js');

function createMocks({ method = 'POST', url = '/api/webhooks/leads', headers = {}, body = {} } = {}) {
  const payload = typeof body === 'string' ? body : JSON.stringify(body);
  const request = {
    method,
    url,
    headers: {
      host: 'localhost',
      'content-type': 'application/json',
      ...headers,
    },
    on(event, callback) {
      if (event === 'data') callback(Buffer.from(payload));
      if (event === 'end') callback();
      return this;
    },
  };
  const response = {
    statusCode: 200,
    headers: {},
    payload: null,
    setHeader(name, value) {
      this.headers[name] = value;
      return this;
    },
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(data) {
      this.payload = data;
      return this;
    },
  };
  return { request, response };
}

test('prefix location keys are rejected and do not insert a lead', async () => {
  resetMutable();
  const { request, response } = createMocks({
    url: `/api/webhooks/leads?apiKey=loc_downtown_sec_2026&workspaceId=${WORKSPACE_A}`,
    body: { name: 'Ada Lovelace', email: 'ada@example.com', company: 'Analytical Engines' },
  });
  await handler(request, response);
  assert.equal(response.statusCode, 401);
  assert.equal(state.leads.length, 0);
  assert.equal(JSON.stringify(response.payload).includes('loc_downtown'), false);
});

test('a valid credential in the query string is rejected', async () => {
  resetMutable();
  const { request, response } = createMocks({
    url: `/api/webhooks/leads?apiKey=${TOKEN}`,
    headers: { authorization: `Bearer ${TOKEN}` },
    body: { name: 'Ada Lovelace', email: 'ada@example.com' },
  });
  await handler(request, response);
  assert.equal(response.statusCode, 401);
  assert.equal(state.leads.length, 0);
});

test('bearer prefix tokens are rejected', async () => {
  resetMutable();
  const { request, response } = createMocks({
    headers: { authorization: 'Bearer loc_downtown_sec_2026' },
    body: { name: 'Ada Lovelace', email: 'ada@example.com' },
  });
  await handler(request, response);
  assert.equal(response.statusCode, 401);
  assert.equal(state.leads.length, 0);
});

test('a valid credential inserts only into its own workspace', async () => {
  resetMutable();
  const { request, response } = createMocks({
    headers: { authorization: `Bearer ${TOKEN}` },
    body: { name: 'Ada Lovelace', email: 'ada@example.com', company: 'Analytical Engines', teamSize: 4 },
  });
  await handler(request, response);
  assert.equal(response.statusCode, 201);
  assert.equal(response.payload.persisted, true);
  assert.equal(response.payload.lead.urgencyScore, null);
  assert.equal(response.payload.lead.intentScore, null);
  assert.equal(response.payload.automationStatus.triggered, false);
  assert.equal(state.leads.length, 1);
  assert.equal(state.leads[0].workspace_id, WORKSPACE_A);
  assert.equal(state.leads[0].locationId, 'loc-a');
  assert.equal(state.leads[0].email, 'ada@example.com');
});

test('caller-supplied workspace ids cannot cross tenants', async () => {
  resetMutable();
  const { request, response } = createMocks({
    url: `/api/webhooks/leads?workspaceId=${WORKSPACE_B}`,
    headers: { authorization: `Bearer ${TOKEN}` },
    body: { name: 'Ada Lovelace', email: 'ada@example.com', workspaceId: WORKSPACE_B },
  });
  await handler(request, response);
  assert.equal(response.statusCode, 403);
  assert.equal(state.leads.length, 0);
});

test('revoked credentials are rejected', async () => {
  resetMutable();
  state.credentials[0].revoked_at = '2026-10-01T00:00:00.000Z';
  const { request, response } = createMocks({
    headers: { authorization: `Bearer ${TOKEN}` },
    body: { name: 'Ada Lovelace', email: 'ada@example.com' },
  });
  await handler(request, response);
  assert.equal(response.statusCode, 401);
  assert.equal(state.leads.length, 0);
});

test('payloads without an email are not given an invented address', async () => {
  resetMutable();
  const { request, response } = createMocks({
    headers: { authorization: `Bearer ${TOKEN}` },
    body: { conversationId: 'chat-1', message: { text: 'Need a private office', sender: { displayName: 'Pat' } } },
  });
  await handler(request, response);
  assert.equal(response.statusCode, 400);
  assert.equal(state.leads.length, 0);
});

test('idempotency keys replay the first write', async () => {
  resetMutable();
  const headers = { authorization: `Bearer ${TOKEN}`, 'idempotency-key': 'lead-form-001' };
  const first = createMocks({
    headers,
    body: { name: 'Ada Lovelace', email: 'ada@example.com' },
  });
  await handler(first.request, first.response);
  assert.equal(first.response.statusCode, 201);
  const second = createMocks({
    headers,
    body: { name: 'Ada Lovelace', email: 'ada@example.com' },
  });
  await handler(second.request, second.response);
  assert.equal(second.response.statusCode, 200);
  assert.equal(second.response.payload.replayed, true);
  assert.equal(state.leads.length, 1);
});

test('oversized webhook bodies are rejected', async () => {
  resetMutable();
  const { request, response } = createMocks({
    headers: { authorization: `Bearer ${TOKEN}`, 'content-length': '200000' },
    body: { name: 'Ada Lovelace', email: 'ada@example.com' },
  });
  await handler(request, response);
  assert.equal(response.statusCode, 413);
  assert.equal(state.leads.length, 0);
});

test('public inquiries are not reported as received when nothing durable happened', async () => {
  resetMutable();
  const previousUrl = process.env.SUPABASE_URL;
  const previousKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  delete process.env.SUPABASE_URL;
  delete process.env.SUPABASE_SERVICE_ROLE_KEY;
  delete process.env.VITE_SUPABASE_URL;
  delete process.env.RESEND_API_KEY;
  try {
    const { request, response } = createMocks({
      url: '/api/webhooks/leads?type=inquiry',
      body: { name: 'Grace', email: 'grace@example.com', company: 'Hopper Space', message: 'Need a tour' },
    });
    await handler(request, response);
    assert.equal(response.statusCode, 503);
    assert.equal(response.payload.delivered, false);
    assert.equal(state.inquiries.length, 0);
    assert.equal(state.leads.length, 0);
  } finally {
    process.env.SUPABASE_URL = previousUrl;
    process.env.SUPABASE_SERVICE_ROLE_KEY = previousKey;
  }
});

test('public inquiries can be stored without creating a CRM lead', async () => {
  resetMutable();
  const { request, response } = createMocks({
    url: '/api/webhooks/leads?type=inquiry',
    body: { name: 'Grace', email: 'grace@example.com', company: 'Hopper Space', message: 'Need a tour' },
  });
  await handler(request, response);
  assert.equal(response.statusCode, 200);
  assert.equal(response.payload.delivered, true);
  assert.deepEqual(response.payload.channels, ['database']);
  assert.equal(state.inquiries.length, 1);
  assert.equal(state.leads.length, 0);
  assert.equal(state.inquiries[0].email, 'grace@example.com');
});
