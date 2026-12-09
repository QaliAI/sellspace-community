/* global console */
const {
  createAdminClient,
  handleApiError,
  requireWorkspaceMember,
} = require('../server/auth');

function readRequestBody(request) {
  return new Promise((resolve, reject) => {
    let body = '';
    request.on('data', (chunk) => { body += chunk; });
    request.on('end', () => resolve(body));
    request.on('error', reject);
  });
}

function getQueryParam(request, name) {
  return request.query?.[name] || new URL(request.url, 'http://localhost').searchParams.get(name) || '';
}

module.exports = async function handler(request, response) {
  if (request.method !== 'POST') {
    response.setHeader('Allow', 'POST');
    response.status(405).json({ error: 'Method not allowed' });
    return;
  }

  try {
    const rawBody = await readRequestBody(request);
    const contentType = request.headers['content-type'] ?? '';
    const fields = contentType.includes('application/x-www-form-urlencoded')
      ? Object.fromEntries(new URLSearchParams(rawBody))
      : JSON.parse(rawBody || '{}');

    const action = getQueryParam(request, 'action') || fields.action;
    if (action === 'provision') {
      const accessToken = (fields.accessToken || '').trim();
      const workspaceName = (fields.workspaceName || '').trim();
      if (!accessToken || !workspaceName) {
        response.status(400).json({ error: 'Missing fields', message: 'accessToken and workspaceName are required.' });
        return;
      }

      const admin = createAdminClient();
      const { data: userData, error: userErr } = await admin.auth.getUser(accessToken);
      if (userErr || !userData?.user) {
        response.status(401).json({ error: 'Invalid session', message: 'Could not verify your authenticated session.' });
        return;
      }
      const userId = userData.user.id;

      const { data: existing } = await admin
        .from('workspace_members')
        .select('workspace_id')
        .eq('user_id', userId)
        .limit(1)
        .maybeSingle();
      if (existing && existing.workspace_id) {
        response.status(200).json({ status: 'success', workspaceId: existing.workspace_id, reused: true });
        return;
      }

      const { randomUUID } = require('crypto');
      const newWorkspaceId = randomUUID();

      const { error: wsErr } = await admin.from('workspaces').insert({ id: newWorkspaceId, name: workspaceName });
      if (wsErr) throw wsErr;

      const { error: memErr } = await admin.from('workspace_members').insert({
        workspace_id: newWorkspaceId,
        user_id: userId,
        role: 'owner',
      });
      if (memErr) throw memErr;

      const slug = workspaceName.toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 24) || 'hq';
      const newLocId = `loc-${slug}-${newWorkspaceId.slice(0, 8)}`;
      await admin.from('locations').insert({
        id: newLocId,
        workspace_id: newWorkspaceId,
        name: `${workspaceName} Central`,
        goals: ['occupancy', 'speed-to-lead'],
      });

      response.status(200).json({ status: 'success', workspaceId: newWorkspaceId, locationId: newLocId });
      return;
    }

    const provider = getQueryParam(request, 'provider') || fields.provider || 'officernd';
    const workspaceId = fields.workspaceId?.trim();
    if (!workspaceId) {
      response.status(400).json({ error: 'Bad Request', message: 'workspaceId is required.' });
      return;
    }

    const { admin } = await requireWorkspaceMember(request, workspaceId);
    let clientKey = fields.clientId || fields.apiKey || fields.clientSecret || '••••••••';
    const dryRun = fields.dryRun === 'true' || fields.dryRun === true;

    console.log(`Integration Sync: Consolidated handler hit for provider: ${provider}. Workspace: ${workspaceId}`);

    if (clientKey === '••••••••' || clientKey === 'â€¢â€¢â€¢â€¢â€¢â€¢â€¢â€¢' || !clientKey) {
      const { data: vault, error } = await admin
        .from('operator_vault')
        .select('kisi_api_key,officernd_client_id,nexudus_client_id,deskworks_api_key')
        .eq('workspace_id', workspaceId)
        .maybeSingle();

      if (error) {
        throw error;
      }

      if (vault) {
        if (provider === 'kisi') clientKey = vault.kisi_api_key || clientKey;
        else if (provider === 'officernd') clientKey = vault.officernd_client_id || clientKey;
        else if (provider === 'nexudus') clientKey = vault.nexudus_client_id || clientKey;
        else if (provider === 'deskworks') clientKey = vault.deskworks_api_key || clientKey;
      }
    }

    const knownProviders = new Set(['kisi', 'officernd', 'nexudus', 'deskworks']);
    if (!knownProviders.has(provider)) {
      response.status(501).json({
        status: 'not_configured',
        simulated: false,
        persisted: false,
        provider,
        message: 'This provider is not implemented. No records were imported.',
      });
      return;
    }

    console.log(`Integration sync requested for ${provider} in workspace ${workspaceId}. No external API was called.`);
    response.status(501).json({
      status: 'not_configured',
      simulated: false,
      persisted: false,
      provider,
      dryRun,
      credentialsPresent: Boolean(clientKey && clientKey !== '••••••••' && clientKey !== 'mock'),
      syncedInventory: [],
      syncedMembers: [],
      syncStatistics: {
        unitsProcessed: 0,
        membersProcessed: 0,
        totalMrrSynced: 0,
        conflictsIdentified: 0,
        dryRun,
      },
      message: `${provider} live sync is not implemented. Stored credentials were not used, and no inventory or members were imported. Use CSV import.`,
    });
  } catch (err) {
    console.error('Consolidated Sync error:', err.status ? `${err.status} ${err.message}` : err);
    handleApiError(response, err, 'Sync connector encountered a runtime error.');
  }
};
