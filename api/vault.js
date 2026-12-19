const { openSecret, sealVault } = require('../server/providerSecrets');
/* global console */
const {
  getRequestWorkspaceId,
  handleApiError,
  requireWorkspaceMember,
} = require('../server/auth');

const MASK_VALUES = new Set(['••••••••', 'â€¢â€¢â€¢â€¢â€¢â€¢â€¢â€¢']);

function readRequestBody(request) {
  return new Promise((resolve, reject) => {
    let body = '';
    request.on('data', (chunk) => { body += chunk; });
    request.on('end', () => resolve(body));
    request.on('error', reject);
  });
}

function preserveSecret(incoming, existingValue) {
  return !incoming || MASK_VALUES.has(incoming) ? existingValue : incoming;
}

function getAction(request) {
  return (request.query && request.query.action)
    || new URL(request.url, 'http://localhost').searchParams.get('action');
}

module.exports = async function handler(request, response) {
  // Vercel Hobby allows 12 functions per deployment, so ingestion credentials share this
  // file. vercel.json rewrites /api/ingestion/credentials here.
  if (getAction(request) === 'ingestion-credentials') {
    return require('../server/ingestionCredentials')(request, response);
  }
  if (getAction(request) === 'team') {
    return require('../server/team')(request, response);
  }

  const method = request.method;

  try {
    if (method === 'GET') {
      const workspaceId = getRequestWorkspaceId(request);
      const { admin } = await requireWorkspaceMember(request, workspaceId);

      console.log(`Vault Status: Lookup requested for workspace: ${workspaceId}`);

      const { data: vault, error } = await admin
        .from('operator_vault')
        .select('officernd_client_id,nexudus_client_secret,kisi_api_key,twilio_auth_token,stripe_secret_key,deskworks_api_key')
        .eq('workspace_id', workspaceId)
        .maybeSingle();

      if (error) {
        throw error;
      }

      response.status(200).json({
        status: 'success',
        connections: {
          officerndConnected: !!(vault?.officernd_client_id),
          nexudusConnected: !!(vault?.nexudus_client_secret),
          kisiConnected: !!(vault?.kisi_api_key),
          twilioConnected: !!(vault?.twilio_auth_token),
          stripeConnected: !!(vault?.stripe_secret_key),
          deskworksConnected: !!(vault?.deskworks_api_key),
        },
      });
      return;
    }

    if (method === 'POST') {
      const rawBody = await readRequestBody(request);
      const data = JSON.parse(rawBody || '{}');
      const workspaceId = getRequestWorkspaceId(request, data);
      const secrets = data.secrets || data;
      const { admin } = await requireWorkspaceMember(request, workspaceId, { roles: ['owner'] });

      console.log(`Vault Save: Updating credentials for workspace: ${workspaceId}`);

      const { data: existing, error: readError } = await admin
        .from('operator_vault')
        .select('officernd_client_id,officernd_client_secret,nexudus_client_id,nexudus_client_secret,kisi_api_key,kisi_place_id,twilio_account_sid,twilio_auth_token,twilio_number,stripe_secret_key,deskworks_api_key,deskworks_host_domain')
        .eq('workspace_id', workspaceId)
        .maybeSingle();

      if (readError) {
        throw readError;
      }

      if (!process.env.SELLSPACE_VAULT_KEY) {
        response.status(503).json({ status: 'error', message: 'Configure SELLSPACE_VAULT_KEY on the server before saving provider credentials.' });
        return;
      }
      for (const [field, value] of Object.entries(existing || {})) {
        existing[field] = openSecret(workspaceId, field, value);
      }
      const merged = {
        workspace_id: workspaceId,
        officernd_client_id: preserveSecret(secrets.officerndClientId, existing?.officernd_client_id),
        officernd_client_secret: preserveSecret(secrets.officerndClientSecret, existing?.officernd_client_secret),
        nexudus_client_id: preserveSecret(secrets.nexudusClientId, existing?.nexudus_client_id),
        nexudus_client_secret: preserveSecret(secrets.nexudusClientSecret, existing?.nexudus_client_secret),
        kisi_api_key: preserveSecret(secrets.kisiApiKey, existing?.kisi_api_key),
        kisi_place_id: preserveSecret(secrets.kisiPlaceId, existing?.kisi_place_id),
        twilio_account_sid: preserveSecret(secrets.twilioAccountSid, existing?.twilio_account_sid),
        twilio_auth_token: preserveSecret(secrets.twilioAuthToken, existing?.twilio_auth_token),
        twilio_number: preserveSecret(secrets.twilioNumber, existing?.twilio_number),
        stripe_secret_key: preserveSecret(secrets.stripeSecretKey, existing?.stripe_secret_key),
        deskworks_api_key: preserveSecret(secrets.deskworksApiKey, existing?.deskworks_api_key),
        deskworks_host_domain: preserveSecret(secrets.deskworksHostDomain, existing?.deskworks_host_domain),
      };

      const { error: upsertErr } = await admin
        .from('operator_vault')
        .upsert(sealVault(merged));

      if (upsertErr) {
        throw upsertErr;
      }

      response.status(200).json({
        status: 'success',
        message: 'Credentials safely locked in operator private database vault.',
      });
      return;
    }

    response.setHeader('Allow', 'GET, POST');
    response.status(405).json({ error: `Method ${method} not allowed` });
  } catch (err) {
    console.error('Vault handler error:', err.status ? `${err.status} ${err.message}` : err);
    handleApiError(response, err, 'Failed to access or modify secure private credentials vault.');
  }
};
