const {
  requireWorkspaceMember,
  handleApiError,
} = require('../../server/auth');
const { readLimitedBody, PayloadTooLargeError } = require('../../server/httpBody');

// --- HELPER FUNCTIONS ---

function readRequestBody(request) {
  return new Promise((resolve, reject) => {
    let body = '';
    request.on('data', (chunk) => { body += chunk; });
    request.on('end', () => resolve(body));
    request.on('error', reject);
  });
}

function isValidEmail(email) {
  if (!email) return false;
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

// Resilient CSV Delimited Parser matching client-side leadImport specifications
function parseDelimited(text, delimiter) {
  const rows = [];
  let field = '';
  let record = [];
  let inQuotes = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (inQuotes) {
      if (c === '"') {
        if (text[i + 1] === '"') { field += '"'; i++; } else { inQuotes = false; }
      } else {
        field += c;
      }
    } else if (c === '"') {
      inQuotes = true;
    } else if (c === delimiter) {
      record.push(field); field = '';
    } else if (c === '\n') {
      record.push(field); rows.push(record); record = []; field = '';
    } else if (c === '\r') {
      if (text[i + 1] !== '\n') { record.push(field); rows.push(record); record = []; field = ''; }
    } else {
      field += c;
    }
  }
  if (field.length > 0 || record.length > 0) { record.push(field); rows.push(record); }
  return rows;
}

function detectDelimiter(headerLine) {
  const candidates = [',', '\t', ';', '|'];
  let best = ',';
  let bestCount = -1;
  for (const d of candidates) {
    let count = 0, inQ = false;
    for (let i = 0; i < headerLine.length; i++) {
      const c = headerLine[i];
      if (c === '"') inQ = !inQ;
      else if (c === d && !inQ) count++;
    }
    if (count > bestCount) { bestCount = count; best = d; }
  }
  return best;
}

function detectPlatform(headers) {
  const h = headers.map(s => String(s || '').toLowerCase().replace(/[^a-z0-9]/g, ''));
  const has = (term) => h.includes(term.toLowerCase().replace(/[^a-z0-9]/g, ''));
  if (has('pulse id') || has('item name')) return 'Monday.com';
  if (has('desired unit') || has('organization name') || has('org name')) return 'Pipedrive';
  if (has('opportunity name') || has('account name')) return 'Salesforce';
  if (has('company name') || has('deal name') || (has('email address') && has('lead status'))) return 'HubSpot';
  if (has('record id') || has('zoho')) return 'Zoho CRM';
  return 'Generic CSV';
}

function mapDealStage(stage) {
  if (!stage) return 'Qualified';
  const s = String(stage).toLowerCase();
  if (s.includes('new') || s.includes('inquiry')) return 'New Inquiry';
  if (s.includes('qualif')) return 'Qualified';
  if (s.includes('sched')) return 'Tour Scheduled';
  if (s.includes('confirm')) return 'Tour Confirmed';
  if (s.includes('complete')) return 'Tour Completed';
  if (s.includes('proposal') || s.includes('sent')) return 'Agreement/Proposal Sent';
  if (s.includes('negotiat') || s.includes('objection')) return 'Negotiation / Objections';
  if (s.includes('retainer') || s.includes('deposit') || s.includes('pending')) return 'Retainer/Deposit Pending';
  if (s.includes('won') || s.includes('active')) return 'Won - Active Member';
  if (s.includes('lost')) return 'Lost';
  if (s.includes('nurture')) return 'Nurture';
  if (s.includes('churn') || s.includes('downgrade') || s.includes('rescue')) return 'Churn Rescue / VO Downgrade';
  return 'Qualified';
}

