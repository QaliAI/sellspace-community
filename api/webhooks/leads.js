const crypto = require('crypto');
const auth = require('../../server/auth');
const { PayloadTooLargeError, readLimitedBody } = require('../../server/httpBody');
const {
  assertCredentialWorkspace,
  authenticateIngestionRequest,
  enforceIngestionRateLimit,
  findIdempotentReplay,
  readIdempotencyKey,
  requestUrl,
} = require('../../server/ingestionAuth');
const { acceptMarketingInquiry, cleanText } = require('../../server/inquiries');

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const MAX_LEAD_BYTES = 64 * 1024;

function parseTeamSize(value) {
  if (value === undefined || value === null || value === '') return null;
  const parsed = Number(value);
  if (!Number.isInteger(parsed) || parsed < 1 || parsed > 5000) return null;
  return parsed;
}

function buildLeadFields(fields) {
  let name = cleanText(fields.name, 200);
  let email = cleanText(fields.email, 320).toLowerCase();
  let company = cleanText(fields.company, 200);
  let phone = cleanText(fields.phone || fields.phone_number, 40);
  let interest = cleanText(fields.interest, 120);
  let source = 'Webhook';
  const notes = [];

  if (fields.leadgen_id || fields.form_id || fields.entry) {
    source = 'Meta Lead Ads';
    name = cleanText(fields.full_name || fields.name, 200);
    email = cleanText(fields.email, 320).toLowerCase();
    phone = cleanText(fields.phone_number || fields.phone, 40);
    company = cleanText(fields.company_name || fields.company, 200);
    notes.push('Meta lead payload received. Missing contact fields were not invented.');
  } else if (fields.conversationId || (fields.message && typeof fields.message === 'object')) {
    source = 'Google Maps chat';
    const chatText = cleanText(fields.message?.text || fields.text, 2000);
    if (chatText) notes.push(`Chat text supplied: ${chatText.slice(0, 240)}`);
  } else if (fields.email_body || fields.bodyText) {
    const emailBody = String(fields.email_body || fields.bodyText || '').slice(0, 20000);
    const lowered = emailBody.toLowerCase();
    if (lowered.includes('liquidspace')) source = 'LiquidSpace Broker';
    else if (lowered.includes('coworker')) source = 'Coworker.com Broker';
    else source = 'Parsed email';
    const nameMatch = emailBody.match(/(?:Prospect Name|Name):\s*([^\n\r]+)/i);
    const emailMatch = emailBody.match(/(?:Email):\s*([^\s\r]+)/i);
    const phoneMatch = emailBody.match(/(?:Phone):\s*([^\s\r]+)/i);
    if (nameMatch) name = cleanText(nameMatch[1], 200);
    if (emailMatch) email = cleanText(emailMatch[1], 320).toLowerCase();
    if (phoneMatch) phone = cleanText(phoneMatch[1], 40);
    notes.push('Email body parsed. Unparsed contact fields were left empty.');
  }

  return {
    name,
    email,
    company: company || null,
    phone: phone || null,
    interest: interest || null,
    teamSize: parseTeamSize(fields.teamSize || fields.team_size),
    source,
    summary: notes.join(' ') || 'Webhook intake. Intent and urgency were not scored.',
  };
}

async function handleInquiry(request, response) {
  const rawBody = await readLimitedBody(request, 16 * 1024);
  const contentType = request.headers['content-type'] || '';
  const fields = contentType.includes('application/x-www-form-urlencoded')
    ? Object.fromEntries(new URLSearchParams(rawBody))
    : JSON.parse(rawBody || '{}');
  const result = await acceptMarketingInquiry(request, fields);
  response.status(result.status).json(result.body);
}

