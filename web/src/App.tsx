import { useEffect, useMemo, useState, type CSSProperties } from 'react'
import {
  siGooglecalendar,
  siHubspot,
  siQuickbooks,
  siStripe,
  siZapier,
  type SimpleIcon,
} from 'simple-icons'
import { canonicalUrl, getSeoRoute, normalizePath, structuredDataForRoute } from './seo'
import { operationsContact } from './funding'
import { capturePendingInvite } from './crm/team/teamSession'
import CrmPortal from './CrmPortal'
import HormoziFunnel from './HormoziFunnel'
import CommunityEditionPage from './CommunityEditionPage'
import { ErrorBoundary } from './ErrorBoundary'
import AuthPortal from './AuthPortal'
import { supabase } from './supabaseClient'
import { describeInquiryOutcome, type InquiryOutcome } from './inquiryOutcome'
import BrandLogo from './brand/BrandLogo'

type Partner = {
  name: string
  category: string
  icon?: SimpleIcon
  initials?: string
}

type Employee = {
  name: string
  role: string
  metric: string
  tasks: string[]
}

type StoryStep = {
  title: string
  copy: string
  result: string
}

type LaunchPackage = {
  name: string
  timeline: string
  price: string
  bestFor: string
  includes: string[]
}

type LocationProfile = {
  name: string
  market: string
  profile: string
  tools: string[]
  goals: string[]
}

type BlueprintAgent = {
  name: string
  signal: string
  output: string
  source: string
}

type AuthSession = {
  user: { id: string; email: string }
  workspaceId: string
}

const demoAuthSession: AuthSession = {
  user: { id: 'mock-user-uuid-99999', email: 'demo@sellspace.ai' },
  workspaceId: 'mock-workspace-uuid-12345',
}

function initializeDemoWorkspaceSession() {
  localStorage.setItem('sellspace_auth_session', JSON.stringify(demoAuthSession))
  localStorage.setItem('sellspace_onboarding_complete', 'true')
  localStorage.setItem('sellspace_demo_mode', 'true')
  return demoAuthSession
}

const partners: Partner[] = [
  { name: 'OfficeRnD', category: 'Workspace OS', initials: 'OR' },
  { name: 'Nexudus', category: 'Workspace OS', initials: 'NX' },
  { name: 'Coworks', category: 'Workspace OS', initials: 'CW' },
  { name: 'Kisi', category: 'Access control', initials: 'KI' },
  { name: 'Google Calendar', category: 'Scheduling', icon: siGooglecalendar },
  { name: 'Outlook', category: 'Scheduling', initials: 'OU' },
  { name: 'Stripe', category: 'Payments', icon: siStripe },
  { name: 'HubSpot', category: 'CRM', icon: siHubspot },
  { name: 'Zapier', category: 'Automation', icon: siZapier },
  { name: 'Slack', category: 'Team chat', initials: 'SL' },
  { name: 'Twilio', category: 'SMS and voice', initials: 'TW' },
  { name: 'QuickBooks', category: 'Accounting', icon: siQuickbooks },
]

const locationProfiles: LocationProfile[] = [
  {
    name: 'Downtown Flex Loft',
    market: 'Austin, TX',
    profile: '72 desks, 10 offices, event-heavy community, high inbound tour volume',
    tools: ['HubSpot', 'Google Calendar', 'Stripe', 'Kisi'],
    goals: ['Book tours faster', 'Watch competitors', 'Fill private offices'],
  },
  {
    name: 'Suburban Work Club',
    market: 'Plano, TX',
    profile: 'Private offices, hybrid teams, low social presence, strong local SEO upside',
    tools: ['Coworks', 'Outlook', 'QuickBooks', 'Slack'],
    goals: ['Local lead research', 'Content engine', 'Member retention'],
  },
  {
    name: 'Creative Campus',
    market: 'Nashville, TN',
    profile: 'Creators, studios, meeting rooms, event demand, variable day-pass traffic',
    tools: ['Nexudus', 'Stripe', 'Zapier', 'Twilio'],
    goals: ['Dynamic pricing', 'Event promotion', 'Owner briefings'],
  },
]

const blueprintAgents: BlueprintAgent[] = [
  {
    name: 'Market Scout',
    signal: 'Competitor and local demand research',
    output: 'Weekly competitor moves, keywords, offers, reviews, and expansion signals.',
    source: 'Market, website, reviews, maps',
  },
  {
    name: 'Dynamic Pricing Watcher',
    signal: 'Pricing and occupancy intelligence',
    output: 'Plan, day-pass, room, and private-office pricing recommendations by demand.',
    source: 'Plans, inventory, competitors',
  },
  {
    name: 'Content Studio',
    signal: 'Location-aware social and SEO content',
    output: 'Posts, newsletters, Google Business updates, event promos, and proof stories.',
    source: 'Events, members, market, brand',
  },
  {
    name: 'Project Manager',
    signal: 'Implementation and operator tasks',
    output: 'Launch checklist, owner approvals, staff tasks, blockers, and weekly releases.',
    source: 'Goals, integrations, SOPs',
  },
  {
    name: 'AI Front Desk',
    signal: 'Lead capture and tour conversion',
    output: 'Instant lead replies, qualification, tour booking, and CRM-ready summaries.',
    source: 'Website, CRM, calendar',
  },
  {
    name: 'Owner Brief',
    signal: 'Daily operating intelligence',
    output: 'Tours, revenue risks, support load, pricing alerts, and next best actions.',
    source: 'All connected systems',
  },
]

const storySteps: StoryStep[] = [
  {
    title: 'Inquiry lands',
    copy: 'A lead asks about plans, day passes, rooms, or private offices after hours.',
    result: 'Instant answer',
  },
  {
    title: 'Tour gets booked',
    copy: 'The AI qualifies intent, finds availability, confirms the tour, and writes the CRM note.',
    result: 'No inbox lag',
  },
  {
    title: 'Member support stays moving',
    copy: 'Common questions about Wi-Fi, access, invoices, bookings, and amenities get resolved or routed.',
    result: 'Less manager drag',
  },
  {
    title: 'Owner gets the brief',
    copy: 'Every morning starts with tours, revenue signals, occupancy movement, issues, and approvals.',
    result: 'Clear next moves',
  },
]

const employees: Employee[] = [
  {
    name: 'AI Front Desk',
    role: 'Answers every lead, books tours, confirms visits, and follows up until the next step is clear.',
    metric: 'Speed to lead',
    tasks: ['Website chat', 'Email replies', 'SMS follow-up', 'Tour booking'],
  },
  {
    name: 'AI Revenue Recovery',
    role: 'Finds stalled leads, missed renewals, failed payments, and quiet accounts before they leak out.',
    metric: 'Recovered revenue',
    tasks: ['Pipeline nudges', 'Payment reminders', 'Renewal prompts', 'Win-back loops'],
  },
  {
    name: 'AI Member Concierge',
    role: 'Handles safe, repetitive member questions and escalates the sensitive ones with context.',
    metric: 'Support hours saved',
    tasks: ['FAQ answers', 'Booking help', 'Amenity questions', 'Ticket summaries'],
  },
  {
    name: 'AI Ops Sync',
    role: 'Checks that CRM, calendars, billing, access, and task boards agree before problems hit the floor.',
    metric: 'Stack hygiene',
    tasks: ['Calendar sync', 'Access checks', 'Billing alerts', 'Task routing'],
  },
]

