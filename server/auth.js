/* global process */
const { createClient } = require('@supabase/supabase-js');

class ApiAuthError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

function sendJson(response, status, payload) {
  response.status(status).json(payload);
}

function getBearerToken(request) {
  const header = request.headers?.authorization || request.headers?.Authorization || '';
  const match = /^Bearer\s+(.+)$/i.exec(header);
  return match ? match[1].trim() : '';
}

function createAdminClient() {
  const supabaseUrl = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || '';
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY || '';

  if (!supabaseUrl || !serviceKey) {
    throw new ApiAuthError(503, 'Secure workspace services are not configured.');
  }

  return createClient(supabaseUrl, serviceKey);
}

async function requireUser(request) {
  const accessToken = getBearerToken(request);
  if (!accessToken) {
    throw new ApiAuthError(401, 'Authentication is required.');
  }

  const admin = createAdminClient();
  const { data, error } = await admin.auth.getUser(accessToken);
  if (error || !data?.user) {
    throw new ApiAuthError(401, 'Authentication is invalid or expired.');
  }

  return { admin, user: data.user };
}

async function requireWorkspaceMember(request, workspaceId, options = {}) {
  if (!workspaceId || typeof workspaceId !== 'string') {
    throw new ApiAuthError(400, 'workspaceId is required.');
  }

  const { admin, user } = await requireUser(request);
  const { data: membership, error } = await admin
    .from('workspace_members')
    .select('workspace_id, user_id, role')
    .eq('workspace_id', workspaceId)
    .eq('user_id', user.id)
    .maybeSingle();

  if (error) {
    throw new ApiAuthError(500, 'Workspace authorization could not be verified.');
  }

  if (!membership) {
    throw new ApiAuthError(403, 'You do not have access to this workspace.');
  }

  const permitted = options.roles || ['owner', 'admin', 'operator'];
  if (!permitted.includes(membership.role)) {
    throw new ApiAuthError(403, 'Your workspace role is not permitted for this action.');
  }

  return { admin, user, workspaceId, membership };
}

function getRequestWorkspaceId(request, fields = {}) {
  let queryWorkspaceId = request.query?.workspaceId || '';
  if (!queryWorkspaceId && request.url) {
    queryWorkspaceId = new URL(request.url, 'http://localhost').searchParams.get('workspaceId') || '';
  }
  return String(fields.workspaceId || queryWorkspaceId || '').trim();
}

function handleApiError(response, err, fallbackMessage) {
  if (err instanceof ApiAuthError) {
    sendJson(response, err.status, {
      error: err.status === 401 ? 'Unauthorized' : err.status === 403 ? 'Forbidden' : 'Request failed',
      message: err.message,
    });
    return true;
  }

  sendJson(response, 500, {
    error: 'Server Error',
    message: fallbackMessage || 'The request could not be completed.',
  });
  return true;
}

module.exports = {
  ApiAuthError,
  createAdminClient,
  getBearerToken,
  getRequestWorkspaceId,
  handleApiError,
  requireUser,
  requireWorkspaceMember,
  sendJson,
};
