// Decides which workspace a sign-in belongs to.
//
// The order matters. An invitation is accepted before anything is provisioned,
// so someone invited into a workspace joins that workspace instead of being
// given an empty one of their own. An existing membership always wins over a
// new workspace, and a new workspace is only created when the caller allows it.
//
// Plain JavaScript with injected dependencies so the ordering rules can be
// tested without a browser or a database.

export const INVITE_WRONG_EMAIL = 'invite_wrong_email'

function invitationError(message) {
  const error = new Error(message || 'This invitation was sent to a different email address. Sign in with that address to accept it.')
  error.code = INVITE_WRONG_EMAIL
  error.status = 403
  // The link stays in storage: the invited person has to sign in with the
  // address it was sent to.
  error.keepInvite = true
  return error
}

/**
 * @param {object} options
 * @param {string|null} options.inviteToken    pending invitation from the URL fragment, if any
 * @param {(token: string) => Promise<{ok: boolean, status?: number, workspaceId?: string, message?: string}>} options.acceptInvitation
 * @param {() => Promise<string|null>} options.pickWorkspace  existing membership, last used first
 * @param {(name: string) => Promise<string>} options.provision
 * @param {boolean} options.allowProvision
 * @param {string} [options.provisionName]
 * @returns {Promise<{workspaceId: string, notice: string, invitation: 'accepted'|'failed'|'none'}>}
 */
export async function resolveSignInWorkspace(options) {
  const { inviteToken, acceptInvitation, pickWorkspace, provision, allowProvision, provisionName } = options

  let notice = ''
  let invitation = 'none'

  if (inviteToken) {
    const result = await acceptInvitation(inviteToken)
    if (result && result.ok && result.workspaceId) {
      return { workspaceId: result.workspaceId, notice: '', invitation: 'accepted' }
    }
    if (result && result.status === 403) throw invitationError(result.message)
    // Expired, withdrawn, already used or unreachable: fall through to a
    // workspace the person already belongs to. Nothing is provisioned before
    // that is checked.
    notice = (result && result.message) || ''
    invitation = 'failed'
  }

  const existing = await pickWorkspace()
  if (existing) return { workspaceId: existing, notice, invitation }

  if (!allowProvision) {
    if (invitation === 'failed') {
      throw new Error(notice || 'That invitation can no longer be used, and this account is not part of a workspace yet. Ask an owner for a new invitation.')
    }
    throw new Error('This account is not part of a workspace yet. Ask an owner to invite you, then open the invitation link again.')
  }

  const workspaceId = await provision(provisionName || 'My Coworking Space')
  return { workspaceId, notice, invitation }
}