const packages: LaunchPackage[] = [
  {
    name: 'Front Desk Sprint',
    timeline: '10 business days',
    price: '$2.5k setup + $249/mo',
    bestFor: 'Independent spaces that need missed leads and slow follow-up fixed first.',
    includes: ['AI lead reply system', 'Tour booking flow', 'CRM handoff', 'Seven-day QA period'],
  },
  {
    name: 'Revenue Leak Audit',
    timeline: 'Free diagnostic',
    price: '$0 to start',
    bestFor: 'Operators who want the highest-ROI automation map before buying software.',
    includes: ['Lead response scorecard', 'Tech stack map', 'Opportunity estimate', '30-day launch plan'],
  },
  {
    name: 'Ops Autopilot',
    timeline: '30-45 days',
    price: '$7.5k setup + $799/mo',
    bestFor: 'Multi-location or growth-stage operators with messy workflows across tools.',
    includes: ['AI employee stack', 'Daily owner brief', 'Approval rules', 'Monthly optimization review'],
  },
]

const safeguards = [
  'Billing changes, refunds, discounts, access grants, and contracts stay human-approved by default.',
  'Read-only audit mode lets operators see recommendations before anything writes back to live systems.',
  'Every launch includes sandbox tests, fallback routing, and a named human owner for each workflow.',
  'Daily exception reports show what was handled, escalated, blocked, and ready for approval.',
]

declare global {
  interface Window {
    dataLayer?: unknown[]
  }
}

function trackEvent(event: string, properties: Record<string, unknown> = {}) {
  const detail = { event, ...properties }
  window.dataLayer = window.dataLayer ?? []
  window.dataLayer.push(detail)
  window.dispatchEvent(new CustomEvent('sellspace:analytics', { detail }))
}

function upsertMeta(selector: string, attributes: Record<string, string>) {
  let element = document.head.querySelector<HTMLMetaElement>(selector)

  if (!element) {
    element = document.createElement('meta')
    document.head.append(element)
  }

  Object.entries(attributes).forEach(([name, value]) => {
    element.setAttribute(name, value)
  })
}

function upsertLink(selector: string, attributes: Record<string, string>) {
  let element = document.head.querySelector<HTMLLinkElement>(selector)

  if (!element) {
    element = document.createElement('link')
    document.head.append(element)
  }

  Object.entries(attributes).forEach(([name, value]) => {
    element.setAttribute(name, value)
  })
}

function useRouteSeo(pathname: string) {
  useEffect(() => {
    const route = getSeoRoute(pathname)
    const canonical = route.path !== '/app' && route.path === normalizePath(pathname) ? canonicalUrl(route.path) : null

    document.title = route.title
    upsertMeta('meta[name="description"]', { name: 'description', content: route.description })
    upsertMeta('meta[name="keywords"]', { name: 'keywords', content: route.keywords.join(', ') })
    upsertMeta('meta[property="og:title"]', { property: 'og:title', content: route.title })
    upsertMeta('meta[property="og:description"]', { property: 'og:description', content: route.description })
    upsertMeta('meta[name="robots"]', { name: 'robots', content: canonical ? 'index,follow' : 'noindex,nofollow' })
    upsertMeta('meta[name="twitter:title"]', { name: 'twitter:title', content: route.title })
    upsertMeta('meta[name="twitter:description"]', { name: 'twitter:description', content: route.description })
    if (canonical) {
      upsertMeta('meta[property="og:url"]', { property: 'og:url', content: canonical })
      upsertLink('link[rel="canonical"]', { rel: 'canonical', href: canonical })
    } else {
      document.head.querySelector('meta[property="og:url"]')?.remove()
      document.head.querySelector('link[rel="canonical"]')?.remove()
    }

    let schema = document.head.querySelector<HTMLScriptElement>('script[data-route-schema="true"]')

    if (!canonical) {
      schema?.remove()
    } else {
      if (!schema) {
        schema = document.createElement('script')
        schema.type = 'application/ld+json'
        schema.dataset.routeSchema = 'true'
        document.head.append(schema)
      }
      schema.textContent = JSON.stringify(structuredDataForRoute(route))
    }
    window.dispatchEvent(new Event("sellspace:pageview"))
  }, [pathname])
}

function LogoMark({ tone = 'dark', size = 'sm' }: { tone?: 'dark' | 'light'; size?: 'sm' | 'md' | 'lg' }) {
  return (
    <span className="logo-lockup" aria-label="SellSpace AI" style={{ display: 'inline-flex', alignItems: 'center' }}>
      <BrandLogo variant="full" tone={tone} size={size} />
    </span>
  )
}

function PartnerLogo({ partner }: { partner: Partner }) {
  const style = partner.icon
    ? ({ '--partner-color': `#${partner.icon.hex}` } as CSSProperties)
    : undefined

  return (
    <article className="partner-tile" style={style}>
      <span className="partner-symbol" aria-hidden="true">
        {partner.icon ? (
          <svg viewBox="0 0 24 24">
            <path d={partner.icon.path} />
          </svg>
        ) : (
          partner.initials
        )}
      </span>
      <span className="partner-copy">
        <strong>{partner.name}</strong>
        <small>{partner.category}</small>
      </span>
    </article>
  )
}

function FlowMap({ activeStep }: { activeStep: number }) {
  return (
    <div className="floor-map" aria-label="Coworking automation flow preview">
      <div className="map-room room-lounge">
        <span>Lounge</span>
        <i />
        <i />
        <i />
      </div>
      <div className="map-room room-desk">
        <span>Hot desks</span>
        <i />
        <i />
        <i />
        <i />
      </div>
      <div className="map-room room-meeting">
        <span>Meeting</span>
        <i />
        <i />
      </div>
      <div className="map-room room-office">
        <span>Private offices</span>
        <i />
        <i />
        <i />
      </div>
      <div className="map-orbit" />
      {storySteps.map((step, index) => (
        <button
          className={`flow-node node-${index + 1} ${activeStep === index ? 'active' : ''}`}
          type="button"
          key={step.title}
          aria-label={step.title}
        >
          <span>{index + 1}</span>
        </button>
      ))}
      <div className="ai-core">
        <LogoMark />
        <small>{storySteps[activeStep].result}</small>
      </div>
    </div>
  )
}