function buildLeadObject(normalized, objectType, workspaceId, defaultLocationId, idx) {
  let name = '';
  let company = '';
  let email = '';
  let phone = '';
  let source = 'Imported';
  let interest = '';
  let teamSize = 1;
  let startDate = new Date().toISOString().split('T')[0];
  let status = 'Qualified';
  let urgencyScore = 50;
  let intentScore = 50;
  let summary = `Imported via spreadsheet migration.`;
  let customFields = {};

  if (objectType === 'Contacts') {
    email = normalized.email || '';
    name = normalized.full_name || '';
    if (!name && (normalized.first_name || normalized.last_name)) {
      name = `${normalized.first_name || ''} ${normalized.last_name || ''}`.trim();
    }
    if (!name) name = email;
    phone = normalized.phone || '';
    company = normalized.company_name || '';
    source = normalized.original_source || 'Imported';
    status = normalized.lifecycle_stage || 'Qualified';
    customFields.job_title = normalized.job_title || '';
  } else if (objectType === 'Companies') {
    company = normalized.company_name || '';
    name = company;
    customFields.domain = normalized.domain || '';
    customFields.industry = normalized.industry || '';
    customFields.company_type = normalized.company_type || '';
    if (normalized.size_estimate) {
      teamSize = parseInt(normalized.size_estimate, 10);
      if (isNaN(teamSize)) teamSize = 1;
    }
  } else if (objectType === 'Deals') {
    name = normalized.opportunity_name || '';
    company = normalized.company_name || '';
    email = normalized.contact_email || '';
    interest = normalized.product_interest || '';
    status = mapDealStage(normalized.stage);
    if (normalized.amount) {
      const cleaned = normalized.amount.replace(/[^0-9.]/g, '');
      if (cleaned && !isNaN(Number(cleaned))) {
        customFields.amount = Number(cleaned);
      }
    }
    if (normalized.close_date) {
      startDate = normalized.close_date;
    }
    if (normalized.location_interest) {
      customFields.location_interest = normalized.location_interest;
    }
  } else if (objectType === 'Members' || objectType === 'Memberships') {
    name = normalized.member_name || '';
    email = normalized.member_email || '';
    company = normalized.company_name || '';
    interest = normalized.plan_name || '';
    status = normalized.membership_status === 'Active' ? 'Won - Active Member' : 'Qualified';
    if (normalized.start_date) {
      startDate = normalized.start_date;
    }
    customFields.billing_status = normalized.billing_status || '';
    if (normalized.end_date) {
      customFields.end_date = normalized.end_date;
    }
  }

  return {
    id: `lead-import-${Date.now()}-${idx}-${Math.floor(Math.random() * 1000)}`,
    workspace_id: workspaceId,
    name,
    company,
    email: email || null,
    phone: phone || null,
    source,
    interest: interest || null,
    teamSize,
    startDate,
    status,
    urgencyScore,
    intentScore,
    summary,
    missingInfo: [],
    history: [{
      date: new Date().toISOString().split('T')[0],
      action: 'Imported',
      note: `Imported via CSV/Spreadsheet migration wizard.`
    }],
    customFields,
    locationId: defaultLocationId || null,
    created_at: new Date().toISOString()
  };
}

// --- SUB-HANDLERS ---

