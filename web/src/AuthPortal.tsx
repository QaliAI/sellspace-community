import React, { useState } from 'react'
import { supabase } from './supabaseClient'
import { getPendingInvite, rememberWorkspace, resolveWorkspaceForSession } from './crm/team/teamSession'

interface AuthPortalProps {
  onAuthSuccess: (session: { user: { id: string; email: string }; workspaceId: string }) => void
  brandedWorkspace?: { id: string; name: string } | null
}

function LogoWordmark() {
  return (
    <div style={{ display: 'inline-flex', alignItems: 'center', gap: '8px' }}>
      <svg width="24" height="24" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg" style={{ color: 'var(--green, #10b981)' }}>
        <path d="M13 2L3 14H12L11 22L21 10H12L13 2Z" fill="currentColor" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
      </svg>
      <span style={{ fontSize: '20px', fontWeight: '950', letterSpacing: '-0.03em', color: 'var(--ink, #0f172a)' }}>
        SellSpace<span style={{ color: 'var(--green, #10b981)' }}>.ai</span>
      </span>
    </div>
  )
}

export default function AuthPortal({ onAuthSuccess, brandedWorkspace }: AuthPortalProps) {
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

  const handleDemoExplore = () => {
    setLoading(true)
    setTimeout(() => {
      const demoSession = {
        user: { id: 'mock-user-uuid-99999', email: 'demo@sellspace.ai' },
        workspaceId: brandedWorkspace ? brandedWorkspace.id : 'mock-workspace-uuid-12345'
      }
      localStorage.setItem('sellspace_auth_session', JSON.stringify(demoSession))
      localStorage.setItem('sellspace_onboarding_complete', 'true')
      localStorage.setItem('sellspace_demo_mode', 'true') // Pre-seed showroom presentation telemetry
      onAuthSuccess(demoSession)
      setLoading(false)
    }, 800)
  }

  const handleAuthSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setErrorMessage('')
    setLoading(true)

    try {
      // Fail CLOSED: live auth must be configured. The only sanctioned mock
      // path is the explicit "Explore Demo Workspace" button below.
      if (!supabase) {
        setErrorMessage('Live authentication is not configured for this environment. Use the “Explore Demo Workspace” button, or set the Supabase keys to enable real accounts.')
        setLoading(false)
        return
      }

      if (isSignUp) {
        // --- SIGN UP & TENANT PROVISIONING ---
        if (!invitePending && !workspaceName.trim()) {
          setErrorMessage('Please enter your brand or workspace name.')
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
          setErrorMessage('Account created. Please confirm your email, then sign in to finish setting up your workspace.')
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
      console.error('Authentication Error:', err)
      setErrorMessage(err.message || 'An unexpected error occurred during validation.')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div style={{
      minHeight: '100vh',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      background: 'var(--bg, #f6f8fb)',
      fontFamily: 'Inter, system-ui, sans-serif',
      padding: '24px',
      color: 'var(--ink, #0f172a)'
    }}>
      <div style={{
        background: 'var(--white, #ffffff)',
        border: '1px solid var(--line, rgba(15, 23, 42, 0.09))',
        borderRadius: '16px',
        padding: '40px',
        width: '100%',
        maxWidth: '440px',
        boxShadow: 'var(--shadow, 0 20px 48px rgba(15, 23, 42, 0.10))',
        display: 'grid',
        gap: '24px'
      }}>
        {/* Brand Header */}
        <div style={{ textAlign: 'center', display: 'grid', gap: '8px', justifyItems: 'center' }}>
          <LogoWordmark />
          <span style={{ fontSize: '13px', color: '#64748b', fontWeight: '500' }}>
            SellSpace AI Command Console
          </span>
        </div>

        {/* Title */}
        <h2 style={{ fontSize: '20px', fontWeight: '900', margin: 0, letterSpacing: '-0.02em', textAlign: 'center', color: '#0f172a' }}>
          {brandedWorkspace ? `${brandedWorkspace.name} Portal` : (isSignUp ? 'Establish Operator Account' : 'Operator Portal Sign In')}
        </h2>

        {!supabase && (
          <div style={{
            background: 'rgba(99, 102, 241, 0.08)',
            border: '1px solid rgba(99, 102, 241, 0.16)',
            borderRadius: '8px',
            padding: '12px 16px',
            fontSize: '13px',
            color: '#6366f1',
            lineHeight: '1.45',
            textAlign: 'center'
          }}>
            ✨ <strong>Sandbox Demo Mode Active</strong><br/>
            Click the "Explore Demo Workspace" button below for instant console access.
          </div>
        )}

        {invitePending && !errorMessage && (
          <div style={{
            background: 'rgba(16, 185, 129, 0.08)',
            border: '1px solid rgba(16, 185, 129, 0.2)',
            borderRadius: '8px',
            padding: '12px 16px',
            fontSize: '13px',
            color: '#047857',
            lineHeight: '1.45'
          }}>
            You have a workspace invitation. Sign in, or create an account, with the email address it was sent to and you will join that workspace.
          </div>
        )}

        {statusMessage && !errorMessage && (
          <div style={{
            background: 'rgba(15, 23, 42, 0.05)',
            border: '1px solid rgba(15, 23, 42, 0.12)',
            borderRadius: '8px',
            padding: '12px 16px',
            fontSize: '13px',
            color: '#334155',
            lineHeight: '1.45'
          }} role="status">
            {statusMessage}
          </div>
        )}

        {errorMessage && (
          <div style={{
            background: 'rgba(239, 68, 68, 0.08)',
            border: '1px solid rgba(239, 68, 68, 0.2)',
            borderRadius: '8px',
            padding: '12px 16px',
            fontSize: '13px',
            color: '#ef4444',
            lineHeight: '1.4'
          }}>
            ⚠️ {errorMessage}
          </div>
        )}

        {/* Form elements */}
        <form onSubmit={handleAuthSubmit} style={{ display: 'grid', gap: '16px', background: 'transparent', border: 'none', padding: 0, backdropFilter: 'none', boxShadow: 'none' }}>
          {isSignUp && !invitePending && (
            <div style={{ display: 'grid', gap: '6px' }}>
              <label style={{ fontSize: '12px', fontWeight: '800', textTransform: 'uppercase', letterSpacing: '0.05em', color: '#64748b' }}>
                Coworking Brand Name
              </label>
              <input
                type="text"
                required
                placeholder="e.g. Austin Innovation Hub"
                value={workspaceName}
                onChange={e => setWorkspaceName(e.target.value)}
                style={{
                  background: '#ffffff',
                  border: '1.5px solid rgba(15, 23, 42, 0.12)',
                  borderRadius: '8px',
                  padding: '12px 16px',
                  fontSize: '14px',
                  color: '#0f172a',
                  outline: 'none',
                  transition: 'border 200ms ease'
                }}
              />
            </div>
          )}

          <div style={{ display: 'grid', gap: '6px' }}>
            <label style={{ fontSize: '12px', fontWeight: '800', textTransform: 'uppercase', letterSpacing: '0.05em', color: '#64748b' }}>
              Work Email Address
            </label>
            <input
              type="email"
              required
              placeholder="operator@brand.com"
              value={email}
              onChange={e => setEmail(e.target.value)}
              style={{
                background: '#ffffff',
                border: '1.5px solid rgba(15, 23, 42, 0.12)',
                borderRadius: '8px',
                padding: '12px 16px',
                fontSize: '14px',
                color: '#0f172a',
                outline: 'none',
                transition: 'border 200ms ease'
              }}
            />
          </div>

          <div style={{ display: 'grid', gap: '6px' }}>
            <label style={{ fontSize: '12px', fontWeight: '800', textTransform: 'uppercase', letterSpacing: '0.05em', color: '#64748b' }}>
              Password
            </label>
            <input
              type="password"
              required
              placeholder="••••••••"
              value={password}
              onChange={e => setPassword(e.target.value)}
              style={{
                background: '#ffffff',
                border: '1.5px solid rgba(15, 23, 42, 0.12)',
                borderRadius: '8px',
                padding: '12px 16px',
                fontSize: '14px',
                color: '#0f172a',
                outline: 'none',
                transition: 'border 200ms ease'
              }}
            />
          </div>

          <button
            type="submit"
            disabled={loading}
            style={{
              background: '#10b981',
              color: '#ffffff',
              border: 'none',
              borderRadius: '8px',
              padding: '14px',
              fontWeight: '950',
              fontSize: '14px',
              cursor: 'pointer',
              boxShadow: '0 4px 14px rgba(16, 185, 129, 0.2)',
              transition: 'transform 200ms ease, filter 200ms ease',
              marginTop: '8px'
            }}
          >
            {loading ? '🔄 Verifying Credentials...' : isSignUp ? '🚀 Create Active Workspace' : '🔑 Sign In to Console'}
          </button>

          <button
            type="button"
            disabled={loading}
            onClick={handleDemoExplore}
            style={{
              background: '#f8fafc',
              border: '1.5px solid rgba(15, 23, 42, 0.12)',
              color: '#0f172a',
              borderRadius: '8px',
              padding: '12px',
              fontWeight: '900',
              fontSize: '13.5px',
              cursor: 'pointer',
              transition: 'all 200ms ease',
              marginTop: '4px'
            }}
            onMouseOver={(e) => {
              e.currentTarget.style.background = '#e2e8f0';
            }}
            onMouseOut={(e) => {
              e.currentTarget.style.background = '#f8fafc';
            }}
          >
            🔮 Explore Demo Workspace (Instant Access)
          </button>
        </form>

        <div style={{ textAlign: 'center', fontSize: '13px', color: '#64748b', borderTop: '1px solid rgba(15, 23, 42, 0.09)', paddingTop: '20px' }}>
          {isSignUp ? (
            <span>
              Already managing a workspace?{' '}
              <button
                onClick={() => setIsSignUp(false)}
                style={{ background: 'none', border: 'none', color: 'var(--green-dark, #059669)', fontWeight: '800', cursor: 'pointer', padding: 0 }}
              >
                Sign In
              </button>
            </span>
          ) : (
            <span>
              New coworking operator?{' '}
              <button
                onClick={() => setIsSignUp(true)}
                style={{ background: 'none', border: 'none', color: 'var(--green-dark, #059669)', fontWeight: '800', cursor: 'pointer', padding: 0 }}
              >
                Sign Up & Provision
              </button>
            </span>
          )}
        </div>
      </div>
    </div>
  )
}