function AgentFoundry({
  activeLocation,
  activeAgent,
  onLocationChange,
  onAgentChange,
}: {
  activeLocation: number
  activeAgent: number
  onLocationChange: (index: number) => void
  onAgentChange: (index: number) => void
}) {
  const location = locationProfiles[activeLocation]
  const agent = blueprintAgents[activeAgent]
  const readiness = 68 + activeLocation * 7 + activeAgent

  return (
    <section className="foundry-section" id="foundry">
      <div className="foundry-header">
        <div>
          <span>Location Agent Foundry</span>
          <h2>Build agents from your location, market, and stack.</h2>
        </div>
        <p>
          This is the product: each space feeds in its own address, plans, competitors,
          tools, content, SOPs, and goals, then gets a custom operating team built around that context.
        </p>
      </div>

      <div className="foundry-console">
        <aside className="foundry-sidebar">
          <LogoMark />
          <div className="foundry-locations">
            {locationProfiles.map((item, index) => (
              <button
                className={activeLocation === index ? 'active' : ''}
                type="button"
                onClick={() => onLocationChange(index)}
                key={item.name}
              >
                <strong>{item.name}</strong>
                <span>{item.market}</span>
              </button>
            ))}
          </div>
          <div className="launch-rail">
            {['Connect data', 'Generate agents', 'Test in sandbox', 'Launch by workflow'].map((step, index) => (
              <span key={step} className={index < 2 ? 'ready' : ''}>
                {step}
              </span>
            ))}
          </div>
        </aside>

        <div className="foundry-canvas">
          <div className="market-map">
            <span className="market-radius" />
            <span className="market-pin pin-home">You</span>
            <span className="market-pin pin-a">Office suites</span>
            <span className="market-pin pin-b">Event venue</span>
            <span className="market-pin pin-c">Competitor</span>
            <span className="market-thread thread-a" />
            <span className="market-thread thread-b" />
            <div className="location-card">
              <small>{location.market}</small>
              <strong>{location.name}</strong>
              <p>{location.profile}</p>
            </div>
          </div>

          <div className="foundry-data-grid">
            <article>
              <span>Connected tools</span>
              <strong>{location.tools.join(' + ')}</strong>
            </article>
            <article>
              <span>Business goals</span>
              <strong>{location.goals.join(' / ')}</strong>
            </article>
            <article>
              <span>Blueprint readiness</span>
              <strong>{readiness}%</strong>
            </article>
          </div>
        </div>

        <aside className="blueprint-panel">
          <div className="blueprint-title">
            <span>Generated agent stack</span>
            <strong>{blueprintAgents.length} agents</strong>
          </div>
          <div className="blueprint-list">
            {blueprintAgents.map((item, index) => (
              <button
                className={activeAgent === index ? 'active' : ''}
                type="button"
                onClick={() => onAgentChange(index)}
                key={item.name}
              >
                <span>{item.signal}</span>
                <strong>{item.name}</strong>
              </button>
            ))}
          </div>
          <div className="agent-output">
            <span>{agent.source}</span>
            <h3>{agent.name}</h3>
            <p>{agent.output}</p>
            <button className="button primary full" type="button">
              Generate this agent
            </button>
          </div>
        </aside>
      </div>
    </section>
  )
}

function OperatorDemoDashboard() {
  const [activeLocation, setActiveLocation] = useState(0)
  const [activeAgent, setActiveAgent] = useState(1)
  const location = locationProfiles[activeLocation]
  const agent = blueprintAgents[activeAgent]

  const demoMetrics = [
    { label: 'Agent readiness', value: `${74 + activeLocation * 5}%`, trend: '+12 this week' },
    { label: 'Market alerts', value: String(8 + activeAgent), trend: '3 high priority' },
    { label: 'Launch tasks', value: `${11 - activeLocation}/18`, trend: '2 blocked' },
    { label: 'Revenue ideas', value: `$${(4200 + activeAgent * 650).toLocaleString()}`, trend: 'modeled/mo' },
  ]

  const demoActivity = [
    'Dynamic Pricing Watcher found a private office price gap within 2.4 miles.',
    'Content Studio drafted five posts for remote-work teams near your market.',
    'Market Scout flagged two competitors promoting meeting room bundles.',
    'Project Manager queued calendar, CRM, and pricing data checks before launch.',
  ]

  return (
    <main className="demo-shell">
      <aside className="demo-sidebar">
        <a href="/" aria-label="Back to SellSpace AI home">
          <LogoMark />
        </a>
        <nav aria-label="Demo sections">
          <a href="#blueprint">Blueprint</a>
          <a href="#market">Market</a>
          <a href="#agents">Agents</a>
          <a href="#launch">Launch</a>
        </nav>
        <div className="demo-selector">
          {locationProfiles.map((item, index) => (
            <button
              className={activeLocation === index ? 'active' : ''}
              type="button"
              onClick={() => setActiveLocation(index)}
              key={item.name}
            >
              <strong>{item.name}</strong>
              <span>{item.market}</span>
            </button>
          ))}
        </div>
      </aside>

      <section className="demo-main">
        <header className="demo-topbar">
          <div>
            <span>Shareable operator demo</span>
            <h1>Operator Demo</h1>
            <p style={{ margin: '8px 0 0', color: '#94A3B8', fontSize: '15.5px', lineHeight: '1.4' }}>
              Leads, tours, and proposals for coworking operators. Sample data. Live OfficeRnD, Nexudus, Stripe, and Kisi connections are not part of this release.
            </p>
          </div>
          <a className="button primary" href="/#launch">
            Request live build
          </a>
        </header>

        <div className="demo-hero-panel" id="blueprint">
          <div>
            <span>{location.market}</span>
            <h2>{location.name}</h2>
            <p>{location.profile}</p>
            <div className="demo-chips">
              {location.tools.map((tool) => (
                <span key={tool}>{tool}</span>
              ))}
            </div>
          </div>
          <div className="demo-radar" id="market" aria-label="Local market intelligence radar">
            <span className="radar-ring ring-one" />
            <span className="radar-ring ring-two" />
            <span className="radar-dot dot-home">You</span>
            <span className="radar-dot dot-one">Competitor</span>
            <span className="radar-dot dot-two">Office demand</span>
            <span className="radar-dot dot-three">Event lead</span>
          </div>
        </div>

        <div className="demo-metrics">
          {demoMetrics.map((metric) => (
            <article key={metric.label}>
              <span>{metric.label}</span>
              <strong>{metric.value}</strong>
              <small>{metric.trend}</small>
            </article>
          ))}
        </div>

        <div className="demo-grid">
          <section className="demo-agents" id="agents">
            <div className="demo-section-title">
              <span>Generated from this location</span>
              <h2>Agent stack</h2>
            </div>
            <div className="demo-agent-list">
              {blueprintAgents.map((item, index) => (
                <button
                  className={activeAgent === index ? 'active' : ''}
                  type="button"
                  onClick={() => setActiveAgent(index)}
                  key={item.name}
                >
                  <span>{item.signal}</span>
                  <strong>{item.name}</strong>
                </button>
              ))}
            </div>
          </section>

          <section className="demo-output">
            <div className="demo-section-title">
              <span>{agent.source}</span>
              <h2>{agent.name}</h2>
            </div>
            <p>{agent.output}</p>
            <div className="demo-output-card">
              <strong>Next generated action</strong>
              <span>
                Create a location-specific workflow using {location.goals[0].toLowerCase()} and
                the connected {location.tools.slice(0, 2).join(' + ')} data.
              </span>
            </div>
            <button className="button primary full" type="button">
              Generate sandbox run
            </button>
          </section>

          <section className="demo-activity" id="launch">
            <div className="demo-section-title">
              <span>Launch feed</span>
              <h2>What the operator sees</h2>
            </div>
            {demoActivity.map((item) => (
              <article key={item}>{item}</article>
            ))}
          </section>
        </div>
      </section>
    </main>
  )
}