async function handleEnrich(request, response) {
  try {
    const body = await readLimitedBody(request, 16 * 1024);
    const data = JSON.parse(body || '{}');
    const workspaceId = String(data.workspaceId || '').trim();
    if (!workspaceId) {
      response.status(400).json({
        error: 'Bad Request',
        message: 'workspaceId is required.',
      });
      return;
    }
    await requireWorkspaceMember(request, workspaceId);

    const email = String(data.email || '');
    let targetDomain = String(data.domain || '');
    if (!targetDomain && email.includes('@')) {
      targetDomain = email.split('@')[1] || '';
    }

    const genericDomains = ['gmail.com', 'outlook.com', 'hotmail.com', 'yahoo.com', 'icloud.com', 'aol.com', 'mail.com'];
    const apolloApiKey = process.env.APOLLO_API_KEY || '';
    if (!apolloApiKey) {
      response.status(501).json({
        status: 'not_configured',
        provider: null,
        simulated: false,
        persisted: false,
        enrichment: null,
        message: 'Organization enrichment is not configured. No profile fields were invented.',
      });
      return;
    }

    if (!targetDomain || genericDomains.includes(targetDomain.toLowerCase())) {
      response.status(400).json({
        status: 'not_enriched',
        simulated: false,
        persisted: false,
        enrichment: null,
        message: 'A company domain is required. Consumer email domains are not enriched.',
      });
      return;
    }

    const apolloResponse = await fetch('https://api.apollo.io/v1/organizations/enrich', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Cache-Control': 'no-cache',
      },
      body: JSON.stringify({
        api_key: apolloApiKey,
        domain: targetDomain,
      }),
    });

    if (!apolloResponse.ok) {
      response.status(502).json({
        status: 'provider_error',
        simulated: false,
        persisted: false,
        enrichment: null,
        message: 'The enrichment provider did not return a profile. No fields were filled in.',
      });
      return;
    }

    const apolloData = await apolloResponse.json();
    const org = apolloData.organization || null;
    if (!org) {
      response.status(200).json({
        status: 'not_found',
        provider: 'apollo',
        simulated: false,
        persisted: false,
        enrichment: null,
        message: 'The enrichment provider had no organization for this domain.',
      });
      return;
    }

    response.status(200).json({
      status: 'success',
      provider: 'apollo',
      simulated: false,
      persisted: false,
      domain: targetDomain,
      enrichment: {
        name: org.name || null,
        linkedinUrl: org.linkedin_url || null,
        logoUrl: org.logo_url || null,
        bio: org.short_description || null,
        employeeCount: Number.isFinite(org.estimated_num_employees) ? org.estimated_num_employees : null,
        industry: org.industry || null,
        website: org.website_url || null,
      },
    });
    return;
  } catch (err) {
    if (err instanceof PayloadTooLargeError) {
      response.status(413).json({ error: 'Payload Too Large', message: 'The enrichment request is too large.' });
      return;
    }
    if (err instanceof SyntaxError) {
      response.status(400).json({ error: 'Bad Request', message: 'The request body must be valid JSON.' });
      return;
    }
    handleApiError(response, err, 'Lead enrichment could not be completed.');
  }
}

async function handleUpload(request, response) {
  try {
    const rawBody = await readRequestBody(request);
    const data = JSON.parse(rawBody || '{}');
    const { workspaceId, fileName, fileContent } = data;

    if (!workspaceId) {
      response.status(400).json({ error: 'Bad Request', message: 'workspaceId is required.' });
      return;
    }
    if (!fileName || !fileContent) {
      response.status(400).json({ error: 'Bad Request', message: 'fileName and fileContent are required.' });
      return;
    }

    const { admin } = await requireWorkspaceMember(request, workspaceId);

    let raw = String(fileContent).replace(/^\ufeff/, '').trim();
    if (!raw) {
      response.status(400).json({ error: 'Bad Request', message: 'File content is empty.' });
      return;
    }

    const firstLine = raw.split('\n')[0] || '';
    const delimiter = fileName.toLowerCase().endsWith('.tsv') ? '\t' : detectDelimiter(firstLine);
    const matrix = parseDelimited(raw, delimiter);

    if (matrix.length === 0) {
      response.status(400).json({ error: 'Bad Request', message: 'No rows detected in the spreadsheet.' });
      return;
    }

    const headers = matrix[0].map(h => h.trim());
    const rows = [];
    for (let i = 1; i < matrix.length; i++) {
      const cells = matrix[i];
      if (cells.length === 1 && cells[0].trim() === '') continue;
      const obj = {};
      for (let j = 0; j < headers.length; j++) {
        obj[headers[j]] = (cells[j] != null ? cells[j].trim() : '');
      }
      rows.push(obj);
    }

    const platform = detectPlatform(headers);
    const fileSize = Buffer.byteLength(fileContent);

    const { data: dbBatch, error: dbError } = await admin
      .from('import_batches')
      .insert({
        workspace_id: workspaceId,
        file_name: fileName,
        file_size: fileSize,
        row_count: rows.length,
        headers: headers,
        status: 'Completed',
        sample_rows: rows.slice(0, 5)
      })
      .select('id, created_at')
      .single();

    if (dbError) throw dbError;

    response.status(200).json({
      status: 'success',
      batchId: dbBatch.id,
      fileName,
      fileSize,
      rowCount: rows.length,
      headers,
      platform,
      preview: rows.slice(0, 5),
      createdAt: dbBatch.created_at
    });
  } catch (err) {
    console.error('Spreadsheet upload API error:', err);
    handleApiError(response, err, 'Spreadsheet upload API encountered an unexpected server error.');
  }
}

