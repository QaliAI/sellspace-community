/* global process, Buffer, global */
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'module';

const require = createRequire(import.meta.url);
const auth = require('../../server/auth.js');

delete process.env.APOLLO_API_KEY;

auth.requireWorkspaceMember = async () => ({
  admin: {},
  user: { id: 'user-1' },
  workspaceId: 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',
  membership: { role: 'owner' },
});

const handler = require('../../api/leads/import.js');

function createMocks(body, url = '/api/leads/enrich') {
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

test('enrichment ignores a caller-supplied API key and does not invent a profile', async () => {
  const originalFetch = global.fetch;
  let called = false;
  global.fetch = async () => {
    called = true;
    throw new Error('enrichment provider should not be called');
  };
  try {
    const { request, response } = createMocks({
      workspaceId: 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',
      email: 'ada@example.com',
      company: 'Example Studio',
      apiKey: 'caller-supplied-key',
    });
    await handler(request, response);
    assert.equal(called, false);
    assert.equal(response.statusCode, 501);
    assert.equal(response.payload.enrichment, null);
    assert.equal(response.payload.simulated, false);
    const serialized = JSON.stringify(response.payload);
    assert.equal(serialized.includes('caller-supplied-key'), false);
    assert.equal(serialized.includes('coffee'), false);
    assert.equal(serialized.includes('Apollo Adapter'), false);
  } finally {
    global.fetch = originalFetch;
  }
});

test('a configured enrichment provider returns only provider fields', async () => {
  process.env.APOLLO_API_KEY = 'server-side-key';
  const originalFetch = global.fetch;
  global.fetch = async () => ({
    ok: true,
    json: async () => ({
      organization: {
        name: 'Example Studio',
        industry: 'Design',
        estimated_num_employees: 6,
        short_description: 'A design studio.',
        website_url: 'https://example.com',
        linkedin_url: null,
        logo_url: null,
      },
    }),
  });
  try {
    const { request, response } = createMocks({
      workspaceId: 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',
      domain: 'example.com',
      apiKey: 'caller-supplied-key',
    });
    await handler(request, response);
    assert.equal(response.statusCode, 200);
    assert.equal(response.payload.provider, 'apollo');
    assert.equal(response.payload.simulated, false);
    assert.equal(response.payload.enrichment.name, 'Example Studio');
    assert.equal(response.payload.enrichment.industry, 'Design');
    assert.equal(Object.hasOwn(response.payload.enrichment, 'coffeePreference'), false);
    assert.equal(JSON.stringify(response.payload).includes('caller-supplied-key'), false);
  } finally {
    delete process.env.APOLLO_API_KEY;
    global.fetch = originalFetch;
  }
});
