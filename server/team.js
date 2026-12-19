// Team management: members, roles and invitations for one workspace.
//
// Served from api/vault.js (?action=team) because Vercel Hobby allows 12
// functions; vercel.json rewrites /api/team there.
//
// Roles: owner, admin, operator, viewer.
//   - Any member can see who is on the team.
//   - Owners and admins invite; only owners can invite or promote an admin
//     or owner, change roles, or remove an admin or owner.
//   - Admins can remove operators and viewers. Nobody can remove or demote the last owner.
// Invitation tokens are random, shown once, stored as SHA-256 hashes, expire
// after 7 days and are single-use. Accepting requires the signed-in user's
// email to match the invited address.

const crypto = require('crypto');
const auth = require('./auth');
const { readLimitedBody } = require('./httpBody');

const ROLES = ['owner', 'admin', 'operator', 'viewer'];
const INVITE_TTL_DAYS = 7;
const MAX_PENDING_INVITES = 50;
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function hashToken(token) {
  return crypto.createHash('sha256').update(token).digest('hex');
}

function normalizeEmail(value) {
  return String(value || '').trim().toLowerCase();
}

function fail(status, message) {
  return new auth.ApiAuthError(status, message);
}

function appOrigin(request) {
  const headers = request.headers || {};
  const configured = process.env.APP_URL || process.env.VITE_APP_URL || '';
  if (configured) return configured.replace(/\/$/, '');
  const origin = headers.origin || '';
  if (/^https?:\/\/[^/\s]+$/i.test(origin)) return origin;
  const host = headers['x-forwarded-host'] || headers.host || '';
  const proto = headers['x-forwarded-proto'] || (/^(localhost|127\.0\.0\.1)(:\d+)?$/.test(host) ? 'http' : 'https');
  return host ? `${proto}://${host}` : '';
}

async function loadMembers(admin, workspaceId) {
  const { data, error } = await admin
    .from('workspace_members')
    .select('user_id, role, created_at')
    .eq('workspace_id', workspaceId);
  if (error) throw new Error('Member list failed');
  const members = [];
  for (const row of data || []) {
    let email = '';
    try {
      const { data: found } = await admin.auth.admin.getUserById(row.user_id);
      email = found && found.user ? found.user.email || '' : '';
    } catch {
      email = '';
    }
    members.push({ userId: row.user_id, email, role: row.role, joinedAt: row.created_at });
  }
  return members;
}

async function handleList(request, response) {
  const workspaceId = auth.getRequestWorkspaceId(request);
  const { admin, user, membership } = await auth.requireWorkspaceMember(request, workspaceId);
  const members = (await loadMembers(admin, workspaceId)).map(member => ({ ...member, isYou: member.userId === user.id }));
  let invites = [];
  if (membership.role === 'owner' || membership.role === 'admin') {
    const { data, error } = await admin
      .from('workspace_invitations')
      .select('id, email, role, created_at, expires_at')
      .eq('workspace_id', workspaceId)
      .is('accepted_at', null)
      .is('revoked_at', null);
    if (error) throw new Error('Invite list failed');
    const now = Date.now();
    invites = (data || [])
      .filter(invite => new Date(invite.expires_at).getTime() > now)
      .map(invite => ({ id: invite.id, email: invite.email, role: invite.role, created_at: invite.created_at, expires_at: invite.expires_at }));
  }
  response.status(200).json({ status: 'success', yourRole: membership.role, members, invites });
}

async function handleInvite(request, response, fields) {
  const workspaceId = auth.getRequestWorkspaceId(request, fields);
  const { admin, user, membership } = await auth.requireWorkspaceMember(request, workspaceId, { roles: ['owner', 'admin'] });

  const email = normalizeEmail(fields.email);
  if (!EMAIL_PATTERN.test(email) || email.length > 254) throw fail(400, 'Enter a valid email address.');
  const role = String(fields.role || 'operator');
  if (!ROLES.includes(role)) throw fail(400, 'Role must be owner, admin, operator or viewer.');
  if (!['operator', 'viewer'].includes(role) && membership.role !== 'owner') throw fail(403, 'Only an owner can invite an admin or owner.');

  const members = await loadMembers(admin, workspaceId);
  if (members.some(member => normalizeEmail(member.email) === email)) {
    throw fail(409, 'That person is already a member of this workspace.');
  }

  const { data: pending, error: pendingError } = await admin
    .from('workspace_invitations')
    .select('id, email, expires_at')
    .eq('workspace_id', workspaceId)
    .is('accepted_at', null)
    .is('revoked_at', null);
  if (pendingError) throw new Error('Invite lookup failed');
  const now = new Date();
  const stale = (pending || []).filter(invite => normalizeEmail(invite.email) === email).map(invite => invite.id);
  const otherActiveInvites = (pending || []).filter(invite => !stale.includes(invite.id) && new Date(invite.expires_at) > now);
  if (otherActiveInvites.length >= MAX_PENDING_INVITES) throw fail(429, 'Too many pending invitations. Revoke some first.');

  // A new invitation for the same address replaces any pending link.
  if (stale.length) {
    const { error } = await admin.from('workspace_invitations')
      .update({ revoked_at: now.toISOString() })
      .in('id', stale)
      .is('accepted_at', null)
      .is('revoked_at', null);
    if (error) throw new Error('Invite replace failed');
  }

  const token = `ss_inv_${crypto.randomBytes(32).toString('base64url')}`;
  const row = {
    id: crypto.randomUUID(),
    workspace_id: workspaceId,
    email,
    role,
    token_hash: hashToken(token),
    invited_by: user.id,
    expires_at: new Date(now.getTime() + INVITE_TTL_DAYS * 86400000).toISOString(),
  };
  const { error } = await admin.from('workspace_invitations').insert(row);
  if (error) throw new Error('Invite create failed');

  const origin = appOrigin(request);
  response.status(201).json({
    status: 'success',
    invite: { id: row.id, email, role, expires_at: row.expires_at },
    // The token is returned once and travels in the URL fragment, which
    // browsers never send to a server.
    acceptUrl: `${origin}/app#invite=${token}`,
    delivery: 'not_sent',
    message: 'SellSpace does not email invitations. Send this link to the person yourself.',
  });
}