async function handleStagePreview(request, response) {
  try {
    const rawBody = await readRequestBody(request);
    const data = JSON.parse(rawBody || '{}');
    const { workspaceId, batchId, objectType, mappings, rows, existingEmails = [] } = data;

    if (!workspaceId) {
      response.status(400).json({ error: 'Bad Request', message: 'workspaceId is required.' });
      return;
    }
    if (!objectType || !mappings || !rows) {
      response.status(400).json({ error: 'Bad Request', message: 'objectType, mappings, and rows are required.' });
      return;
    }

    await requireWorkspaceMember(request, workspaceId);

    const mappedFields = new Set(Object.values(mappings));
    let readinessStatus = 'Ready to preview';
    const readinessWarnings = [];

    if (objectType === 'Contacts') {
      const hasEmail = mappedFields.has('email');
      const hasFullName = mappedFields.has('full_name');
      const hasFirstLast = mappedFields.has('first_name') && mappedFields.has('last_name');
      
      if (!hasEmail && !hasFullName && !hasFirstLast) {
        readinessStatus = 'Not enough mapped data';
        readinessWarnings.push("Missing core Contact identifier: map at least 'email', 'full_name', or split first/last names.");
      } else {
        if (!hasEmail) {
          readinessStatus = 'Needs review';
          readinessWarnings.push("Missing email address mapping (highly recommended for contacts).");
        }
        if (!mappedFields.has('company_name')) {
          readinessWarnings.push("Missing company name mapping (recommended).");
        }
        if (!mappedFields.has('owner')) {
          readinessWarnings.push("Missing owner mapping (recommended for routing).");
        }
      }
    } else if (objectType === 'Companies') {
      if (!mappedFields.has('company_name')) {
        readinessStatus = 'Not enough mapped data';
        readinessWarnings.push("Missing core Company identifier: map 'company_name'.");
      }
    } else if (objectType === 'Deals') {
      const hasOppName = mappedFields.has('opportunity_name');
      const hasCompName = mappedFields.has('company_name');
      if (!hasOppName && !hasCompName) {
        readinessStatus = 'Not enough mapped data';
        readinessWarnings.push("Missing Deal identifier: map 'opportunity_name' or 'company_name'.");
      } else {
        if (!mappedFields.has('stage')) {
          readinessStatus = 'Needs review';
          readinessWarnings.push("Missing pipeline stage mapping.");
        }
        if (!mappedFields.has('contact_email')) {
          readinessWarnings.push("Missing contact email association mapping.");
        }
      }
    } else if (objectType === 'Members' || objectType === 'Memberships') {
      const hasEmail = mappedFields.has('member_email');
      const hasName = mappedFields.has('member_name');
      if (!hasEmail && !hasName) {
        readinessStatus = 'Not enough mapped data';
        readinessWarnings.push("Missing member identifier: map 'member_email' or 'member_name'.");
      } else {
        if (!mappedFields.has('membership_status')) {
          readinessStatus = 'Needs review';
          readinessWarnings.push("Missing membership status mapping.");
        }
        if (!mappedFields.has('plan_name')) {
          readinessWarnings.push("Missing plan name mapping.");
        }
      }
    }

    const rowsPreview = [];
    const emailCounts = {};
    const existingEmailSet = new Set(existingEmails.map(e => String(e || '').trim().toLowerCase()));

    for (const row of rows) {
      for (const [sourceHeader, normalizedField] of Object.entries(mappings)) {
        if (normalizedField === 'email' || normalizedField === 'member_email' || normalizedField === 'contact_email') {
          const emailVal = String(row[sourceHeader] || '').trim().toLowerCase();
          if (emailVal) {
            emailCounts[emailVal] = (emailCounts[emailVal] || 0) + 1;
          }
        }
      }
    }

    let readyCount = 0;
    let needsReviewCount = 0;
    let skipCount = 0;
    let duplicateWarningCount = 0;
    let missingRequiredCount = 0;

    rows.forEach((row, idx) => {
      const normalizedFields = {};
      for (const [sourceHeader, normalizedField] of Object.entries(mappings)) {
        if (normalizedField && normalizedField !== 'ignore' && normalizedField !== 'needs_review') {
          normalizedFields[normalizedField] = String(row[sourceHeader] || '').trim();
        }
      }

      const rowWarnings = [];
      let eligibility = 'ready';

      if (objectType === 'Contacts') {
        const email = normalizedFields.email || '';
        const name = normalizedFields.full_name || normalizedFields.first_name || normalizedFields.last_name || '';
        if (!email && !name) {
          eligibility = 'skip';
          rowWarnings.push("Critical: Missing email and name identity.");
          missingRequiredCount++;
        } else {
          if (!email) {
            rowWarnings.push("Missing email address.");
            eligibility = 'needs_review';
          } else {
            if (!isValidEmail(email)) {
              rowWarnings.push("Invalid email address format.");
              eligibility = 'needs_review';
            }
            if (emailCounts[email] > 1) {
              rowWarnings.push("Duplicate email address detected within this batch.");
              eligibility = 'needs_review';
              duplicateWarningCount++;
            }
            if (existingEmailSet.has(email)) {
              rowWarnings.push("Contact email already exists in CRM database.");
              eligibility = 'needs_review';
              duplicateWarningCount++;
            }
          }
          if (!normalizedFields.company_name) {
            rowWarnings.push("Missing company assignment.");
            if (eligibility === 'ready') eligibility = 'needs_review';
          }
          if (!normalizedFields.owner) {
            rowWarnings.push("Missing representative owner.");
          }
        }
      } else if (objectType === 'Companies') {
        if (!normalizedFields.company_name) {
          eligibility = 'skip';
          rowWarnings.push("Critical: Missing company name.");
          missingRequiredCount++;
        }
      } else if (objectType === 'Deals') {
        const oppName = normalizedFields.opportunity_name || normalizedFields.company_name || '';
        if (!oppName) {
          eligibility = 'skip';
          rowWarnings.push("Critical: Missing opportunity or company name identifier.");
          missingRequiredCount++;
        } else {
          if (!normalizedFields.stage) {
            rowWarnings.push("Missing sales stage.");
            eligibility = 'needs_review';
          }
          if (normalizedFields.amount) {
            const cleaned = normalizedFields.amount.replace(/[^0-9.]/g, '');
            if (!cleaned || isNaN(Number(cleaned))) {
              rowWarnings.push("Invalid amount format (numerical only).");
              eligibility = 'needs_review';
            }
          }
          if (normalizedFields.close_date && isNaN(Date.parse(normalizedFields.close_date))) {
            rowWarnings.push("Invalid close date format.");
            eligibility = 'needs_review';
          }
        }
      } else if (objectType === 'Members' || objectType === 'Memberships') {
        const memEmail = normalizedFields.member_email || '';
        const memName = normalizedFields.member_name || '';
        if (!memEmail && !memName) {
          eligibility = 'skip';
          rowWarnings.push("Critical: Missing member name or email.");
          missingRequiredCount++;
        } else {
          if (!normalizedFields.membership_status) {
            rowWarnings.push("Missing membership status.");
            eligibility = 'needs_review';
          }
          if (!normalizedFields.plan_name) {
            rowWarnings.push("Missing plan name.");
            eligibility = 'needs_review';
          }
          if (normalizedFields.start_date && isNaN(Date.parse(normalizedFields.start_date))) {
            rowWarnings.push("Invalid start date format.");
            eligibility = 'needs_review';
          }
          if (normalizedFields.end_date && isNaN(Date.parse(normalizedFields.end_date))) {
            rowWarnings.push("Invalid end date format.");
            eligibility = 'needs_review';
          }
        }
      }

      if (eligibility === 'ready') readyCount++;
      else if (eligibility === 'needs_review') needsReviewCount++;
      else if (eligibility === 'skip') skipCount++;

      rowsPreview.push({
        sourceRowIndex: idx + 1,
        normalizedObjectType: objectType,
        normalizedFields,
        warnings: rowWarnings,
        eligibility
      });
    });

    response.status(200).json({
      stagedPreview: {
        batchId: batchId || 'local-draft',
        workspaceId,
        objectType,
        readinessStatus,
        readinessWarnings,
        mappings,
        rowsPreview: rowsPreview.slice(0, 100),
        summary: {
          totalRowsConsidered: rows.length,
          readyCount,
          needsReviewCount,
          skipCount,
          duplicateWarningCount,
          missingRequiredCount
        }
      }
    });
  } catch (err) {
    console.error('Staged preview API error:', err);
    handleApiError(response, err, 'Staged preview API encountered an unexpected server error.');
  }
}

