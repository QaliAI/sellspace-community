import React, { useState } from 'react'
import BrandLogo from './brand/BrandLogo'
import './crm/crm.css'
import { supabase } from './supabaseClient'
import { getPendingInvite, rememberWorkspace, resolveWorkspaceForSession } from './crm/team/teamSession'

interface AuthPortalProps {
  onAuthSuccess: (session: { user: { id: string; email: string }; workspaceId: string }) => void
  brandedWorkspace?: { id: string; name: string } | null
}

export default function AuthPortal({ onAuthSuccess, brandedWorkspace }: AuthPortalProps) {
  const [forgot, setForgot] = useState(false)
  const [isSignUp, setIsSignUp] = useState(false)
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [workspaceName, setWorkspaceName] = useState('')
  const [errorMessage, setErrorMessage] = useState('')
  const [statusMessage, setStatusMessage] = useState('')
  const [loading, setLoading] = useState(false)
  // An invitation link was opened before signing in: join that workspace
  // instead of being walked through creating a new one.
  const [invitePending] = useState(() => Boolean(getPendingInvite()))

  const handleAuthSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setErrorMessage('')
    setLoading(true)

    try {
      // Fail CLOSED: live auth must be configured. The only sanctioned mock
      // path is the explicit "Explore Demo Workspace" button below.
      if (!supabase) {
        setErrorMessage('Accounts are not set up on this copy yet. Add your Supabase keys (see docs/INSTALL.md), or open the sample workspace.')
        setLoading(false)
        return
      }

      if (forgot) {
        const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), {
          redirectTo: new URL('/app', window.location.origin).href,
        })
        if (error) throw error
        setForgot(false)
        setStatusMessage('If your account exists, check your inbox for a reset link.')
        return
      }

      if (isSignUp) {
        // --- SIGN UP & TENANT PROVISIONING ---
        if (!invitePending && !workspaceName.trim()) {
          setErrorMessage('Enter a name for your workspace.')
          setLoading(false)
          return
        }

        const { data, error } = await supabase.auth.signUp({
          email,
          password,
          options: { emailRedirectTo: new URL('/app', window.location.origin).href },
        })

        if (error) throw error

        // Persist the intended name so we can finish setup after email
        // confirmation if no session is returned immediately. Someone
        // accepting an invitation never creates a workspace, so there is
        // nothing to remember.
        if (!invitePending) localStorage.setItem('pending_workspace_name', workspaceName.trim())

        const signupToken = data.session?.access_token
        if (!signupToken) {
          // Email confirmation is enabled — no session yet. Fail closed and
          // guide the user instead of pretending the workspace exists.
          setStatusMessage('Account created. Open the confirmation email we sent, then sign in here to finish setting up your workspace.')
          setIsSignUp(false)
          setLoading(false)
          return
        }

        if (data.user) {
          // An invited person joins the inviting workspace. Anyone else is
          // provisioned server-side with the service role, because RLS
          // correctly blocks the browser from creating tenants.
          const resolved = await resolveWorkspaceForSession(signupToken, data.user.id, {
            allowProvision: !invitePending,
            provisionName: workspaceName.trim(),
          })
          localStorage.removeItem('pending_workspace_name')
          rememberWorkspace(resolved.workspaceId)
          setStatusMessage(resolved.notice)

          const session = {
            user: { id: data.user.id, email: data.user.email || '' },
            workspaceId: resolved.workspaceId
          }

          localStorage.setItem('sellspace_auth_session', JSON.stringify(session))
          localStorage.setItem('sellspace_demo_mode', 'false') // Explicitly clean slate
          onAuthSuccess(session)
        }
      } else {
        // --- SECURE SIGN IN ---
        const { data, error } = await supabase.auth.signInWithPassword({
          email,
          password
        })

        if (error) throw error

        if (data.user) {
          const signinToken = data.session?.access_token
          if (!signinToken) {
            throw new Error('Your session could not be verified. Please sign in again.')
          }
          const pendingName = localStorage.getItem('pending_workspace_name')
            || (email.split('@')[0] || 'My Coworking Space')

          let targetWorkspaceId = ''
          if (brandedWorkspace && !getPendingInvite()) {
            // A white-label domain pins sign-in to its own workspace, unless
            // the visitor arrived with an invitation for another one.
            targetWorkspaceId = brandedWorkspace.id
          } else {
            // An invitation is accepted before anything is provisioned, so an
            // invited person joins that workspace rather than being given an
            // empty one. Provisioning stays available for the email-confirmed
            // sign-up flow, where it is deferred to first sign-in.
            const resolved = await resolveWorkspaceForSession(signinToken, data.user.id, {
              allowProvision: true,
              provisionName: pendingName,
            })
            targetWorkspaceId = resolved.workspaceId
            setStatusMessage(resolved.notice)
            rememberWorkspace(resolved.workspaceId)
          }
          localStorage.removeItem('pending_workspace_name')

          const session = {
            user: { id: data.user.id, email: data.user.email || '' },
            workspaceId: targetWorkspaceId
          }

          localStorage.setItem('sellspace_auth_session', JSON.stringify(session))
          localStorage.setItem('sellspace_demo_mode', 'false') // Explicitly clean slate
          onAuthSuccess(session)
        }
      }
    } catch (err: any) {
      setErrorMessage(err.message || 'Something went wrong. Try again.')
    } finally {
      setLoading(false)
    }
  }

  const title = forgot ? 'Reset password' : brandedWorkspace
    ? `Sign in to ${brandedWorkspace.name}`
    : isSignUp ? (invitePending ? 'Create your account' : 'Create your workspace') : 'Sign in'

  return (
    <div className="crm-app crm-auth">
      <main className="crm-auth-card">
        <BrandLogo variant="full" tone="dark" size="md" className="crm-auth-logo" />
        <div className="crm-auth-heading">
          <h1>{title}</h1>
          <p>{isSignUp
            ? 'Leads, tours and deals for your coworking space. You can invite your team once you are in.'
            : 'The CRM for your coworking space.'}</p>
        </div>

        {!supabase && (
          <div className="crm-auth-notice">
            This copy is not connected to a database yet, so accounts are off. You can still look around the sample workspace.
          </div>
        )}

        {invitePending && !errorMessage && (
          <div className="crm-auth-notice ok">
            You have a workspace invitation. Sign in, or create an account, with the email address it was sent to and you will join that workspace.
          </div>
        )}

        {statusMessage && !errorMessage && (
          <div className="crm-auth-notice" role="status">{statusMessage}</div>
        )}

        {errorMessage && (
          <div className="crm-auth-notice error" role="alert">{errorMessage}</div>
        )}

        <form className="crm-auth-form" onSubmit={handleAuthSubmit}>
          {isSignUp && !invitePending && (
            <label className="crm-field">
              Workspace name
              <input
                className="crm-input"
                type="text"
                required
                autoComplete="organization"
                placeholder="e.g. Northside Coworking"
                value={workspaceName}
                onChange={e => setWorkspaceName(e.target.value)}
              />
            </label>
          )}
          <label className="crm-field">
            Work email
            <input
              className="crm-input"
              type="email"
              required
              autoComplete="email"
              value={email}
              onChange={e => setEmail(e.target.value)}
            />
          </label>
          {!forgot && <label className="crm-field">
            Password
            <input
              className="crm-input"
              type="password"
              required
              autoComplete={isSignUp ? 'new-password' : 'current-password'}
              value={password}
              onChange={e => setPassword(e.target.value)}
            />
          </label>}
          <button className="button primary" type="submit" disabled={loading}>
            {forgot ? 'Email reset link' : loading
              ? (isSignUp ? 'Creating your account…' : 'Signing in…')
              : (isSignUp ? (invitePending ? 'Create account' : 'Create workspace') : 'Sign in')}
          </button>
          {!supabase && <a className="button" href="/demo">Open the sample workspace</a>}
        </form>

        <div className="crm-auth-switch">
          {supabase && !isSignUp && <button type="button" onClick={() => {
            setForgot(!forgot)
            setPassword('')
            setStatusMessage('')
            setErrorMessage('')
          }}>{forgot ? 'Back to sign in' : 'Forgot password?'}</button>}
          {forgot ? null : isSignUp ? (
            <>Already have an account? <button type="button" onClick={() => setIsSignUp(false)}>Sign in instead</button></>
          ) : (
            <>New here? <button type="button" onClick={() => setIsSignUp(true)}>{invitePending ? 'Create an account' : 'Create a workspace'}</button></>
          )}
        </div>
      </main>
      {supabase && <a className="crm-auth-demo" href="/demo">Open the sample workspace</a>}
    </div>
  )
}