async function handleRevoke(request, response, fields) {
  const workspaceId = auth.getRequestWorkspaceId(request, fields);
  const { admin } = await auth.requireWorkspaceMember(request, workspaceId, { roles: ['owner', 'admin'] });
  const inviteId = String(fields.inviteId || '').trim();
  if (!inviteId) throw fail(400, 'inviteId is required.');
  const { error } = await admin
    .from('workspace_invitations')
    .update({ revoked_at: new Date().toISOString() })
    .eq('id', inviteId)
    .eq('workspace_id', workspaceId)
    .is('accepted_at', null)
    .is('revoked_at', null);
  if (error) throw new Error('Invite revoke failed');
  response.status(200).json({ status: 'success', revoked: true, inviteId });
}

async function teamRpc(admin, name, params) {
  const { data, error } = await admin.rpc(name, params);
  if (error) {
    const status = /^PT(400|403|404|409|410)$/.exec(error.code);
    if (status) throw fail(Number(status[1]), error.message);
    if (error.code === '22P02') throw fail(400, 'Invalid workspace or member ID.');
    throw new Error('Team database operation failed', { cause: error });
  }
  return data;
}

async function handleMembershipChange(request, response, fields) {
  const workspaceId = auth.getRequestWorkspaceId(request, fields);
  const { admin, user } = await auth.requireUser(request);
  const userId = String(fields.userId || '').trim();
  const changeRole = fields.action === 'set-role';
  const role = changeRole ? String(fields.role || '') : null;
  if (!workspaceId) throw fail(400, 'workspaceId is required.');
  if (!userId) throw fail(400, 'userId is required.');
  if (changeRole && !ROLES.includes(role)) throw fail(400, 'Role must be owner, admin, operator or viewer.');

  await teamRpc(admin, 'team_update_member', {
    p_workspace_id: workspaceId,
    p_actor_id: user.id,
    p_member_id: userId,
    p_action: fields.action,
    p_role: role,
  });

  const result = changeRole ? { role } : { removed: true };
  response.status(200).json({ status: 'success', userId, ...result });
}

async function handleAccept(request, response, fields) {
  const { admin, user } = await auth.requireUser(request);
  const token = String(fields.token || '').trim();
  if (!/^ss_inv_[A-Za-z0-9_-]{20,}$/.test(token)) throw fail(400, 'This invitation link is not valid.');

  const result = await teamRpc(admin, 'team_accept_invite', {
    p_token_hash: hashToken(token),
    p_user_id: user.id,
    p_user_email: normalizeEmail(user.email),
  });
  response.status(200).json({ status: 'success', ...result });
}

module.exports = async function teamHandler(request, response) {
  try {
    if (request.method === 'GET') {
      await handleList(request, response);
      return;
    }
    if (request.method !== 'POST') {
      response.setHeader('Allow', 'GET, POST');
      response.status(405).json({ error: 'Method not allowed' });
      return;
    }
    const fields = JSON.parse((await readLimitedBody(request, 8 * 1024)) || '{}');
    const handlers = {
      invite: handleInvite,
      'revoke-invite': handleRevoke,
      'set-role': handleMembershipChange,
      'remove-member': handleMembershipChange,
      accept: handleAccept,
    };
    const handler = handlers[fields.action];
    if (!handler) {
      response.status(400).json({ error: 'Bad Request', message: 'Unknown team action.' });
      return;
    }
    await handler(request, response, fields);
  } catch (error) {
    if (error && error.status === 413) {
      response.status(413).json({ error: 'Payload too large', message: 'The request body is too large.' });
      return;
    }
    if (error instanceof SyntaxError) {
      response.status(400).json({ error: 'Bad Request', message: 'The request body must be JSON.' });
      return;
    }
    auth.handleApiError(response, error, 'The team request could not be completed.');
  }
};

module.exports.hashToken = hashToken;
