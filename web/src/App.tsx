import { lazy, Suspense, useEffect, useState, type ComponentType } from 'react'
import { chooseWorkspace, capturePendingInvite, signOutEverywhereLocal } from './crm/team/teamSession'
import CrmPortal from './CrmPortal'
import { ErrorBoundary } from './ErrorBoundary'
import AuthPortal from './AuthPortal'
import { supabase } from './supabaseClient'

type AuthSession = {
  user: { id: string; email: string }
  workspaceId: string
}

type BrandedWorkspace = { id: string; name: string }

const demoAuthSession: AuthSession = {
  user: { id: 'mock-user-uuid-99999', email: 'demo@sellspace.ai' },
  workspaceId: 'mock-workspace-uuid-12345',
}

function developmentFixture(): AuthSession | null {
  if (supabase || !import.meta.env.DEV) return null
  try {
    const saved = localStorage.getItem('sellspace_auth_session')
    return saved ? JSON.parse(saved) : null
  } catch {
    return null
  }
}

// A host may add its own public website under src/site/. The Community Edition
// ships without one, so every address outside /demo opens the CRM.
const siteModule = Object.values(import.meta.glob<{ default: ComponentType }>('./site/MarketingSite.tsx'))[0]
const PublicSite = siteModule ? lazy(siteModule) : null

function currentPath() {
  const { pathname, search, hash } = window.location
  const crmRoute = pathname.startsWith('/app') || pathname.startsWith('/demo')
  if (!crmRoute && !PublicSite) {
    window.history.replaceState(null, '', `/app${search}${hash}`)
    return '/app'
  }
  return pathname
}

// On a workspace's own domain or subdomain, the sign-in page shows that workspace's name.
function useBrandedWorkspace(enabled: boolean) {
  const [workspace, setWorkspace] = useState<BrandedWorkspace | null>(null)

  useEffect(() => {
    const hostSuffix = import.meta.env.VITE_WORKSPACE_HOST_SUFFIX?.trim().toLowerCase()
    if (!enabled || !supabase || !hostSuffix) return
    const client = supabase
    const hostname = window.location.hostname
    if (['localhost', '127.0.0.1', hostSuffix, `www.${hostSuffix}`].includes(hostname)) return

    const prefix = hostname.endsWith(`.${hostSuffix}`) ? hostname.slice(0, -hostSuffix.length - 1) : ''
    const [field, value] = prefix && !prefix.includes('.') ? ['subdomain', prefix] : ['custom_domain', hostname]
    let cancelled = false
    client
      .from('workspaces')
      .select('id, name')
      .eq(field, value)
      .single()
      .then(({ data, error }) => {
        if (!cancelled && data && !error) setWorkspace({ id: data.id, name: data.name })
      })
    return () => {
      cancelled = true
    }
  }, [enabled])

  return workspace
}

// Supabase removes the fragment after exchanging the recovery link.
const recoveryLink = new URLSearchParams(location.hash.slice(1)).get('type') === 'recovery'

function PasswordRecovery() {
  const [password, setPassword] = useState('')
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(false)
  return <div className="crm-app crm-auth"><main className="crm-auth-card">
    <h1>Choose a new password</h1>
    <form className="crm-auth-form" onSubmit={async event => {
      event.preventDefault()
      if (!supabase || busy) return
      setBusy(true)
      try {
        const { error } = await supabase.auth.updateUser({ password })
        if (error) throw error
        await signOutEverywhereLocal()
        window.location.replace('/app')
      } catch {
        setMessage('Could not update your password. Check the password requirements or request a fresh link.')
        setBusy(false)
      }
    }}>
      <label className="crm-field">New password
        <input className="crm-input" autoComplete="new-password" type="password" minLength={8} required
          value={password} onChange={event => setPassword(event.target.value)} />
      </label>
      <button type="submit" className="button primary" disabled={busy}>Update password</button>
      {message && <p role="alert">{message}</p>}
      <a href="/app">Back to sign in</a>
    </form>
  </main></div>
}

export default function App() {
  const [pathname] = useState(currentPath)
  const isDemo = pathname.startsWith('/demo')
  const isCrm = isDemo || pathname.startsWith('/app')
  // Move an invitation token from the URL fragment into storage before anything renders.
  useState(() => (isCrm && !isDemo ? capturePendingInvite() : null))
  const [session, setSession] = useState<AuthSession | null>(() => isDemo ? demoAuthSession : developmentFixture())
  const [restoring, setRestoring] = useState(Boolean(isCrm && !isDemo && supabase && !recoveryLink))
  useEffect(() => {
    if (!supabase || !restoring) return
    const client = supabase
    let cancelled = false
    void (async () => {
      try {
        // Supabase owns authentication. Never trust or duplicate a locally serialized user.
        localStorage.removeItem('sellspace_auth_session')
        const { data } = await client.auth.getSession()
        const user = data.session?.user
        if (!user || cancelled) return
        const workspaceId = await chooseWorkspace(user.id)
        if (!cancelled && workspaceId) setSession({user:{id:user.id,email:user.email || ''},workspaceId})
      } catch {
        // An unavailable session falls back to explicit sign-in.
      } finally {
        if (!cancelled) setRestoring(false)
      }
    })()
    return () => { cancelled = true }
  }, [restoring])
  const brandedWorkspace = useBrandedWorkspace(isCrm && !isDemo)

  if (isCrm && !isDemo && supabase && recoveryLink) return <PasswordRecovery />

  if (restoring) return <p role="status">Checking workspace access…</p>

  if (!isCrm && PublicSite) {
    return (
      <Suspense fallback={null}>
        <PublicSite />
      </Suspense>
    )
  }

  return (
    <ErrorBoundary>
      {session ? (
        <CrmPortal activeWorkspaceId={session.workspaceId} />
      ) : (
        <AuthPortal onAuthSuccess={setSession} brandedWorkspace={brandedWorkspace} />
      )}
    </ErrorBoundary>
  )
}