async function handleIngest(request, response) {
  try {
    const rawBody = await readRequestBody(request);
    const data = JSON.parse(rawBody || '{}');
    const { workspaceId, batchId, objectType, mappings, rows } = data;
    const defaultLocationId = typeof data.defaultLocationId === 'string' && data.defaultLocationId.trim() ? data.defaultLocationId.trim() : null;

    if (!workspaceId) {
      response.status(400).json({ error: 'Bad Request', message: 'workspaceId is required.' });
      return;
    }
    if (!objectType || !mappings || !rows) {
      response.status(400).json({ error: 'Bad Request', message: 'objectType, mappings, and rows are required.' });
      return;
    }

    const { admin } = await requireWorkspaceMember(request, workspaceId);

    // A location id from the request must belong to the caller's workspace.
    if (defaultLocationId) {
      const { data: ownLocation, error: locationError } = await admin
        .from('locations')
        .select('id')
        .eq('id', defaultLocationId)
        .eq('workspace_id', workspaceId)
        .maybeSingle();
      if (locationError) throw locationError;
      if (!ownLocation) {
        response.status(400).json({ error: 'Bad Request', message: 'That location does not belong to this workspace. Nothing was imported.' });
        return;
      }
    }

    const { data: existingLeads, error: queryError } = await admin
      .from('leads')
      .select('*')
      .eq('workspace_id', workspaceId);

    if (queryError) throw queryError;

    const existingEmailMap = {};
    if (existingLeads) {
      existingLeads.forEach(lead => {
        if (lead.email) {
          existingEmailMap[lead.email.trim().toLowerCase()] = lead;
        }
      });
    }

    const recordsToUpsert = [];
    let insertedCount = 0;
    let mergedCount = 0;

    rows.forEach((row, idx) => {
      const normalized = {};
      for (const [sourceHeader, targetField] of Object.entries(mappings)) {
        if (targetField && targetField !== 'ignore' && targetField !== 'needs_review') {
          normalized[targetField] = String(row[sourceHeader] || '').trim();
        }
      }

      if (objectType === 'Contacts') {
        const email = normalized.email || '';
        const name = normalized.full_name || normalized.first_name || normalized.last_name || '';
        if (!email && !name) return;
      } else if (objectType === 'Companies') {
        if (!normalized.company_name) return;
      } else if (objectType === 'Deals') {
        const oppName = normalized.opportunity_name || normalized.company_name || '';
        if (!oppName) return;
      } else if (objectType === 'Members' || objectType === 'Memberships') {
        const email = normalized.member_email || '';
        const name = normalized.member_name || '';
        if (!email && !name) return;
      }

      const candidateLead = buildLeadObject(normalized, objectType, workspaceId, defaultLocationId, idx);
      const emailKey = candidateLead.email ? candidateLead.email.trim().toLowerCase() : null;

      if (emailKey && existingEmailMap[emailKey]) {
        const existing = existingEmailMap[emailKey];
        const mergedFields = { ...existing };
        const mergeNotes = [];

        ['name', 'company', 'phone', 'source', 'interest', 'locationId'].forEach(field => {
          if (!existing[field] && candidateLead[field]) {
            mergedFields[field] = candidateLead[field];
            mergeNotes.push(`updated ${field}`);
          }
        });

        if ((!existing.teamSize || existing.teamSize === 1) && candidateLead.teamSize > 1) {
          mergedFields.teamSize = candidateLead.teamSize;
          mergeNotes.push('updated teamSize');
        }

        mergedFields.customFields = {
          ...(existing.customFields || {}),
          ...(candidateLead.customFields || {})
        };

        const history = Array.isArray(existing.history) ? [...existing.history] : [];
        history.push({
          date: new Date().toISOString().split('T')[0],
          action: 'Import Merged',
          note: `Merged matching record fields from CSV migration: ${mergeNotes.join(', ') || 'merged custom fields'}.`
        });
        mergedFields.history = history;

        recordsToUpsert.push(mergedFields);
        mergedCount++;
      } else {
        if (batchId) {
          candidateLead.customFields = {
            ...(candidateLead.customFields || {}),
            importBatchId: batchId
          };
        }
        recordsToUpsert.push(candidateLead);
        insertedCount++;
      }
    });

    if (recordsToUpsert.length > 0) {
      const { error: upsertError } = await admin
        .from('leads')
        .upsert(recordsToUpsert);
      if (upsertError) throw upsertError;
    }

    if (batchId && batchId !== 'local-draft') {
      const { error: batchUpdateError } = await admin
        .from('import_batches')
        .update({ status: 'Imported' })
        .eq('id', batchId)
        .eq('workspace_id', workspaceId);
      if (batchUpdateError) console.warn('Could not update import batch status:', batchUpdateError);
    }

    response.status(200).json({
      status: 'success',
      summary: {
        totalProcessed: rows.length,
        insertedCount,
        mergedCount
      }
    });
  } catch (err) {
    console.error('Final ingest API error:', err);
    handleApiError(response, err, 'Final ingest API encountered an unexpected server error.');
  }
}

