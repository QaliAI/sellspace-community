/* global process, Buffer */
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'module';

const require = createRequire(import.meta.url);

// 1. Set mock env variables BEFORE any auth modules are required
process.env.SUPABASE_URL = 'https://mock.supabase.co';
process.env.SUPABASE_SERVICE_ROLE_KEY = 'mock-service-role-key';

const auth = require('../../server/auth.js');

// Store arguments captured in mock DB calls
let upsertedRecords = null;
let updatedBatchId = null;
let updatedBatchWorkspaceId = null;
let updatedBatchStatus = null;

// 2. Monkey-patch requireWorkspaceMember on auth BEFORE requiring the handler
auth.requireWorkspaceMember = async (_req, workspaceId) => {
  if (workspaceId === 'invalid-id') {
    const { ApiAuthError } = require('../../server/auth.js');
    throw new ApiAuthError(403, 'You do not have access to this workspace.');
  }

  // Mock Supabase admin client methods
  const mockAdmin = {
    from(tableName) {
      return {
        select() {
          return {
            eq() {
              // Mock returning existing leads
              if (tableName === 'leads') {
                return {
                  data: [
                    { id: 'lead-1', email: 'bruce@wayne.com', name: 'Bruce Wayne', company: 'Wayne Enterprises', history: [] }
                  ],
                  error: null
                };
              }
              return { data: [], error: null };
            }
          };
        },
        upsert(records) {
          upsertedRecords = records;
          return { error: null };
        },
        update(fields) {
          const updateBuilder = {
            error: null,
            eq(col, val) {
              if (tableName === 'import_batches') {
                if (col === 'id') updatedBatchId = val;
                if (col === 'workspace_id') updatedBatchWorkspaceId = val;
                updatedBatchStatus = fields.status;
              }
              return updateBuilder;
            }
          };
          return updateBuilder;
        }
      };
    }
  };

  return { admin: mockAdmin };
};

// 3. Now require the handler
const importHandler = require('../../api/leads/import.js');
const ingestHandler = (request, response) => {
  request.query = { ...(request.query || {}), action: 'ingest' };
  return importHandler(request, response);
};

// Mock request / response builder
function createMocks({ method = 'POST', body = {} } = {}) {
  const request = {
    method,
    headers: {
      'content-type': 'application/json',
      authorization: 'Bearer mock-session-token'
    },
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

test('ingest returns 405 for non-POST requests', async () => {
  const { request, response } = createMocks({ method: 'GET' });
  await ingestHandler(request, response);
  assert.equal(response.statusCode, 405);
});

test('ingest validates missing workspaceId or objectType', async () => {
  const { request, response } = createMocks({
    body: { objectType: 'Contacts', mappings: {}, rows: [] }
  });
  await ingestHandler(request, response);
  assert.equal(response.statusCode, 400);
  assert.match(response.payload.message, /workspaceId is required/);
});

test('ingest performs smart-merge on duplicate email and inserts new email', async () => {
  upsertedRecords = null;
  updatedBatchId = null;
  updatedBatchWorkspaceId = null;
  updatedBatchStatus = null;

  const { request, response } = createMocks({
    body: {
      workspaceId: 'c0c0c0c0-c0c0-c0c0-c0c0-c0c0c0c0c0c0',
      batchId: 'mock-batch-123',
      objectType: 'Contacts',
      mappings: {
        'Full Name': 'full_name',
        'Email Address': 'email',
        'Company Name': 'company_name',
        'Phone Number': 'phone'
      },
      rows: [
        { 'Full Name': 'Bruce Wayne Mapped', 'Email Address': 'bruce@wayne.com', 'Company Name': 'Wayne Enterprises', 'Phone Number': '555-1234' },
        { 'Full Name': 'Selina Kyle', 'Email Address': 'selina@gotham.com', 'Company Name': 'Cats Inc', 'Phone Number': '555-5678' }
      ]
    }
  });

  await ingestHandler(request, response);
  assert.equal(response.statusCode, 200);
  
  assert.equal(response.payload.status, 'success');
  assert.equal(response.payload.summary.totalProcessed, 2);
  assert.equal(response.payload.summary.insertedCount, 1); // Selina Kyle is new
  assert.equal(response.payload.summary.mergedCount, 1); // Bruce Wayne is merged

  // Verify upserted records
  assert.ok(upsertedRecords);
  assert.equal(upsertedRecords.length, 2);

  // Bruce Wayne record should retain id 'lead-1' and get new phone
  const mergedBruce = upsertedRecords.find(r => r.email === 'bruce@wayne.com');
  assert.equal(mergedBruce.id, 'lead-1');
  assert.equal(mergedBruce.phone, '555-1234');
  assert.ok(mergedBruce.history.some(h => h.action === 'Import Merged'));

  // Selina Kyle record should be new and have a generated ID starting with lead-import
  const newSelina = upsertedRecords.find(r => r.email === 'selina@gotham.com');
  assert.match(newSelina.id, /^lead-import-/);
  assert.equal(newSelina.name, 'Selina Kyle');

  // Verify import batch status update
  assert.equal(updatedBatchId, 'mock-batch-123');
  assert.equal(updatedBatchWorkspaceId, 'c0c0c0c0-c0c0-c0c0-c0c0-c0c0c0c0c0c0');
  assert.equal(updatedBatchStatus, 'Imported');
});

test('ingest Deal stage mapping works as expected', async () => {
  upsertedRecords = null;

  const { request, response } = createMocks({
    body: {
      workspaceId: 'c0c0c0c0-c0c0-c0c0-c0c0-c0c0c0c0c0c0',
      objectType: 'Deals',
      mappings: {
        'Deal Name': 'opportunity_name',
        'Deal Stage': 'stage',
        'Amount': 'amount'
      },
      rows: [
        { 'Deal Name': 'Lex Corp deal', 'Deal Stage': 'Proposal Sent', 'Amount': '$50000' }
      ]
    }
  });

  await ingestHandler(request, response);
  assert.equal(response.statusCode, 200);
  assert.ok(upsertedRecords);
  assert.equal(upsertedRecords[0].status, 'Agreement/Proposal Sent');
  assert.equal(upsertedRecords[0].customFields.amount, 50000);
});
