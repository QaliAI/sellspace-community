import { lazy, Suspense, useEffect, useState, type ComponentType } from 'react'
import { capturePendingInvite } from './crm/team/teamSession'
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

function startDemoSession() {
  localStorage.setItem('sellspace_auth_session', JSON.stringify(demoAuthSession))
  localStorage.setItem('sellspace_onboarding_complete', 'true')
  localStorage.setItem('sellspace_demo_mode', 'true')
  return demoAuthSession
}

function savedSession(): AuthSession | null {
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

export default function App() {
  const [pathname] = useState(currentPath)
  const isDemo = pathname.startsWith('/demo')
  const isCrm = isDemo || pathname.startsWith('/app')
  // Move an invitation token from the URL fragment into storage before anything renders.
  useState(() => (isCrm && !isDemo ? capturePendingInvite() : null))
  const [session, setSession] = useState<AuthSession | null>(() => (isDemo ? startDemoSession() : savedSession()))
  const brandedWorkspace = useBrandedWorkspace(isCrm && !isDemo)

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
        <CrmPortal />
      ) : (
        <AuthPortal onAuthSuccess={setSession} brandedWorkspace={brandedWorkspace} />
      )}
    </ErrorBoundary>
  )
}