async function handleRollback(request, response) {
  try {
    const rawBody = await readRequestBody(request);
    const data = JSON.parse(rawBody || '{}');
    const { workspaceId, batchId } = data;

    if (!workspaceId) {
      response.status(400).json({ error: 'Bad Request', message: 'workspaceId is required.' });
      return;
    }
    if (!batchId) {
      response.status(400).json({ error: 'Bad Request', message: 'batchId is required.' });
      return;
    }

    const { admin } = await requireWorkspaceMember(request, workspaceId);

    // Delete leads that were newly imported in this batch
    const { error: deleteError } = await admin
      .from('leads')
      .delete()
      .eq('workspace_id', workspaceId)
      .eq('customFields->>importBatchId', batchId);

    if (deleteError) throw deleteError;

    // Update batch status to Rolled Back
    const { error: batchUpdateError } = await admin
      .from('import_batches')
      .update({ status: 'Rolled Back' })
      .eq('id', batchId)
      .eq('workspace_id', workspaceId);

    if (batchUpdateError) {
      console.warn('Could not update import batch status to Rolled Back:', batchUpdateError);
    }

    response.status(200).json({
      status: 'success',
      message: `Successfully rolled back batch ${batchId}`
    });
  } catch (err) {
    console.error('Rollback API error:', err);
    handleApiError(response, err, 'Rollback API encountered an unexpected server error.');
  }
}

