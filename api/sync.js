const { manageCalendar, serveCalendar } = require('../server/tourCalendar');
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
  if (request.method === 'GET' && getQueryParam(request, 'feed')) {
    try { return await serveCalendar(getQueryParam(request, 'feed'), response); }
    catch { return response.status(503).end(); }
  }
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

      const { data, error } = await admin.rpc('provision_workspace',{ p_user:userId, p_name:workspaceName });
      if (error) throw error;
      response.status(200).json({ status: 'success', ...data });
      return;
    }

    const provider = getQueryParam(request, 'provider') || fields.provider || 'officernd';
    const workspaceId = fields.workspaceId?.trim();
    if (!workspaceId) {
      response.status(400).json({ error: 'Bad Request', message: 'workspaceId is required.' });
      return;
    }

    if (['create-calendar', 'revoke-calendar'].includes(action)) {
      return await manageCalendar(request, response, workspaceId, action);
    }
    const { admin } = await requireWorkspaceMember(request, workspaceId, { roles: ['owner','admin'] });
    if (action === 'preview-resources') {
      return await require('../server/resources').preview(admin, workspaceId, provider, fields.scope, response);
    }
    return response.status(501).json({
      status:'not_configured', simulated:false, persisted:false,
      message:'Use preview-resources to review available records before importing. Automatic sync is disabled.',
    });
  } catch (err) {
    console.error('Consolidated Sync error:', err.status ? `${err.status} ${err.message}` : err);
    handleApiError(response, err, 'Sync connector encountered a runtime error.');
  }
};