module.exports = async function handler(request, response) {
  if (request.method !== 'POST') {
    response.setHeader('Allow', 'POST');
    response.status(405).json({ error: 'Method not allowed' });
    return;
  }

  try {
    const url = requestUrl(request);
    if (url.searchParams.get('type') === 'inquiry') {
      await handleInquiry(request, response);
      return;
    }

    const rawBody = await readLimitedBody(request, MAX_LEAD_BYTES);
    const admin = auth.createAdminClient();
    const credential = await authenticateIngestionRequest(request, admin);
    const contentType = request.headers['content-type'] || '';
    const fields = contentType.includes('application/x-www-form-urlencoded')
      ? Object.fromEntries(new URLSearchParams(rawBody))
      : JSON.parse(rawBody || '{}');

    assertCredentialWorkspace(credential, [
      url.searchParams.get('workspaceId'),
      fields.workspaceId,
    ]);

    const requestedLocation = cleanText(fields.locationId, 80);
    if (credential.location_id && requestedLocation && requestedLocation !== credential.location_id) {
      throw new auth.ApiAuthError(403, 'This credential is not authorized for the requested location.');
    }

    const leadFields = buildLeadFields(fields);
    if (!leadFields.name || !EMAIL_PATTERN.test(leadFields.email)) {
      response.status(400).json({
        error: 'Bad Request',
        message: 'A name and a valid email are required. Missing contact details are not invented.',
      });
      return;
    }

    const idempotencyKey = readIdempotencyKey(request);
    const replay = await findIdempotentReplay(admin, credential.id, idempotencyKey);
    if (replay) {
      response.status(200).json({
        status: 'success',
        persisted: true,
        replayed: true,
        lead: { id: replay.lead_id },
        message: 'This Idempotency-Key was already processed. The original lead was not created again.',
      });
      return;
    }

    await enforceIngestionRateLimit(admin, credential.id);

    let locationId = credential.location_id || null;
    if (!locationId) {
      const { data: location } = await admin
        .from('locations')
        .select('id')
        .eq('workspace_id', credential.workspace_id)
        .limit(1)
        .maybeSingle();
      locationId = location?.id || null;
    }

    const leadId = `lead-web-${crypto.randomUUID()}`;
    const leadRecord = {
      id: leadId,
      workspace_id: credential.workspace_id,
      locationId,
      name: leadFields.name,
      company: leadFields.company,
      email: leadFields.email,
      phone: leadFields.phone,
      source: leadFields.source,
      interest: leadFields.interest,
      teamSize: leadFields.teamSize,
      startDate: null,
      status: 'New Inquiry',
      urgencyScore: null,
      intentScore: null,
      summary: leadFields.summary,
      missingInfo: [],
      history: [
        {
          date: new Date().toISOString(),
          action: 'Webhook intake',
          note: `Accepted with credential ${credential.token_prefix}. No score was measured and no message was sent.`,
        },
      ],
    };

    const { error: insertError } = await admin.from('leads').insert(leadRecord);
    if (insertError) {
      throw new Error('Lead insert failed');
    }

    await admin.from('ingestion_events').insert({
      credential_id: credential.id,
      workspace_id: credential.workspace_id,
      idempotency_key: idempotencyKey || null,
      lead_id: leadId,
      status_code: 201,
      created_at: new Date().toISOString(),
    });
    await admin
      .from('ingestion_credentials')
      .update({ last_used_at: new Date().toISOString() })
      .eq('id', credential.id);
    await admin.from('audit_logs').insert({
      id: `audit-${crypto.randomUUID()}`,
      workspace_id: credential.workspace_id,
      timestamp: new Date().toISOString(),
      action: 'Lead ingested',
      details: `Lead ${leadId} accepted by credential ${credential.token_prefix}.`,
      locationId,
    });

    response.status(201).json({
      status: 'success',
      persisted: true,
      replayed: false,
      message: 'Lead saved to the credential workspace. No SMS or email was sent.',
      lead: {
        id: leadRecord.id,
        name: leadRecord.name,
        company: leadRecord.company,
        email: leadRecord.email,
        phone: leadRecord.phone,
        source: leadRecord.source,
        interest: leadRecord.interest,
        teamSize: leadRecord.teamSize,
        status: leadRecord.status,
        urgencyScore: null,
        intentScore: null,
        workspaceId: credential.workspace_id,
        locationId,
      },
      automationStatus: {
        campaign: null,
        triggered: false,
        actionsCompleted: [],
        note: 'No SMS, email, or campaign was sent.',
      },
    });
  } catch (err) {
    if (err instanceof PayloadTooLargeError) {
      response.status(413).json({ error: 'Payload too large', message: 'The request body exceeds the allowed limit.' });
      return;
    }
    if (err instanceof SyntaxError) {
      response.status(400).json({ error: 'Bad Request', message: 'The request body must be valid JSON.' });
      return;
    }
    auth.handleApiError(response, err, 'The lead could not be ingested.');
  }
};
