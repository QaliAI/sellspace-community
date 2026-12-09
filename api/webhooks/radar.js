const auth = require('../../server/auth');
const { PayloadTooLargeError, readLimitedBody } = require('../../server/httpBody');
const { authenticateIngestionRequest, assertCredentialWorkspace, requestUrl } = require('../../server/ingestionAuth');

module.exports = async function handler(request, response) {
  if (request.method !== 'POST') {
    response.setHeader('Allow', 'POST');
    response.status(405).json({ error: 'Method not allowed' });
    return;
  }

  try {
    const rawBody = await readLimitedBody(request, 64 * 1024);
    const admin = auth.createAdminClient();
    const credential = await authenticateIngestionRequest(request, admin);
    const url = requestUrl(request);
    const payload = JSON.parse(rawBody || '{}');
    assertCredentialWorkspace(credential, [url.searchParams.get('workspaceId'), payload.workspaceId]);

    const companyName = String(payload.companyName || payload.company_name || payload.company || '').trim().slice(0, 200);
    if (!companyName) {
      response.status(400).json({
        error: 'Bad Request',
        message: 'companyName is required. Visitor identity is not invented when the provider omits it.',
      });
      return;
    }

    const signalRecord = {
      id: `sig-webhook-${require('crypto').randomUUID()}`,
      workspace_id: credential.workspace_id,
      companyName,
      domain: String(payload.domain || payload.company_domain || '').trim().slice(0, 200) || null,
      industry: String(payload.industry || '').trim().slice(0, 120) || null,
      location: String(payload.location || '').trim().slice(0, 200) || null,
      distanceMiles: Number.isFinite(Number(payload.distanceMiles)) ? Number(payload.distanceMiles) : null,
      employeeEstimate: Number.isFinite(Number(payload.employeeEstimate)) ? Number(payload.employeeEstimate) : null,
      signalType: String(payload.signalType || url.searchParams.get('provider') || 'website visitor').slice(0, 80),
      signalSource: String(payload.signalSource || url.searchParams.get('provider') || 'webhook').slice(0, 80),
      signalDescription: String(payload.signalDescription || payload.summary || '').slice(0, 2000) || null,
      confidenceScore: null,
      coworkingFitScore: null,
      recommendedProduct: null,
      recommendedAction: null,
      enrichmentStatus: 'Unverified',
      rawPayload: payload,
      locationId: credential.location_id || null,
    };

    const { error } = await admin.from('prospect_signals').insert(signalRecord);
    if (error) throw new Error('Signal insert failed');

    response.status(201).json({
      status: 'success',
      persisted: true,
      simulated: false,
      scoresAreMeasured: false,
      message: 'Signal saved for the credential workspace. Fit and confidence were not scored.',
      signal: {
        id: signalRecord.id,
        companyName: signalRecord.companyName,
        workspaceId: credential.workspace_id,
        locationId: signalRecord.locationId,
      },
    });
  } catch (err) {
    if (err instanceof PayloadTooLargeError) {
      response.status(413).json({ error: 'Payload too large', persisted: false });
      return;
    }
    if (err instanceof SyntaxError) {
      response.status(400).json({ error: 'Bad Request', message: 'The request body must be valid JSON.' });
      return;
    }
    auth.handleApiError(response, err, 'The signal could not be ingested.');
  }
};