// --- CONSOLIDATED ROUTER ---

module.exports = async function handler(request, response) {
  if (request.method !== 'POST') {
    response.status(405).json({ error: 'Method not allowed' });
    return;
  }

  let action = request.query ? request.query.action : null;
  if (!action) {
    try {
      const url = new URL(request.url, 'http://localhost');
      action = url.searchParams.get('action');
    } catch (_) {}
  }

  if (action === 'enrich') {
    return handleEnrich(request, response);
  } else if (action === 'upload') {
    return handleUpload(request, response);
  } else if (action === 'stage-preview') {
    return handleStagePreview(request, response);
  } else if (action === 'ingest') {
    return handleIngest(request, response);
  } else if (action === 'rollback') {
    return handleRollback(request, response);
  } else {
    // Fallback: detect action from url path if rewrites didn't inject query parameter
    const path = request.url.split('?')[0];
    if (path.endsWith('/enrich')) {
      return handleEnrich(request, response);
    } else if (path.endsWith('/upload')) {
      return handleUpload(request, response);
    } else if (path.endsWith('/stage-preview')) {
      return handleStagePreview(request, response);
    } else if (path.endsWith('/ingest')) {
      return handleIngest(request, response);
    } else if (path.endsWith('/rollback')) {
      return handleRollback(request, response);
    }

    response.status(400).json({
      error: 'Bad Request',
      message: `Action missing or invalid: ${action || 'none'}`
    });
  }
};
