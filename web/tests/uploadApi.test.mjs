/* global process, Buffer */
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'module';

const require = createRequire(import.meta.url);

// 1. Set mock env variables BEFORE any auth modules are required
process.env.SUPABASE_URL = 'https://mock.supabase.co';
process.env.SUPABASE_SERVICE_ROLE_KEY = 'mock-service-role-key';

const auth = require('../../server/auth.js');

// 2. Monkey-patch requireWorkspaceMember on auth BEFORE requiring the handler
auth.requireWorkspaceMember = async (_req, workspaceId) => {
  if (workspaceId === 'invalid-id') {
    const { ApiAuthError } = require('../../server/auth.js');
    throw new ApiAuthError(403, 'You do not have access to this workspace.');
  }
  return {
    admin: {
      from() {
        return {
          insert() {
            return {
              select() {
                return {
                  single() {
                    return {
                      data: { id: 'mock-batch-uuid', created_at: '2026-06-03T18:00:00.000Z' },
                      error: null
                    };
                  }
                };
              }
            };
          }
        };
      }
    }
  };
};

// 3. Now require the handler (so it grabs the patched version)
const importHandler = require('../../api/leads/import.js');
const uploadHandler = (request, response) => {
  request.query = { ...(request.query || {}), action: 'upload' };
  return importHandler(request, response);
};

// Mock request / response builder
function createMocks({ method = 'POST', body = {}, query = {}, headers = {} } = {}) {
  const request = {
    method,
    headers: {
      'content-type': 'application/json',
      authorization: 'Bearer mock-session-token',
      ...headers
    },
    query,
    on(event, callback) {
      if (event === 'data') {
        callback(Buffer.from(JSON.stringify(body)));
      }
      if (event === 'end') {
        callback();
      }
      return this;
    }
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
    }
  };

  return { request, response };
}

test('upload handler returns 405 for non-POST requests', async () => {
  const { request, response } = createMocks({ method: 'GET' });
  await uploadHandler(request, response);
  assert.equal(response.statusCode, 405);
  assert.equal(response.payload.error, 'Method not allowed');
});

test('upload handler returns 400 if workspaceId is missing', async () => {
  const { request, response } = createMocks({
    body: { fileName: 'test.csv', fileContent: 'a,b,c' }
  });
  await uploadHandler(request, response);
  assert.equal(response.statusCode, 400);
  assert.match(response.payload.message, /workspaceId is required/);
});

test('upload handler returns 400 if fileName or fileContent is missing', async () => {
  const { request, response } = createMocks({
    body: { workspaceId: 'c0c0c0c0-c0c0-c0c0-c0c0-c0c0c0c0c0c0', fileName: 'test.csv' }
  });
  await uploadHandler(request, response);
  assert.equal(response.statusCode, 400);
  assert.match(response.payload.message, /fileName and fileContent are required/);
});

test('upload handler returns 403 if workspace authorization fails', async () => {
  const { request, response } = createMocks({
    body: {
      workspaceId: 'invalid-id',
      fileName: 'test.csv',
      fileContent: 'Name,Email,Company\nBob Vance,bob@vance.com,Vance'
    }
  });
  await uploadHandler(request, response);
  assert.equal(response.statusCode, 403);
  assert.equal(response.payload.error, 'Forbidden');
});

test('upload handler parses CSV headers, row counts, platforms, and seeds batches successfully', async () => {
  const csv = 'Deal Name,Associated Company,Email Address,Deal Owner,Pipeline Step\nBob Vance Office Tour,Vance Refrigeration,bob@vance.com,Bob Vance,Tour Scheduled';
  const { request, response } = createMocks({
    body: {
      workspaceId: 'c0c0c0c0-c0c0-c0c0-c0c0-c0c0c0c0c0c0',
      fileName: 'hubspot-leads.csv',
      fileContent: csv
    }
  });

  await uploadHandler(request, response);
  assert.equal(response.statusCode, 200);
  assert.equal(response.payload.status, 'success');
  assert.equal(response.payload.rowCount, 1);
  assert.equal(response.payload.platform, 'HubSpot');
  assert.deepEqual(response.payload.headers, ['Deal Name', 'Associated Company', 'Email Address', 'Deal Owner', 'Pipeline Step']);
  assert.equal(response.payload.preview.length, 1);
  assert.equal(response.payload.preview[0]['Email Address'], 'bob@vance.com');
  assert.equal(response.payload.batchId, 'mock-batch-uuid');
});
