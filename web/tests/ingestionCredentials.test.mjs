/* global Buffer */
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'module';

const require = createRequire(import.meta.url);
const auth = require('../../server/auth.js');

const stored = [];
const updates = [];

auth.requireWorkspaceMember = async (request, workspaceId) => {
  if (!request.headers.authorization) {
    throw new auth.ApiAuthError(401, 'Authentication is required.');
  }
  if (workspaceId === 'denied') {
    throw new auth.ApiAuthError(403, 'You do not have access to this workspace.');
  }
  return {
    admin: {
      from(table) {
        return {
          select() {
            return {
              eq() {
                return Promise.resolve({
                  data: stored.filter((row) => row.workspace_id === workspaceId).map((row) => ({
                    id: row.id,
                    name: row.name,
                    token_prefix: row.token_prefix,
                    location_id: row.location_id,
                    created_at: row.created_at,
                    last_used_at: row.last_used_at,
                    revoked_at: row.revoked_at,
                    expires_at: row.expires_at,
                  })),
                  error: null,
                });
              },
            };
          },
          insert(row) {
            if (table === 'ingestion_credentials') stored.push(row);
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
                updates.push({ fields, filters });
                return Promise.resolve({ error: null }).then(onFulfilled, onRejected);
              },
            };
            return builder;
          },
        };
      },
    },
    user: { id: 'user-1' },
    workspaceId,
    membership: { role: 'owner' },
  };
};

const handler = require('../../api/vault.js');

function createMocks({ method = 'POST', url = '/api/vault?action=ingestion-credentials', body = {}, authorization = 'Bearer session' } = {}) {
  const request = {
    method,
    url,
    headers: { 'content-type': 'application/json', authorization },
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

test('creating a credential returns the token once and stores only a hash', async () => {
  const workspaceId = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa';
  const { request, response } = createMocks({
    url: `/api/vault?action=ingestion-credentials&workspaceId=${workspaceId}`,
    body: { name: 'Website form', locationId: 'loc-a' },
  });
  await handler(request, response);
  assert.equal(response.statusCode, 201);
  assert.match(response.payload.token, /^ss_ing_[A-Za-z0-9_-]{43}$/);
  assert.equal(stored.length, 1);
  assert.equal(stored[0].token_hash.length, 64);
  assert.equal(JSON.stringify(stored[0]).includes(response.payload.token), false);
  assert.equal(Object.hasOwn(response.payload, 'token_hash'), false);
});

test('listing credentials does not return the token or its hash', async () => {
  const workspaceId = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa';
  const { request, response } = createMocks({
    method: 'GET',
    url: `/api/vault?action=ingestion-credentials&workspaceId=${workspaceId}`,
  });
  await handler(request, response);
  assert.equal(response.statusCode, 200);
  const serialized = JSON.stringify(response.payload);
  const listed = response.payload.credentials[0];
  assert.equal(serialized.includes('token_hash'), false);
  assert.equal(serialized.includes(stored[0].token_hash), false);
  assert.equal(Object.hasOwn(listed, 'token'), false);
  assert.equal(listed.token_prefix.length, 12);
  assert.equal(/^ss_ing_[A-Za-z0-9_-]{43}$/.test(listed.token_prefix), false);
});

test('a non-member cannot create a credential', async () => {
  const { request, response } = createMocks({
    url: '/api/vault?action=ingestion-credentials&workspaceId=denied',
    body: { name: 'Intruder' },
  });
  await handler(request, response);
  assert.equal(response.statusCode, 403);
});

test('owners can revoke a credential in their workspace', async () => {
  const workspaceId = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa';
  const { request, response } = createMocks({
    url: `/api/vault?action=ingestion-credentials&workspaceId=${workspaceId}`,
    body: { action: 'revoke', credentialId: stored[0].id },
  });
  await handler(request, response);
  assert.equal(response.statusCode, 200);
  assert.equal(response.payload.revoked, true);
  assert.equal(updates.some((update) => update.fields.revoked_at), true);
});