function RevenueLeakAuditPage({
  submitted,
  onSubmitted,
}: {
  submitted: boolean
  onSubmitted: () => void
}) {
  const searchParams = typeof window !== 'undefined' ? new URLSearchParams(window.location.search) : new URLSearchParams()
  const isSnapshotOffer = searchParams.get('offer') === 'prospecting-snapshot'
  const isUrlSubmitted = searchParams.get('submitted') === '1' && searchParams.get('error') !== 'not_delivered'
  const urlChannels = searchParams.get('channels')

  const [email, setEmail] = useState('')
  const [company, setCompany] = useState('')
  const [platform, setPlatform] = useState('OfficeRnD')
  const [workflow, setWorkflow] = useState(isSnapshotOffer ? 'Prospecting snapshot and demand signals' : 'Lead response and tours')
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [outcome, setOutcome] = useState<InquiryOutcome | null>(
    submitted || isUrlSubmitted
      ? describeInquiryOutcome({ delivered: true, channels: urlChannels === null ? undefined : urlChannels })
      : null,
  )
  const [errorMessage, setErrorMessage] = useState(searchParams.get('error') === 'not_delivered'
    ? 'The request was not saved and no email was sent. Configure inquiry delivery before collecting requests.'
    : '')
  const [activeLegalModal, setActiveLegalModal] = useState<'privacy' | 'terms' | null>(null)

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault()
    if (!email || !company) return

    setIsSubmitting(true)
    setErrorMessage('')
    setOutcome(null)
    trackEvent('audit_form_submit', {
      placement: 'audit_route',
      offer: isSnapshotOffer ? 'prospecting_snapshot' : 'revenue_audit',
    })

    try {
      const inquiryResponse = await fetch('/api/webhooks/leads?type=inquiry', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({
          email,
          company,
          name: email.split('@')[0] || 'Operator',
          message: `Revenue Leak Audit Request: ${workflow} (Platform: ${platform})`,
        }),
      })
      const inquiryBody = await inquiryResponse.json().catch(() => null)
      const result = describeInquiryOutcome(inquiryResponse.ok ? inquiryBody : { delivered: false, message: inquiryBody?.message })
      if (result.kind === 'neither') {
        setErrorMessage(result.detail)
        return
      }

      setOutcome(result)
      if (result.ok) onSubmitted()
    } catch {
      setErrorMessage('Could not send your request over the network. Please try again.')
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <main>
      <header className="site-header">
        <a className="brand" href="/" aria-label="SellSpace AI home">
          <BrandLogo variant="full" tone="dark" size="md" />
        </a>
        <nav aria-label="Primary navigation">
          <a href="/">Home</a>
          <a href="/#product">Product</a>
          <a href="/#compare">Compare</a>
          <a href="/#faq">FAQ</a>
          <a href="/demo" onClick={() => trackEvent('demo_cta_click', { placement: 'audit_header' })}>
            Demo
          </a>
        </nav>
        <a className="button primary small" href="#audit-form">
          Request audit
        </a>
      </header>

      <section className="lead-section audit-route" id="audit-form">
        <div>
          <span className="section-kicker">
            {isSnapshotOffer ? 'Free local prospecting & audit' : 'Free diagnostic for coworking operators'}
          </span>
          <h1>
            {isSnapshotOffer
              ? 'Free Local Prospecting Snapshot & Revenue Audit'
              : 'Free Coworking Revenue Leak Audit'}
          </h1>
          <p>
            {isSnapshotOffer
              ? 'Tell us your coworking space and location. We will map local business expansion signals alongside your lead-response and tour follow-up workflow.'
              : 'We review your lead response, tour follow-up, member support intake, billing handoffs, and coworking software stack, then send the first AI automation launch plan.'}
          </p>
          <div className="guarantee-panel">
            <strong>What you get</strong>
            <span>
              {isSnapshotOffer
                ? 'Local company demand signals, speed-to-lead scorecard, integration map, and a practical 30-day revenue plan.'
                : 'Lead response scorecard, integration map, 30-day launch plan, and a realistic estimate of missed lead or staff-time opportunity.'}
            </span>
          </div>
        </div>
        <form
          action="/api/revenue-leak-audit"
          method="post"
          data-mcp-action="request-revenue-leak-audit"
          data-mcp-description="Request a free Coworking Revenue Leak Audit from SellSpace AI."
          onSubmit={handleSubmit}
        >
          <label>
            Work email
            <input
              name="email"
              type="email"
              autoComplete="email"
              required
              placeholder="owner@yourspace.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </label>
          <label>
            Space or company
            <input
              name="company"
              type="text"
              autoComplete="organization"
              required
              placeholder="Downtown Coworking"
              value={company}
              onChange={(e) => setCompany(e.target.value)}
            />
          </label>
          <label>
            Current coworking platform
            <select name="platform" value={platform} onChange={(e) => setPlatform(e.target.value)}>
              <option value="OfficeRnD">OfficeRnD</option>
              <option value="Nexudus">Nexudus</option>
              <option value="Coworks">Coworks</option>
              <option value="Other / not sure">Other / not sure</option>
            </select>
          </label>
          <label>
            First workflow to fix
            <select name="workflow" value={workflow} onChange={(e) => setWorkflow(e.target.value)}>
              {isSnapshotOffer && <option value="Prospecting snapshot and demand signals">Prospecting snapshot and demand signals</option>}
              <option value="Lead response and tours">Lead response and tours</option>
              <option value="Member support">Member support</option>
              <option value="Billing and revenue recovery">Billing and revenue recovery</option>
              <option value="Daily owner brief">Daily owner brief</option>
            </select>
          </label>
          <button className="button primary full" type="submit" disabled={isSubmitting}>
            {isSubmitting ? 'Submitting request...' : isSnapshotOffer ? 'Request prospecting snapshot' : 'Request my audit'}
          </button>
          {errorMessage && (
            <p className="form-error" style={{ color: '#ef4444', fontSize: '13px', marginTop: '10px' }}>
              {errorMessage}
            </p>
          )}
          {outcome && (
            <div
              className={outcome.ok ? 'form-success' : 'form-error'}
              data-testid="inquiry-outcome"
              data-outcome={outcome.kind}
              style={outcome.ok
                ? { background: 'rgba(16, 185, 129, 0.1)', border: '1px solid #10b981', color: '#065f46', padding: '14px 16px', borderRadius: '8px', marginTop: '14px' }
                : { background: 'rgba(245, 158, 11, 0.12)', border: '1px solid #f59e0b', color: '#92400e', padding: '14px 16px', borderRadius: '8px', marginTop: '14px' }}
            >
              <strong style={{ display: 'block', fontSize: '14px', marginBottom: '4px' }}>{outcome.headline}</strong>
              <p style={{ margin: 0, fontSize: '13px', lineHeight: 1.5 }}>
                {outcome.detail} This page does not confirm that an audit was completed.
              </p>
              <a href="/demo" style={{ display: 'inline-block', marginTop: '10px', fontSize: '13px', fontWeight: 800, color: '#065f46', textDecoration: 'underline' }}>
                Launch the interactive demo console now →
              </a>
            </div>
          )}
        </form>
      </section>
      <footer style={{
        marginTop: '60px',
        padding: '40px 24px 20px',
        borderTop: '1px solid var(--line)',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        gap: '16px',
        textAlign: 'center',
        fontSize: '13px',
        color: 'var(--muted)'
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          <BrandLogo variant="full" tone="dark" size="sm" />
        </div>
        <p style={{ maxWidth: '600px', margin: '0 auto', lineHeight: '1.5' }}>
          SellSpace is a sales CRM for coworking operators: leads, tours, and proposals in one place. It does not connect live to OfficeRnD, Nexudus, Stripe, or Kisi in this release. Import their CSV exports instead.
        </p>
        <p style={{ fontSize: '12px', background: 'var(--soft)', padding: '6px 12px', borderRadius: '6px', border: '1px solid var(--line)' }}>
          🔒 <strong>Security & Isolation:</strong> Stripe and Kisi are not connected in this release. Member deposit links use a Stripe key only if you add one to your workspace vault, and no checkout is created without it. Keys you add are kept in a table browsers cannot read. SellSpace does not collect card numbers.
        </p>
        <div style={{ display: 'flex', gap: '16px', flexWrap: 'wrap', justifyContent: 'center', fontWeight: '800' }}>
          {operationsContact && <a href={`mailto:${operationsContact}`}>Contact</a>}
          <span>•</span>
          <button
            type="button"
            onClick={() => setActiveLegalModal('privacy')}
            style={{ background: 'none', border: 'none', padding: 0, color: 'var(--charcoal)', fontWeight: '800', cursor: 'pointer', fontSize: '13px' }}
          >
            Privacy Policy
          </button>
          <span>•</span>
          <button
            type="button"
            onClick={() => setActiveLegalModal('terms')}
            style={{ background: 'none', border: 'none', padding: 0, color: 'var(--charcoal)', fontWeight: '800', cursor: 'pointer', fontSize: '13px' }}
          >
            Terms of Service
          </button>
        </div>
        <span style={{ fontSize: '11px', marginTop: '10px' }}>© {new Date().getFullYear()} SellSpace.ai. All rights reserved.</span>
      </footer>

      {activeLegalModal && (
        <div
          role="dialog"
          aria-modal="true"
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(15, 23, 42, 0.65)',
            backdropFilter: 'blur(4px)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            zIndex: 99999,
            padding: '20px',
          }}
          onClick={() => setActiveLegalModal(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            style={{
              background: '#fff',
              borderRadius: '16px',
              maxWidth: '540px',
              width: '100%',
              padding: '28px',
              position: 'relative',
              boxShadow: '0 20px 50px rgba(0,0,0,0.2)',
            }}
          >
            <button
              onClick={() => setActiveLegalModal(null)}
              style={{
                position: 'absolute',
                top: '16px',
                right: '18px',
                background: 'none',
                border: 'none',
                fontSize: '22px',
                cursor: 'pointer',
                color: 'var(--muted)',
              }}
              aria-label="Close dialog"
            >
              ×
            </button>
            <h3 style={{ margin: '0 0 12px', fontSize: '20px', color: 'var(--charcoal)' }}>
              {activeLegalModal === 'privacy' ? 'Privacy Policy' : 'Terms of Service'}
            </h3>
            <p style={{ fontSize: '14px', lineHeight: 1.6, color: 'var(--muted)', margin: 0 }}>
              {activeLegalModal === 'privacy'
                ? 'This release does not connect to workspace-management APIs. We process leads, proposals, and interaction logs strictly for your own workspace tenant. We do not sell operator, member, or visitor contact information. Whether data is encrypted at rest and in transit depends on the hosting and database provider you deploy with; check their documentation.'
                : 'The Community Edition has no SellSpace software subscription. Services such as assisted installation are quoted separately. SellSpace does not sync with Stripe, Kisi, Nexudus, or OfficeRnD in this release and is not liable for third-party gateway outages or door lock hardware failures.'}
            </p>
          </div>
        </div>
      )}
    </main>
  )
}

function App() {
  const pathname = window.location.pathname
  const isDemoRoute = pathname.startsWith('/demo')
  const isAuditRoute = pathname.startsWith('/coworking-revenue-leak-audit')
  const isCommunityRoute = pathname.startsWith('/community')
  const isAppRoute = pathname.startsWith('/app')
  const isLegacyRoute = pathname.startsWith('/legacy')
  const [brandedWorkspace, setBrandedWorkspace] = useState<{ id: string; name: string } | null>(null)
  // Move an invitation token from the URL fragment into storage before anything renders.
  useState(() => (isAppRoute ? capturePendingInvite() : null))

  // Dynamically detect white-label custom CNAME domains and subdomains
  useEffect(() => {
    const workspaceHostSuffix = import.meta.env.VITE_WORKSPACE_HOST_SUFFIX?.trim().toLowerCase();
    if (!supabase || !workspaceHostSuffix) return;
    const detectBrandedTenant = async () => {
      try {
        const hostname = window.location.hostname;
        if (hostname === 'localhost' || hostname === '127.0.0.1' || hostname === workspaceHostSuffix || hostname === `www.${workspaceHostSuffix}`) {
          return;
        }

        let queryField = 'custom_domain';
        let queryValue = hostname;

        const prefix = hostname.endsWith(`.${workspaceHostSuffix}`) ? hostname.slice(0, -workspaceHostSuffix.length - 1) : '';
        if (prefix && !prefix.includes('.')) {
          queryField = 'subdomain';
          queryValue = prefix;
        }

        const { data, error } = await supabase
          .from('workspaces')
          .select('id, name')
          .eq(queryField, queryValue)
          .single();

        if (data && !error) {
          setBrandedWorkspace({ id: data.id, name: data.name });
          console.log(`🎯 White-Label Domain active. Scoped to workspace: ${data.name}`);
        }
      } catch (err) {
        console.warn('White-label domain auto-detection skipped:', err);
      }
    };
    detectBrandedTenant();
  }, []);
  const [activeSession, setActiveSession] = useState<AuthSession | null>(() => {
    try {
      if (isDemoRoute) {
        return initializeDemoWorkspaceSession()
      }

      const saved = localStorage.getItem('sellspace_auth_session')
      return saved ? JSON.parse(saved) : null
    } catch {
      return null
    }
  })
  const [activeStep, setActiveStep] = useState(0)
  const [activeEmployee, setActiveEmployee] = useState(0)
  const [activePackage, setActivePackage] = useState(1)
  const [activeLocation, setActiveLocation] = useState(0)
  const [activeBlueprintAgent, setActiveBlueprintAgent] = useState(0)
  const [leadCount, setLeadCount] = useState(80)
  const [responseHours, setResponseHours] = useState(8)
  const [tourRate, setTourRate] = useState(34)
  const [memberValue, setMemberValue] = useState(295)
  const [submitted, setSubmitted] = useState(false)
  const [legacySubmitting, setLegacySubmitting] = useState(false)
  const [legacySubmitError, setLegacySubmitError] = useState('')
  const [legacyOutcome, setLegacyOutcome] = useState<InquiryOutcome | null>(null)

  const leakMath = useMemo(() => {
    const responseDrag = Math.min(responseHours / 24, 1) * 0.22
    const tourDrag = Math.max(0, (55 - tourRate) / 100) * 0.28
    const missedRate = Math.min(0.42, 0.08 + responseDrag + tourDrag)
    const missedLeads = Math.max(2, Math.round(leadCount * missedRate))
    const monthlyLeak = missedLeads * memberValue
    const annualLeak = monthlyLeak * 12

    return { missedLeads, monthlyLeak, annualLeak }
  }, [leadCount, memberValue, responseHours, tourRate])

  const selectedEmployee = employees[activeEmployee]
  const selectedPackage = packages[activePackage]

  useRouteSeo(pathname)

  useEffect(() => {
    trackEvent('page_view', { path: pathname })
  }, [pathname])

  if (isAppRoute) {
    return (
      <ErrorBoundary>
        {activeSession ? (
          <CrmPortal />
        ) : (
          <AuthPortal 
            onAuthSuccess={(session) => setActiveSession(session)} 
            brandedWorkspace={brandedWorkspace}
          />
        )}
      </ErrorBoundary>
    )
  }

  if (isDemoRoute) {
    return (
      <ErrorBoundary>
        <CrmPortal />
      </ErrorBoundary>
    )
  }

  if (isAuditRoute) {
    return <RevenueLeakAuditPage submitted={submitted} onSubmitted={() => setSubmitted(true)} />
  }

  if (isCommunityRoute) {
    return <CommunityEditionPage />
  }

  if (!isLegacyRoute) {
    return <HormoziFunnel />
  }

  return (
    <main>
      <header className="site-header">
        <a className="brand" href="#top">
          <LogoMark />
        </a>
        <nav aria-label="Primary navigation">
          <a href="#foundry">Foundry</a>
          <a href="#audit">Model</a>
          <a href="#employees">AI employees</a>
          <a href="#integrations">Integrations</a>
          <a href="#offer">Offer</a>
        </nav>
        <a className="button ghost small" href="/app" style={{ border: '1.5px solid var(--green)', color: 'var(--green-dark)', fontWeight: '950' }}>
          Launch CRM Portal ⚡
        </a>
        <a
          className="button primary small"
          href="#foundry"
          onClick={() => trackEvent('cta_click', { placement: 'header', target: 'foundry' })}
        >
          Build agents
        </a>
      </header>

      <section className="hero" id="top">
        <div className="hero-image" aria-hidden="true" />
        <div className="hero-copy">
          <h1>Turn more tours into signed offices.</h1>
          <p>
            SellSpace is the revenue layer for coworking operators — it captures every lead, tells your team which space to sell, and moves tours to signed offices. Bring existing records in by CSV; live OfficeRnD, Nexudus, Stripe, and Kisi sync is not part of this release.
          </p>
          <div className="hero-actions">
            <a
              className="button primary"
              href="#foundry"
              onClick={() => trackEvent('cta_click', { placement: 'hero', target: 'foundry' })}
            >
              Build my location agent stack
            </a>
            <a
              className="button glass"
              href="#story"
              onClick={() => trackEvent('cta_click', { placement: 'hero', target: 'story' })}
            >
              See the operating model
            </a>
          </div>
          <div className="hero-proof" aria-label="Key outcomes">
            <span>
              <strong>10 days</strong>
              First agent live
            </span>
            <span>
              <strong>Market</strong>
              Aware agents
            </span>
            <span>
              <strong>Self</strong>
              Serve setup
            </span>
          </div>
        </div>

        <aside className="command-center" aria-label="AI front desk command center">
          <div className="center-header">
            <LogoMark />
            <span>Live workflow</span>
          </div>
          <FlowMap activeStep={activeStep} />
          <div className="signal-panel">
            {storySteps.map((step, index) => (
              <button
                className={activeStep === index ? 'active' : ''}
                type="button"
                key={step.title}
                onClick={() => setActiveStep(index)}
              >
                <span>{step.result}</span>
                <strong>{step.title}</strong>
              </button>
            ))}
          </div>
        </aside>
      </section>

      <section className="partner-band" id="integrations" aria-label="Integration partners">
        <div className="section-kicker">Systems operators often use alongside a CRM. None are connected in this release; import by CSV.</div>
        <div className="logo-marquee">
          {[...partners, ...partners].map((partner, index) => (
            <PartnerLogo partner={partner} key={`${partner.name}-${index}`} />
          ))}
        </div>
      </section>

      <AgentFoundry
        activeLocation={activeLocation}
        activeAgent={activeBlueprintAgent}
        onLocationChange={setActiveLocation}
        onAgentChange={setActiveBlueprintAgent}
      />

      <section className="audit-section" id="audit">
        <div className="audit-copy">
          <h2>Free Revenue Leak Audit</h2>
          <p>
            The offer is simple: we map your lead response, tour follow-up, support load,
            billing handoffs, and ops sync, then give you the first AI employee launch plan.
          </p>
          <div className="offer-stack">
            <span>Lead response scorecard</span>
            <span>Integration map</span>
            <span>30-day launch plan</span>
            <span>ROI estimate</span>
          </div>
        </div>

        <div className="calculator" aria-label="Revenue leak calculator">
          <div className="calc-header">
            <span>Interactive estimate</span>
            <strong>${leakMath.annualLeak.toLocaleString()}</strong>
            <small>annual opportunity modeled from missed leads</small>
          </div>
          <label>
            Monthly inbound leads
            <strong>{leadCount}</strong>
            <input
              type="range"
              min="20"
              max="240"
              value={leadCount}
              onChange={(event) => {
                setLeadCount(Number(event.target.value))
                trackEvent('calculator_adjusted', { field: 'lead_count', value: Number(event.target.value) })
              }}
            />
          </label>
          <label>
            Average first response
            <strong>{responseHours}h</strong>
            <input
              type="range"
              min="1"
              max="24"
              value={responseHours}
              onChange={(event) => {
                setResponseHours(Number(event.target.value))
                trackEvent('calculator_adjusted', { field: 'response_hours', value: Number(event.target.value) })
              }}
            />
          </label>
          <label>
            Tour show or booking rate
            <strong>{tourRate}%</strong>
            <input
              type="range"
              min="15"
              max="70"
              value={tourRate}
              onChange={(event) => {
                setTourRate(Number(event.target.value))
                trackEvent('calculator_adjusted', { field: 'tour_rate', value: Number(event.target.value) })
              }}
            />
          </label>
          <label>
            Avg. monthly member value
            <strong>${memberValue}</strong>
            <input
              type="range"
              min="99"
              max="899"
              step="25"
              value={memberValue}
              onChange={(event) => {
                setMemberValue(Number(event.target.value))
                trackEvent('calculator_adjusted', { field: 'member_value', value: Number(event.target.value) })
              }}
            />
          </label>
          <div className="calc-output">
            <span>{leakMath.missedLeads} likely missed opportunities / month</span>
            <strong>${leakMath.monthlyLeak.toLocaleString()} modeled monthly leak</strong>
          </div>
        </div>
      </section>

      <section className="story-section" id="story">
        <div className="section-heading">
          <h2>The story your space should be telling every day.</h2>
          <p>One inquiry moves through the entire member journey while your team stays focused on hospitality.</p>
        </div>
        <div className="story-grid">
          <FlowMap activeStep={activeStep} />
          <div className="story-steps">
            {storySteps.map((step, index) => (
              <button
                type="button"
                className={activeStep === index ? 'active' : ''}
                onClick={() => setActiveStep(index)}
                key={step.title}
              >
                <span>0{index + 1}</span>
                <strong>{step.title}</strong>
                <small>{step.copy}</small>
              </button>
            ))}
          </div>
        </div>
      </section>

      <section className="employee-section" id="employees">
        <div className="section-heading">
          <h2>Hire the AI employees your operator actually needs.</h2>
          <p>Start with the workflow closest to revenue, then add support, recovery, and ops governance.</p>
        </div>
        <div className="employee-layout">
          <div className="employee-tabs" role="tablist" aria-label="AI employee roster">
            {employees.map((employee, index) => (
              <button
                type="button"
                role="tab"
                aria-selected={activeEmployee === index}
                className={activeEmployee === index ? 'active' : ''}
                onClick={() => setActiveEmployee(index)}
                key={employee.name}
              >
                <span>{employee.metric}</span>
                {employee.name}
              </button>
            ))}
          </div>
          <article className="employee-card">
            <span className="employee-orb">{activeEmployee + 1}</span>
            <h3>{selectedEmployee.name}</h3>
            <p>{selectedEmployee.role}</p>
            <div className="task-grid">
              {selectedEmployee.tasks.map((task) => (
                <span key={task}>{task}</span>
              ))}
            </div>
          </article>
        </div>
      </section>

      <section className="offer-section" id="offer">
        <div className="section-heading">
          <h2>A packaged offer that feels easy to say yes to.</h2>
          <p>
            High-value outcome, fast first win, lower implementation effort, and clear human approval rules.
          </p>
        </div>
        <div className="package-grid">
          {packages.map((item, index) => (
            <button
              className={activePackage === index ? 'package-card active' : 'package-card'}
              type="button"
              onClick={() => setActivePackage(index)}
              key={item.name}
            >
              <span>{item.timeline}</span>
              <strong>{item.name}</strong>
              <small>{item.price}</small>
            </button>
          ))}
        </div>
        <div className="package-detail">
          <div>
            <span>Selected launch path</span>
            <h3>{selectedPackage.name}</h3>
            <p>{selectedPackage.bestFor}</p>
          </div>
          <ul>
            {selectedPackage.includes.map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ul>
        </div>
      </section>

      {/* Product Screenshot Showcase Gallery */}
      <section className="screenshots-gallery-section" style={{ padding: '64px 24px', background: 'var(--soft)', borderTop: '1px solid var(--line)', borderBottom: '1px solid var(--line)' }}>
        <div style={{ maxWidth: '1200px', margin: '0 auto' }}>
          <header style={{ textAlign: 'center', marginBottom: '40px' }}>
            <h2 style={{ fontSize: '32px', fontWeight: '950', letterSpacing: '-0.02em', margin: '0 0 12px' }}>Explore the SellSpace AI Dashboard</h2>
            <p style={{ color: 'var(--muted)', fontSize: '16px', maxWidth: '600px', margin: '0 auto' }}>
              A premium, AI-assisted interface tailored for sales triaging, tour outcomes tracking, and dynamic multi-tier proposals.
            </p>
          </header>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: '24px' }}>
            {/* Login mock card */}
            <article style={{ background: '#fff', border: '1px solid var(--line)', borderRadius: '12px', overflow: 'hidden', boxShadow: '0 4px 12px rgba(0,0,0,0.02)' }}>
              <img src="/screenshots/01_login_screen.png" alt="SellSpace CRM Login Portal Screen" style={{ width: '100%', height: '180px', objectFit: 'cover', borderBottom: '1px solid var(--line)' }} />
              <div style={{ padding: '16px' }}>
                <strong style={{ fontSize: '15px', display: 'block', marginBottom: '6px', color: 'var(--charcoal)' }}>🔐 1. White-Labeled Portal Access</strong>
                <p style={{ fontSize: '13px', color: 'var(--muted)', margin: 0 }}>Sleek, secure, custom branded login portal matching operator-specific domain names and accents.</p>
              </div>
            </article>

            {/* Dashboard mock card */}
            <article style={{ background: '#fff', border: '1px solid var(--line)', borderRadius: '12px', overflow: 'hidden', boxShadow: '0 4px 12px rgba(0,0,0,0.02)' }}>
              <img src="/screenshots/02_today_dashboard.png" alt="Today Dashboard Console" style={{ width: '100%', height: '180px', objectFit: 'cover', borderBottom: '1px solid var(--line)' }} />
              <div style={{ padding: '16px' }}>
                <strong style={{ fontSize: '15px', display: 'block', marginBottom: '6px', color: 'var(--charcoal)' }}>⚡ 2. Today Dashboard</strong>
                <p style={{ fontSize: '13px', color: 'var(--muted)', margin: 0 }}>Aggregates conversions, live occupancy, tour schedules, and the dynamic Daily Call Sheet & Tasks checklist.</p>
              </div>
            </article>

            {/* Proposal mock card */}
            <article style={{ background: '#fff', border: '1px solid var(--line)', borderRadius: '12px', overflow: 'hidden', boxShadow: '0 4px 12px rgba(0,0,0,0.02)' }}>
              <img src="/screenshots/03_leads_proposal.png" alt="Leads Triage Inbox & Proposals" style={{ width: '100%', height: '180px', objectFit: 'cover', borderBottom: '1px solid var(--line)' }} />
              <div style={{ padding: '16px' }}>
                <strong style={{ fontSize: '15px', display: 'block', marginBottom: '6px', color: 'var(--charcoal)' }}>📋 3. Multi-Option Pricing Proposals</strong>
                <p style={{ fontSize: '13px', color: 'var(--muted)', margin: 0 }}>Configures Tier 1, 2, and 3 options, concessions, and introductory discounts as interactive proposal sheets.</p>
              </div>
            </article>

            {/* Kanban mock card */}
            <article style={{ background: '#fff', border: '1px solid var(--line)', borderRadius: '12px', overflow: 'hidden', boxShadow: '0 4px 12px rgba(0,0,0,0.02)' }}>
              <img src="/screenshots/04_sales_kanban.png" alt="Sales Kanban Board" style={{ width: '100%', height: '180px', objectFit: 'cover', borderBottom: '1px solid var(--line)' }} />
              <div style={{ padding: '16px' }}>
                <strong style={{ fontSize: '15px', display: 'block', marginBottom: '6px', color: 'var(--charcoal)' }}>📊 4. Coworking Sales Pipeline</strong>
                <p style={{ fontSize: '13px', color: 'var(--muted)', margin: 0 }}>Manages deal cards across the 13 customized flex stages with automated expected MRR forecasting.</p>
              </div>
            </article>
          </div>
          
          <div style={{ textAlign: 'center', marginTop: '32px' }}>
            <a className="button primary" href="/app" style={{ display: 'inline-flex', padding: '10px 24px', fontWeight: '950' }}>
              Launch Live Interactive Portal 🚀
            </a>
          </div>
        </div>
      </section>

      <section className="governance-section">
        <div className="governance-visual" aria-hidden="true">
          <div className="approval-ring">
            <span>Drafts prepared</span>
            <span>Human approves</span>
            <span>System logs</span>
          </div>
        </div>
        <div>
          <h2>Automation that respects the front desk.</h2>
          <p>
            Coworking spaces need trust before autonomy. The first implementation keeps risky actions gated,
            visible, and reversible so operators can adopt AI without losing operational control.
          </p>
          <div className="safeguard-grid">
            {safeguards.map((item) => (
              <article key={item}>{item}</article>
            ))}
          </div>
        </div>
      </section>

      <section className="lead-section" id="launch">
        <div>
          <h2>Get the free Coworking Revenue Leak Audit.</h2>
          <p>
            We will review your website lead path, calendar, CRM, member support intake, billing handoff,
            and coworking software stack, then send a prioritized launch plan.
          </p>
          <div className="guarantee-panel">
            <strong>Operator-friendly promise</strong>
            <span>
              If we cannot identify a realistic automation win worth at least 10 staff hours per month,
              you still get the scorecard and launch map free.
            </span>
          </div>
        </div>
        <form
          action="/api/revenue-leak-audit"
          method="post"
          data-mcp-action="request-revenue-leak-audit"
          data-mcp-description="Request a free Coworking Revenue Leak Audit from SellSpace AI."
          onSubmit={async (event) => {
            event.preventDefault()
            const fields = new FormData(event.currentTarget)
            const email = String(fields.get('email') || '')
            const company = String(fields.get('company') || '')
            const platform = String(fields.get('platform') || '')
            const workflow = String(fields.get('workflow') || '')
            trackEvent('audit_form_submit', { placement: 'home_lead_section' })
            setLegacyOutcome(null)
            setLegacySubmitError('')
            setLegacySubmitting(true)
            try {
              const inquiryResponse = await fetch('/api/webhooks/leads?type=inquiry', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
                body: JSON.stringify({
                  email,
                  company,
                  name: email.split('@')[0] || 'Operator',
                  message: `Revenue Leak Audit Request: ${workflow} (Platform: ${platform})`,
                }),
              })
              const inquiryBody = await inquiryResponse.json().catch(() => null)
              const result = describeInquiryOutcome(inquiryResponse.ok ? inquiryBody : { delivered: false, message: inquiryBody?.message })
              if (result.kind === 'neither') {
                setLegacySubmitError(result.detail)
                return
              }
              setLegacyOutcome(result)
            } catch {
              setLegacySubmitError('Could not send your request over the network. Please try again.')
            } finally {
              setLegacySubmitting(false)
            }
          }}
        >
          <label>
            Work email
            <input name="email" type="email" autoComplete="email" required placeholder="owner@yourspace.com" />
          </label>
          <label>
            Space or company
            <input
              name="company"
              type="text"
              autoComplete="organization"
              required
              placeholder="Downtown Coworking"
            />
          </label>
          <label>
            Current coworking platform
            <select name="platform" defaultValue="OfficeRnD">
              <option>OfficeRnD</option>
              <option>Nexudus</option>
              <option>Coworks</option>
              <option>Other / not sure</option>
            </select>
          </label>
          <label>
            First workflow to fix
            <select name="workflow" defaultValue="Lead response and tours">
              <option>Lead response and tours</option>
              <option>Member support</option>
              <option>Billing and revenue recovery</option>
              <option>Daily owner brief</option>
            </select>
          </label>
          <button className="button primary full" type="submit" disabled={legacySubmitting}>
            {legacySubmitting ? 'Submitting request...' : 'Request my audit'}
          </button>
          {legacySubmitError && <p className="form-error" role="alert">{legacySubmitError}</p>}
          {legacyOutcome && (
            <p className={legacyOutcome.ok ? 'form-success' : 'form-error'} data-testid="inquiry-outcome" data-outcome={legacyOutcome.kind}>
              <strong>{legacyOutcome.headline}.</strong> {legacyOutcome.detail} This page does not confirm that an audit was completed.
            </p>
          )}
        </form>
      </section>

      <footer style={{
        marginTop: '60px',
        padding: '40px 24px 20px',
        borderTop: '1px solid var(--line)',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        gap: '16px',
        textAlign: 'center',
        fontSize: '13px',
        color: 'var(--muted)'
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          <LogoMark />
          <strong style={{ color: 'var(--charcoal)' }}>SellSpace</strong>
        </div>
        <p style={{ maxWidth: '600px', margin: '0 auto', lineHeight: '1.5' }}>
          SellSpace is a sales CRM for coworking operators: leads, tours, and proposals in one place. It does not connect live to OfficeRnD, Nexudus, Stripe, or Kisi in this release. Import their CSV exports instead.
        </p>
        <p style={{ fontSize: '12px', background: 'var(--soft)', padding: '6px 12px', borderRadius: '6px', border: '1px solid var(--line)' }}>
          🔒 <strong>Security & Isolation:</strong> Stripe and Kisi are not connected in this release. Member deposit links use a Stripe key only if you add one to your workspace vault, and no checkout is created without it. Keys you add are kept in a table browsers cannot read. SellSpace does not collect card numbers.
        </p>
        <div style={{ display: 'flex', gap: '16px', flexWrap: 'wrap', justifyContent: 'center', fontWeight: '800' }}>
          {operationsContact && <a href={`mailto:${operationsContact}`}>Contact</a>}
          <span>•</span>
          <a href="/coworking-revenue-leak-audit" style={{ color: 'var(--charcoal)', textDecoration: 'none' }}>Free Audit</a>
          <span>•</span>
          <a href="/demo" style={{ color: 'var(--charcoal)', textDecoration: 'none' }}>Demo Sandbox</a>
        </div>
        <span style={{ fontSize: '11px', marginTop: '10px' }}>© {new Date().getFullYear()} SellSpace.ai. All rights reserved.</span>
      </footer>
    </main>
  )
}

export default App
