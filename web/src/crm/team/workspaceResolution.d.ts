export declare const INVITE_WRONG_EMAIL = 'invite_wrong_email'

export interface InvitationResult {
  ok: boolean
  status?: number
  workspaceId?: string
  message?: string
}

export interface ResolveWorkspaceResult {
  workspaceId: string
  notice: string
  invitation: 'accepted' | 'failed' | 'none'
}

export declare function resolveSignInWorkspace(options: {
  inviteToken: string | null
  acceptInvitation: (token: string) => Promise<InvitationResult>
  pickWorkspace: () => Promise<string | null>
  provision: (name: string) => Promise<string>
  allowProvision: boolean
  provisionName?: string
}): Promise<ResolveWorkspaceResult>
