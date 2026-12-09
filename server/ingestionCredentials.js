const crypto = require('crypto');
const auth = require('./auth');
const { readLimitedBody } = require('./httpBody');
const { generateIngestionToken } = require('./ingestionAuth');

const PUBLIC_COLUMNS = 'id, name, token_prefix, location_id, created_at, last_used_at, revoked_at, expires_at';

function workspaceIdFrom(request, fields = {}) {
  return auth.getRequestWorkspaceId(request, fields);
}

module.exports = async function handler(request, response) {
  try {
    if (request.method === 'GET') {
      const workspaceId = workspaceIdFrom(request);
      const { admin } = await auth.requireWorkspaceMember(request, workspaceId, { roles: ['owner', 'admin'] });
      const { data, error } = await admin
        .from('ingestion_credentials')
        .select(PUBLIC_COLUMNS)
        .eq('workspace_id', workspaceId);
      if (error) throw new Error('Credential list failed');
      response.status(200).json({ status: 'success', credentials: data || [] });
      return;
    }

    if (request.method !== 'POST') {
      response.setHeader('Allow', 'GET, POST');
      response.status(405).json({ error: 'Method not allowed' });
      return;
    }

    const rawBody = await readLimitedBody(request, 8 * 1024);
    const fields = JSON.parse(rawBody || '{}');
    const workspaceId = workspaceIdFrom(request, fields);
    const { admin, user } = await auth.requireWorkspaceMember(request, workspaceId, { roles: ['owner', 'admin'] });

    if (fields.action === 'revoke') {
      const credentialId = String(fields.credentialId || '').trim();
      if (!credentialId) {
        response.status(400).json({ error: 'Bad Request', message: 'credentialId is required.' });
        return;
      }
      const { error } = await admin
        .from('ingestion_credentials')
        .update({ revoked_at: new Date().toISOString() })
        .eq('id', credentialId)
        .eq('workspace_id', workspaceId);
      if (error) throw new Error('Credential revoke failed');
      response.status(200).json({ status: 'success', revoked: true, credentialId });
      return;
    }

    const name = String(fields.name || '').trim().slice(0, 120);
    if (!name) {
      response.status(400).json({ error: 'Bad Request', message: 'A credential name is required.' });
      return;
    }

    const issued = generateIngestionToken();
    const id = crypto.randomUUID();
    const row = {
      id,
      workspace_id: workspaceId,
      location_id: fields.locationId ? String(fields.locationId).slice(0, 80) : null,
      name,
      token_prefix: issued.tokenPrefix,
      token_hash: issued.tokenHash,
      created_by: user.id,
      expires_at: fields.expiresAt || null,
    };
    const { error } = await admin.from('ingestion_credentials').insert(row);
    if (error) throw new Error('Credential create failed');

    response.status(201).json({
      status: 'success',
      credential: {
        id,
        name,
        tokenPrefix: issued.tokenPrefix,
        locationId: row.location_id,
        expiresAt: row.expires_at,
      },
      token: issued.token,
      message: 'Copy this credential now. It is stored only as a hash and cannot be shown again.',
    });
  } catch (err) {
    if (err instanceof SyntaxError) {
      response.status(400).json({ error: 'Bad Request', message: 'The request body must be valid JSON.' });
      return;
    }
    auth.handleApiError(response, err, 'The ingestion credential could not be changed.');
  }
};
