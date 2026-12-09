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
  return { admin: {} };
};

// 3. Now require the handler
const importHandler = require('../../api/leads/import.js');
const stagePreviewHandler = (request, response) => {
  request.query = { ...(request.query || {}), action: 'stage-preview' };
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

test('stage-preview returns 405 for non-POST requests', async () => {
  const { request, response } = createMocks({ method: 'GET' });
  await stagePreviewHandler(request, response);
  assert.equal(response.statusCode, 405);
});

test('stage-preview validates missing workspaceId or objectType', async () => {
  const { request, response } = createMocks({
    body: { objectType: 'Contacts', mappings: {}, rows: [] }
  });
  await stagePreviewHandler(request, response);
  assert.equal(response.statusCode, 400);
  assert.match(response.payload.message, /workspaceId is required/);
});

test('stage-preview Contacts mapping readiness check and warning generation', async () => {
  const { request, response } = createMocks({
    body: {
      workspaceId: 'c0c0c0c0-c0c0-c0c0-c0c0-c0c0c0c0c0c0',
      batchId: 'mock-batch',
      objectType: 'Contacts',
      mappings: {
        'Full Name': 'full_name',
        'Email Address': 'email',
        'Company Name': 'company_name'
      },
      rows: [
        { 'Full Name': 'Bruce Wayne', 'Email Address': 'bruce@wayne.com', 'Company Name': 'Wayne Enterprises' },
        { 'Full Name': 'Clark Kent', 'Email Address': 'clark@dailyplanet.com', 'Company Name': '' }, // missing company name
        { 'Full Name': 'Peter Parker', 'Email Address': 'invalid-email', 'Company Name': 'Daily Bugle' }, // invalid email
        { 'Full Name': '', 'Email Address': '', 'Company Name': 'Wayne Enterprises' } // skip (missing email and name)
      ],
      existingEmails: ['bruce@wayne.com'] // duplicate check
    }
  });

  await stagePreviewHandler(request, response);
  assert.equal(response.statusCode, 200);
  
  const preview = response.payload.stagedPreview;
  assert.equal(preview.objectType, 'Contacts');
  
  // Readiness check (no owner mapped, and email has some duplicates, missing company)
  assert.equal(preview.readinessStatus, 'Ready to preview'); // minimum email and name mapped
  assert.ok(preview.readinessWarnings.some(w => w.includes('Missing owner mapping')));

  // Row 1: Bruce Wayne is duplicate of existing emails
  assert.equal(preview.rowsPreview[0].eligibility, 'needs_review');
  assert.ok(preview.rowsPreview[0].warnings.some(w => w.includes('already exists in CRM')));

  // Row 2: Clark Kent is missing company name
  assert.equal(preview.rowsPreview[1].eligibility, 'needs_review');
  assert.ok(preview.rowsPreview[1].warnings.some(w => w.includes('Missing company assignment')));

  // Row 3: Peter Parker has invalid email
  assert.equal(preview.rowsPreview[2].eligibility, 'needs_review');
  assert.ok(preview.rowsPreview[2].warnings.some(w => w.includes('Invalid email address format')));

  // Row 4: Skip due to missing name and email
  assert.equal(preview.rowsPreview[3].eligibility, 'skip');

  // Summary checks
  assert.equal(preview.summary.totalRowsConsidered, 4);
  assert.equal(preview.summary.readyCount, 0); // none are fully clean/ready
  assert.equal(preview.summary.needsReviewCount, 3);
  assert.equal(preview.summary.skipCount, 1);
  assert.equal(preview.summary.duplicateWarningCount, 1);
});

test('stage-preview Deals mapping and row-level warning checks', async () => {
  const { request, response } = createMocks({
    body: {
      workspaceId: 'c0c0c0c0-c0c0-c0c0-c0c0-c0c0c0c0c0c0',
      objectType: 'Deals',
      mappings: {
        'Deal Name': 'opportunity_name',
        'Deal Stage': 'stage',
        'Amount': 'amount',
        'Close Date': 'close_date'
      },
      rows: [
        { 'Deal Name': 'Wayne Deal', 'Deal Stage': 'Closed Won', 'Amount': '$50,000', 'Close Date': '2026-06-03' },
        { 'Deal Name': 'Lex Deal', 'Deal Stage': 'Closed Lost', 'Amount': 'xyz', 'Close Date': 'invalid-date' }
      ]
    }
  });

  await stagePreviewHandler(request, response);
  assert.equal(response.statusCode, 200);

  const preview = response.payload.stagedPreview;
  assert.equal(preview.objectType, 'Deals');

  // Row 1 should be ready
  assert.equal(preview.rowsPreview[0].eligibility, 'ready');

  // Row 2 should have invalid amount and close date warnings
  assert.equal(preview.rowsPreview[1].eligibility, 'needs_review');
  assert.ok(preview.rowsPreview[1].warnings.some(w => w.includes('Invalid amount format')));
  assert.ok(preview.rowsPreview[1].warnings.some(w => w.includes('Invalid close date format')));
});

test('stage-preview Companies mapping readiness and validation checks', async () => {
  const { request, response } = createMocks({
    body: {
      workspaceId: 'c0c0c0c0-c0c0-c0c0-c0c0-c0c0c0c0c0c0',
      objectType: 'Companies',
      mappings: {
        'Company Name': 'company_name',
        'Company Size': 'size_estimate'
      },
      rows: [
        { 'Company Name': 'Stark Industries', 'Company Size': '5000' },
        { 'Company Name': '', 'Company Size': '10' }
      ]
    }
  });

  await stagePreviewHandler(request, response);
  assert.equal(response.statusCode, 200);

  const preview = response.payload.stagedPreview;
  assert.equal(preview.objectType, 'Companies');
  assert.equal(preview.readinessStatus, 'Ready to preview');

  assert.equal(preview.rowsPreview[0].eligibility, 'ready');
  assert.equal(preview.rowsPreview[1].eligibility, 'skip');
  assert.ok(preview.rowsPreview[1].warnings.some(w => w.includes('Critical: Missing company name')));
});

test('stage-preview OfficeRnD Members mapping and validation checks', async () => {
  const { request, response } = createMocks({
    body: {
      workspaceId: 'c0c0c0c0-c0c0-c0c0-c0c0-c0c0c0c0c0c0',
      objectType: 'Members',
      mappings: {
        'Member Name': 'member_name',
        'Member Email': 'member_email',
        'Membership Plan': 'plan_name',
        'Status': 'membership_status',
        'Joined Date': 'start_date'
      },
      rows: [
        { 'Member Name': 'Wanda Maximoff', 'Member Email': 'wanda@avengers.org', 'Membership Plan': 'Suite 1', 'Status': 'Active', 'Joined Date': '2026-01-01' },
        { 'Member Name': 'Vision', 'Member Email': 'vision@avengers.org', 'Membership Plan': '', 'Status': 'Active', 'Joined Date': 'invalid-date' },
        { 'Member Name': '', 'Member Email': '', 'Membership Plan': 'Dedicated', 'Status': 'Pending', 'Joined Date': '2026-02-01' }
      ]
    }
  });

  await stagePreviewHandler(request, response);
  assert.equal(response.statusCode, 200);

  const preview = response.payload.stagedPreview;
  assert.equal(preview.objectType, 'Members');
  assert.equal(preview.readinessStatus, 'Ready to preview');

  // Row 1: Wanda should be ready
  assert.equal(preview.rowsPreview[0].eligibility, 'ready');

  // Row 2: Vision should need review due to missing plan and invalid date
  assert.equal(preview.rowsPreview[1].eligibility, 'needs_review');
  assert.ok(preview.rowsPreview[1].warnings.some(w => w.includes('Missing plan name')));
  assert.ok(preview.rowsPreview[1].warnings.some(w => w.includes('Invalid start date format')));

  // Row 3: Skip due to missing identity
  assert.equal(preview.rowsPreview[2].eligibility, 'skip');
});

test('stage-preview batch duplicate email validation', async () => {
  const { request, response } = createMocks({
    body: {
      workspaceId: 'c0c0c0c0-c0c0-c0c0-c0c0-c0c0c0c0c0c0',
      objectType: 'Contacts',
      mappings: {
        'Full Name': 'full_name',
        'Email Address': 'email'
      },
      rows: [
        { 'Full Name': 'Agent Carter', 'Email Address': 'peggy@ssr.gov' },
        { 'Full Name': 'Peggy Carter', 'Email Address': 'peggy@ssr.gov' } // batch duplicate
      ]
    }
  });

  await stagePreviewHandler(request, response);
  assert.equal(response.statusCode, 200);

  const preview = response.payload.stagedPreview;
  assert.equal(preview.summary.duplicateWarningCount, 2);
  assert.equal(preview.rowsPreview[0].eligibility, 'needs_review');
  assert.ok(preview.rowsPreview[0].warnings.some(w => w.includes('Duplicate email address detected')));
  assert.equal(preview.rowsPreview[1].eligibility, 'needs_review');
  assert.ok(preview.rowsPreview[1].warnings.some(w => w.includes('Duplicate email address detected')));
});

