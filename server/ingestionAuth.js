const crypto = require('crypto');
const { ApiAuthError } = require('./auth');

const TOKEN_PREFIX = 'ss_ing_';
const TOKEN_PATTERN = /^ss_ing_[A-Za-z0-9_-]{43}$/;
const QUERY_SECRET_PARAMS = ['apiKey', 'api_key', 'access_token', 'token', 'key', 'secret'];
const RATE_LIMIT_PER_MINUTE = 30;

function requestUrl(request) {
  return new URL(request.url || '/', `http://${request.headers?.host || 'localhost'}`);
}

function assertNoQuerySecret(request) {
  const url = requestUrl(request);
  for (const name of QUERY_SECRET_PARAMS) {
    if (url.searchParams.get(name)) {
      throw new ApiAuthError(401, 'Credentials must be sent in the Authorization header. Query-string secrets are not accepted.');
    }
  }
  return url;
}

function readBearerToken(request) {
  const header = request.headers?.authorization || request.headers?.Authorization || '';
  const match = /^Bearer\s+(\S+)$/i.exec(String(header).trim());
  const token = match ? match[1] : '';
  if (!TOKEN_PATTERN.test(token)) {
    throw new ApiAuthError(401, 'A workspace ingestion credential is required.');
  }
  return token;
}

function hashToken(token) {
  return crypto.createHash('sha256').update(token).digest('hex');
}

function generateIngestionToken() {
  const token = `${TOKEN_PREFIX}${crypto.randomBytes(32).toString('base64url')}`;
  return {
    token,
    tokenHash: hashToken(token),
    tokenPrefix: token.slice(0, 12),
  };
}

async function authenticateIngestionRequest(request, admin) {
  assertNoQuerySecret(request);
  const token = readBearerToken(request);
  const tokenHash = hashToken(token);
  const { data, error } = await admin
    .from('ingestion_credentials')
    .select('id, workspace_id, location_id, name, token_prefix, revoked_at, expires_at')
    .eq('token_hash', tokenHash)
    .maybeSingle();

  if (error || !data || data.revoked_at || (data.expires_at && new Date(data.expires_at).getTime() <= Date.now())) {
    throw new ApiAuthError(401, 'Ingestion credential is invalid or revoked.');
  }

  return data;
}

function assertCredentialWorkspace(credential, requestedIds) {
  for (const workspaceId of requestedIds) {
    if (workspaceId && workspaceId !== credential.workspace_id) {
      throw new ApiAuthError(403, 'This credential is not authorized for the requested workspace.');
    }
  }
}

function readIdempotencyKey(request) {
  const key = String(request.headers?.['idempotency-key'] || request.headers?.['Idempotency-Key'] || '').trim();
  if (!key) return '';
  if (!/^[A-Za-z0-9._:-]{8,128}$/.test(key)) {
    throw new ApiAuthError(400, 'Idempotency-Key must be 8 to 128 characters and use letters, numbers, or . _ : -.');
  }
  return key;
}

async function findIdempotentReplay(admin, credentialId, key) {
  if (!key) return null;
  const { data, error } = await admin
    .from('ingestion_events')
    .select('lead_id, status_code')
    .eq('credential_id', credentialId)
    .eq('idempotency_key', key)
    .maybeSingle();
  if (error) {
    throw new ApiAuthError(500, 'Ingestion authorization could not be verified.');
  }
  return data && data.lead_id ? data : null;
}

async function enforceIngestionRateLimit(admin, credentialId) {
  const since = new Date(Date.now() - 60_000).toISOString();
  const { count, error } = await admin
    .from('ingestion_events')
    .select('id', { count: 'exact', head: true })
    .eq('credential_id', credentialId)
    .gte('created_at', since);
  if (error) {
    throw new ApiAuthError(500, 'Ingestion authorization could not be verified.');
  }
  if ((count || 0) >= RATE_LIMIT_PER_MINUTE) {
    throw new ApiAuthError(429, 'Too many ingestion requests. Try again shortly.');
  }
}

module.exports = {
  RATE_LIMIT_PER_MINUTE,
  TOKEN_PATTERN,
  assertCredentialWorkspace,
  assertNoQuerySecret,
  authenticateIngestionRequest,
  enforceIngestionRateLimit,
  findIdempotentReplay,
  generateIngestionToken,
  hashToken,
  readIdempotencyKey,
  requestUrl,
};
