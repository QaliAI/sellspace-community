import { useEffect, useState, type CSSProperties, type FormEvent } from 'react'
import BrandLogo from './brand/BrandLogo'
import { operationsContact } from './funding'

/**
 * SellSpace.ai homepage - premium coworking revenue recovery landing page.
 * Keep visible FAQ copy in sync with src/seo.ts and prerender SEO output.
 */

const C = {
  canvas: '#FAF8F3',
  surface: '#FFFFFF',
  surfaceWarm: '#F4EFE6',
  ink: '#111827',
  inkSoft: '#374151',
  muted: '#6B7280',
  faint: '#9CA3AF',
  line: '#E5E0D8',
  lineCool: '#E5E7EB',
  navy: '#0F172A',
  sage: '#2F7D5C',
  sageSoft: '#E9F4EE',
  teal: '#3ABDAF',
  copper: '#B86B3B',
  copperSoft: '#F7EBDD',
  warning: '#C9822B',
}

const display = "'Outfit', 'Inter', sans-serif"

type IconProps = { d: string; color?: string }
type SectionHeadingProps = {
  eyebrow?: string
  title: string
  body?: string
  align?: 'left' | 'center'
}

function Icon({ d, color = C.sage }: IconProps) {
  return (
    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {d.split('|').map((path, i) => (
        <path key={i} d={path} />
      ))}
    </svg>
  )
}

const ICONS = {
  inbox: 'M22 12h-6l-2 3h-4l-2-3H2|M5.45 5.11 2 12v6a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-6l-3.45-6.89A2 2 0 0 0 16.76 4H7.24a2 2 0 0 0-1.79 1.11z',
  calendar: 'M8 2v4|M16 2v4|M3 10h18|M5 4h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2z',
  doc: 'M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z|M14 2v6h6|M9 13h6|M9 17h4',
  radar: 'M19.07 4.93a10 10 0 1 1-14.14 0|M12 12l-4-4|M12 12V7',
  flow: 'M4 6h6v6H4z|M14 12h6v6h-6z|M10 9h4|M17 12V9',
  shield: 'M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z|M9 12l2 2 4-4',
  office: 'M3 21h18|M5 21V5a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v16|M9 8h4|M9 12h4|M9 16h4',
  user: 'M20 21a8 8 0 0 0-16 0|M12 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8z',
}

const leakCards = [
  { title: 'Inquiry response delay', body: 'New inquiries wait in inboxes while prospects keep shopping for offices.' },
  { title: 'Tour booking friction', body: 'Scheduling back-and-forth turns hot demand into a quiet thread.' },
  { title: 'Proposal follow-up gaps', body: 'Unopened proposals age out before anyone knows they need attention.' },
  { title: 'Office/lead mismatch', body: 'Teams pitch the wrong plan because inventory and lead fit are disconnected.' },
  { title: 'Virtual office drop-off', body: 'Lower-touch virtual office leads disappear without a clear follow-up lane.' },
  { title: 'Meeting room demand lost', body: 'Repeat meeting room demand never becomes a relationship or office opportunity.' },
  { title: 'Community manager overload', body: 'Managers rely on memory while tours, calls, members, and invoices compete.' },
  { title: 'Owner visibility gaps', body: 'Owners see occupancy after the fact, not the sales motion causing it.' },
]

const consoleSignals = [
  { label: 'New lead', value: '12-person private office', tone: C.sage },
  { label: 'Matched space', value: 'Suite 304 available now', tone: C.teal },
  { label: 'Tour today', value: '2:00 PM', tone: C.sage },
  { label: 'Proposal unopened', value: '42h', tone: C.warning },
  { label: 'Deal attention', value: 'High-value suite follow-up', tone: C.copper },
  { label: 'AI draft ready', value: 'Review before sending', tone: C.navy },
]

const workflowSteps = [
  { title: 'Capture inquiry', body: 'Website, email, broker, phone, and form inquiries land in one speed-to-lead lane.' },
  { title: 'Match to inventory', body: 'Private offices, desks, meeting rooms, and virtual office options stay tied to real availability.' },
  { title: 'Book the tour', body: 'The next step is clear for the prospect and the team: time, space, context, and reminders.' },
  { title: 'Recover stalls', body: 'Unopened proposals, no-shows, and aging opportunities are prioritized by revenue risk.' },
]

const auditItems = [
  'Lead capture and source handoff',
  'Speed-to-lead and reply quality',
  'Tour booking friction and no-show follow-up',
  'Proposal age, opens, and next-step clarity',
  'Occupancy goals and high-value inventory pressure',
]

const auditPreviewCategories = [
  { title: 'Lead response gap', status: 'Who replies, how fast, and with what context?' },
  { title: 'Tour booking gap', status: 'Where interested prospects wait for scheduling.' },
  { title: 'Proposal follow-up gap', status: 'Which offers need a next step before they cool.' },
  { title: 'Inventory matching gap', status: 'Whether leads are tied to the right offices and rooms.' },
  { title: 'Owner visibility gap', status: 'What owners cannot see until revenue is already stuck.' },
]

const freeAuditIncludes = [
  'Lead capture review',
  'Speed-to-lead gap check',
  'Tour booking friction review',
  'Proposal follow-up review',
  'Inventory matching review',
  'Owner visibility snapshot',
  '3-5 recommended fixes your team can use immediately',
]

const prospectingSignals = [
  { label: 'Company signal', value: 'Hiring / expansion / relocation / event demand' },
  { label: 'Why it matters', value: 'Signals a team may need private office capacity, meeting space, or a local work hub.' },
  { label: 'Suggested space fit', value: 'Private office, team suite, meeting room, virtual office' },
  { label: 'Suggested outreach angle', value: 'Lead with a nearby flexible workspace option tied to their likely next hire or project.' },
  { label: 'Source confidence', value: 'Sample only' },
]

const modules = [
  { icon: ICONS.inbox, title: 'Speed-to-Lead Inbox', body: 'Prioritize new inquiries, broker referrals, and high-intent replies before the day gets noisy.' },
  { icon: ICONS.calendar, title: 'Tour Command Center', body: 'Prepare each tour with lead context, space fit, reminders, and follow-up ownership.' },
  { icon: ICONS.office, title: 'Private Office Pipeline', body: 'Move prospects through inquiry, tour, proposal, deposit, and move-in with inventory context.' },
  { icon: ICONS.user, title: 'Virtual Office Follow-Up', body: 'Give lower-touch virtual office leads a clear lane so they do not vanish after one email.' },
  { icon: ICONS.doc, title: 'Proposal Recovery', body: 'Surface unopened, aging, and high-value proposals before the deal quietly goes cold.' },
  { icon: ICONS.radar, title: 'Know which spaces need attention next', body: 'Show which offices, rooms, and locations need attention based on demand and pipeline.' },
  { icon: ICONS.shield, title: 'A weekly owner update without building another spreadsheet', body: 'Summarize stuck opportunities, upcoming tours, proposals that need attention, and occupancy pressure.' },
  { icon: ICONS.flow, title: 'Reply templates ready for approval', body: 'Reply templates are filled from the lead details you stored, so a person still reviews and sends every message.' },
]

const buyerValues = [
  {
    title: 'Owners',
    points: ['See where revenue is stuck', 'Track occupancy pressure', 'Forecast pipeline by location', 'Identify offices that need attention'],
  },
  {
    title: 'Community Managers',
    points: ['Know who to call next', 'Prep tours faster', 'Approve AI-drafted replies', 'Stop relying on memory'],
  },
  {
    title: 'Sales Managers',
    points: ['Track speed-to-lead', 'Monitor proposal follow-up', 'Improve tour conversion', 'Prioritize high-value opportunities'],
  },
]

const comparison = [
  {
    title: 'Generic CRM',
    items: ['Tracks contacts', 'Requires manual follow-up', 'Does not know available inventory', 'Does not understand coworking sales motion'],
  },
  {
    title: 'SellSpace',
    items: ['Knows what space needs to be filled', 'Matches leads to real inventory', 'Prioritizes follow-up by revenue risk', 'Helps recover stalled tours and proposals'],
  },
]

const stack = ['OfficeRnD', 'Nexudus', 'Stripe', 'Kisi', 'Google Calendar', 'HubSpot']

const faqs = [
  {
    q: 'Does SellSpace replace OfficeRnD or Nexudus?',
    a: 'No. SellSpace runs alongside the coworking software you already use. OfficeRnD, Nexudus, and similar systems run workspace operations; SellSpace handles the sales side: inquiries, tours, proposals, follow-up, and pipeline. In this release it does not sync with those systems; you bring their data in by CSV.',
  },
  {
    q: 'Can SellSpace work with my current coworking software?',
    a: 'Yes, alongside it. Import members, leads, or deals by CSV from your workspace platform, HubSpot, or Pipedrive, and send website form leads to SellSpace with a workspace ingestion credential. Live API sync with workspace platforms, calendars, payments, and access control is not built in this release.',
  },
  {
    q: 'Is this for single-location spaces or multi-location operators?',
    a: 'Both. Single-location teams use SellSpace to tighten response and follow-up. Multi-location operators use it to compare pipeline, occupancy pressure, and stuck revenue across locations.',
  },
  {
    q: 'What does the revenue leak audit include?',
    a: 'We review lead capture, speed-to-lead, tour booking, proposal follow-up, space matching, and occupancy goals. The output is a practical map of where leads, tours, and proposals are getting stuck.',
  },
  {
    q: 'How does SellSpace use AI?',
    a: 'The Community Edition does not call an AI model. Reply drafts are templates filled from details stored on the lead, and the dashboard flags stalled deals and overdue follow-ups from your own records. Nothing is sent without a person sending it. AI features will be opt-in and use your own provider key.',
  },
  {
    q: 'Can my community manager use it without technical training?',
    a: 'Yes. The workflow is built for community managers and sales teams: who to call, which tour to prep, which proposal needs follow-up, and which draft is ready for review.',
  },
]

function SectionHeading({ eyebrow, title, body, align = 'left' }: SectionHeadingProps) {
  return (
    <header style={{ maxWidth: '760px', margin: align === 'center' ? '0 auto 44px' : '0 0 40px', textAlign: align }}>
      {eyebrow && (
        <span style={{ display: 'inline-block', fontSize: '12px', fontWeight: 800, letterSpacing: '0.08em', textTransform: 'uppercase', color: C.sage }}>
          {eyebrow}
        </span>
      )}
      <h2 style={{ fontFamily: display, fontSize: 'clamp(28px, 4vw, 42px)', fontWeight: 800, letterSpacing: '-0.025em', color: C.ink, margin: eyebrow ? '12px 0 14px' : '0 0 14px', lineHeight: 1.08 }}>
        {title}
      </h2>
      {body && <p style={{ fontSize: '17px', color: C.inkSoft, lineHeight: 1.62, margin: 0 }}>{body}</p>}
    </header>
  )
}

function CheckList({ items, color = C.sage }: { items: string[]; color?: string }) {
  return (
    <ul style={{ listStyle: 'none', padding: 0, margin: 0, display: 'grid', gap: '12px' }}>
      {items.map((item) => (
        <li key={item} style={{ display: 'flex', gap: '10px', alignItems: 'flex-start', color: C.inkSoft, fontSize: '14.5px', lineHeight: 1.45 }}>
          <span style={{ flex: 'none', width: '18px', height: '18px', borderRadius: '50%', background: color, color: '#fff', display: 'grid', placeItems: 'center', fontSize: '12px', fontWeight: 800, marginTop: '1px' }}>✓</span>
          <span>{item}</span>
        </li>
      ))}
    </ul>
  )
}

function OperatorConsolePreview() {
  const [viewMode, setViewMode] = useState<'screenshot' | 'signals'>('screenshot')

  return (
    <div style={{ background: C.surface, border: `1px solid ${C.line}`, borderRadius: '18px', boxShadow: '0 24px 70px rgba(17, 24, 39, 0.12)', overflow: 'hidden' }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '12px', padding: '12px 18px', borderBottom: `1px solid ${C.line}`, background: '#FBFAF7', flexWrap: 'wrap' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          <strong style={{ color: C.ink, fontFamily: display, fontSize: '14px', letterSpacing: '-0.01em' }}>Operator console</strong>
          <span style={{ border: `1px solid ${C.line}`, borderRadius: '999px', padding: '3px 8px', fontSize: '11px', fontWeight: 800, color: C.sage, background: C.sageSoft }}>
            Live CRM screen
          </span>
        </div>
        <div style={{ display: 'inline-flex', background: '#ECE7DE', padding: '3px', borderRadius: '8px', gap: '2px' }}>
          <button
            type="button"
            onClick={() => setViewMode('screenshot')}
            style={{
              border: 'none',
              background: viewMode === 'screenshot' ? '#fff' : 'transparent',
              color: viewMode === 'screenshot' ? C.ink : C.muted,
              fontWeight: 800,
              fontSize: '11px',
              padding: '5px 10px',
              borderRadius: '6px',
              cursor: 'pointer',
              boxShadow: viewMode === 'screenshot' ? '0 1px 3px rgba(0,0,0,0.08)' : 'none',
              transition: 'all 140ms ease',
            }}
          >
            Live dashboard
          </button>
          <button
            type="button"
            onClick={() => setViewMode('signals')}
            style={{
              border: 'none',
              background: viewMode === 'signals' ? '#fff' : 'transparent',
              color: viewMode === 'signals' ? C.ink : C.muted,
              fontWeight: 800,
              fontSize: '11px',
              padding: '5px 10px',
              borderRadius: '6px',
              cursor: 'pointer',
              boxShadow: viewMode === 'signals' ? '0 1px 3px rgba(0,0,0,0.08)' : 'none',
              transition: 'all 140ms ease',
            }}
          >
            Signal preview
          </button>
        </div>
      </div>

      {viewMode === 'screenshot' ? (
        <div style={{ padding: '12px', background: '#0F172A' }}>
          <div style={{ position: 'relative', borderRadius: '10px', overflow: 'hidden', border: '1px solid rgba(255,255,255,0.14)' }}>
            <img
              src="/screenshots/02_today_dashboard.png"
              alt="SellSpace CRM Today Command Center showing live pulse, revenue leaks, and ready inventory"
              style={{ width: '100%', height: 'auto', display: 'block' }}
              loading="eager"
            />
            <div style={{ position: 'absolute', bottom: '10px', right: '10px', display: 'flex', gap: '8px' }}>
              <a
                href="/demo"
                style={{
                  background: 'rgba(15, 23, 42, 0.92)',
                  backdropFilter: 'blur(8px)',
                  color: '#fff',
                  border: '1px solid rgba(255,255,255,0.25)',
                  borderRadius: '7px',
                  padding: '7px 12px',
                  fontSize: '12px',
                  fontWeight: 800,
                  textDecoration: 'none',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '6px',
                  boxShadow: '0 4px 12px rgba(0,0,0,0.3)',
                }}
              >
                <span>Launch sandbox →</span>
              </a>
            </div>
          </div>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '10px', padding: '0 4px', color: '#94A3B8', fontSize: '11.5px' }}>
            <span>Minneapolis Northeast location</span>
            <span>Suite 304 &amp; 401 readiness</span>
          </div>
        </div>
      ) : (
        <div style={{ padding: '18px', display: 'grid', gap: '14px' }}>
          <div style={{ border: `1px solid ${C.line}`, borderRadius: '14px', padding: '16px', background: C.navy, color: '#fff' }}>
            <span style={{ display: 'block', fontSize: '12px', color: '#CBD5E1', marginBottom: '8px' }}>Highest-value opportunity</span>
            <strong style={{ display: 'block', fontFamily: display, fontSize: '22px', lineHeight: 1.12, letterSpacing: '-0.02em' }}>12-person private office lead</strong>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', marginTop: '14px' }}>
              <span style={{ background: 'rgba(255,255,255,0.1)', border: '1px solid rgba(255,255,255,0.16)', borderRadius: '999px', padding: '7px 10px', fontSize: '12px', fontWeight: 700 }}>Suite 304 match</span>
              <span style={{ background: 'rgba(58,189,175,0.18)', border: '1px solid rgba(58,189,175,0.36)', borderRadius: '999px', padding: '7px 10px', fontSize: '12px', fontWeight: 700, color: '#CFFDF8' }}>Tour today 2:00 PM</span>
            </div>
          </div>

          <div className="ss-console-grid">
            {consoleSignals.map((signal) => (
              <div key={signal.label} style={{ border: `1px solid ${C.line}`, borderRadius: '13px', padding: '14px', background: '#fff' }}>
                <span style={{ display: 'flex', alignItems: 'center', gap: '7px', color: C.muted, fontSize: '11.5px', fontWeight: 800, textTransform: 'uppercase', letterSpacing: '0.06em' }}>
                  <span style={{ width: '7px', height: '7px', borderRadius: '50%', background: signal.tone }} />
                  {signal.label}
                </span>
                <strong style={{ display: 'block', marginTop: '8px', color: C.ink, fontSize: '14.5px', lineHeight: 1.25 }}>{signal.value}</strong>
              </div>
            ))}
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1.1fr 0.9fr', gap: '14px' }} className="ss-console-bottom">
            <div style={{ border: `1px solid ${C.line}`, borderRadius: '13px', padding: '15px', background: '#fff' }}>
              <span style={{ color: C.muted, fontSize: '12px', fontWeight: 800 }}>Suggested next action</span>
              <p style={{ margin: '8px 0 0', color: C.inkSoft, fontSize: '14px', lineHeight: 1.5 }}>
                Send a reviewed follow-up with Suite 304 details, tour confirmation, and deposit next step.
              </p>
            </div>
            <div style={{ border: `1px solid ${C.line}`, borderRadius: '13px', padding: '15px', background: C.copperSoft }}>
              <span style={{ color: C.copper, fontSize: '12px', fontWeight: 900 }}>Needs attention</span>
              <strong style={{ display: 'block', marginTop: '8px', color: C.ink, fontFamily: display, fontSize: '21px', letterSpacing: '-0.03em' }}>Private office deal</strong>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

const showcaseTabs = [
  {
    id: 'dashboard',
    label: "Today's Command Center",
    tag: 'Daily Operating Pulse',
    image: '/screenshots/02_today_dashboard.png',
    title: 'Track scheduled tours, immediate revenue leaks, and ready office suites',
    description: 'The operator cockpit highlights what needs attention before the day starts: active tour calendar, stalled proposals nearing expiration, and high-value suite availability.',
    bullets: [
      'Live Pulse metrics: Today’s booked tours, urgent inquiries, and move-in deposits at a glance.',
      'Revenue Leak detector: Surfaces unattended leads, expiring proposals, and impending suite vacancies.',
      'Ready inventory status: Direct matching for available private offices (Suite 304, Suite 401) and meeting rooms.',
    ],
  },
  {
    id: 'inbox',
    label: 'Speed-to-Lead Inbox',
    tag: 'Inquiry & Proposals',
    image: '/screenshots/03_leads_proposal.png',
    title: 'Lead drawer with instant Stripe deposit links and reviewable messaging',
    description: 'Every inquiry carries full prospect context—team size, desired start date, and budget. Staff can issue holding deposit links and dispatch SMS messages without leaving the inbox.',
    bullets: [
      'Structured lead drawer: Complete prospect requirements, move-in timelines, and budget context.',
      'Stripe deposit generator: Create secure holding deposit links directly within the conversation thread.',
      'Twilio SMS & AI draft review: Staff approve and tweak every message draft before it reaches the customer.',
    ],
  },
  {
    id: 'kanban',
    label: 'Deal Pipeline Kanban',
    tag: 'Deal Progression',
    image: '/screenshots/04_sales_kanban.png',
    title: 'Standardized sales stages tied directly to physical workspace inventory',
    description: 'Move prospects visually through New Inquiry, Qualified, Tour Scheduled, Under Contract, and Won. Every deal card links directly to physical office spaces.',
    bullets: [
      'Visual deal progression: Clear stage-by-stage visibility across private offices, team suites, and desks.',
      'Inventory-aware cards: Never double-pitch an office; available units reflect real-world capacity.',
      'Revenue risk flags: Automatic alerts on deals lingering too long at any stage.',
    ],
  },
  {
    id: 'copilot',
    label: 'SellSpace CoPilot',
    tag: 'Playbooks & Skills',
    image: '/screenshots/06_custom_skill_builder.png',
    title: 'Automated tour confirmations and proposal recovery playbooks',
    description: 'Equip your community team with battle-tested coworking operating procedures that run safely in the background with human-in-the-loop oversight.',
    bullets: [
      'Tour prep workflows: Automated briefing notes and calendar reminders for touring staff.',
      'Proposal recovery loops: Follows up when proposals go unopened past 24 hours.',
      'Operator safeguards: No billing modifications or access grants happen without explicit human approval.',
    ],
  },
  {
    id: 'integrations',
    label: 'Connected Stack',
    tag: 'Zero Displacement',
    image: '/screenshots/07_integrations_masking.png',
    title: 'Keep your existing systems. Bring records in by CSV.',
    description: 'SellSpace is a standalone sales CRM. It does not change your billing, member roster, or door locks, and it does not connect live to those systems in this release.',
    bullets: [
      'Preserves current software: OfficeRnD and Nexudus keep managing billing and member profiles. Import their CSV exports.',
      'Stripe and Kisi are not connected. Member deposit links use your own Stripe key if you add one; door access is untouched.',
      'Self-hosted setup needs your own Supabase project and a deploy. Existing records come in by CSV.',
    ],
  },
]

function ProductShowcaseGallery() {
  const [activeTabId, setActiveTabId] = useState('dashboard')
  const currentTab = showcaseTabs.find((t) => t.id === activeTabId) ?? showcaseTabs[0]

  return (
    <div style={{ margin: '0 0 64px' }}>
      <div
        style={{
          display: 'flex',
          gap: '8px',
          overflowX: 'auto',
          paddingBottom: '12px',
          marginBottom: '24px',
          WebkitOverflowScrolling: 'touch',
        }}
      >
        {showcaseTabs.map((tab) => {
          const isActive = tab.id === activeTabId
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTabId(tab.id)}
              style={{
                border: `1px solid ${isActive ? C.navy : C.line}`,
                background: isActive ? C.navy : C.surface,
                color: isActive ? '#fff' : C.ink,
                padding: '10px 18px',
                borderRadius: '10px',
                fontSize: '13.5px',
                fontWeight: 800,
                cursor: 'pointer',
                whiteSpace: 'nowrap',
                transition: 'all 160ms ease',
                display: 'flex',
                alignItems: 'center',
                gap: '8px',
                boxShadow: isActive ? '0 2px 6px rgba(15,23,42,0.18)' : 'none',
              }}
            >
              <span>{tab.label}</span>
            </button>
          )
        })}
      </div>

      <div
        style={{
          background: C.surface,
          border: `1px solid ${C.line}`,
          borderRadius: '20px',
          overflow: 'hidden',
          boxShadow: '0 24px 60px rgba(17, 24, 39, 0.08)',
        }}
      >
        <div
          style={{
            background: '#0F172A',
            padding: '12px 18px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            borderBottom: '1px solid rgba(255,255,255,0.1)',
            flexWrap: 'wrap',
            gap: '10px',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <span style={{ width: '10px', height: '10px', borderRadius: '50%', background: '#EF4444', display: 'inline-block' }} />
            <span style={{ width: '10px', height: '10px', borderRadius: '50%', background: '#F59E0B', display: 'inline-block' }} />
            <span style={{ width: '10px', height: '10px', borderRadius: '50%', background: '#10B981', display: 'inline-block' }} />
            <span style={{ color: '#94A3B8', fontSize: '12px', marginLeft: '8px', fontFamily: 'monospace' }}>
              /demo/{currentTab.id}
            </span>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <span style={{ background: 'rgba(58,189,175,0.18)', color: '#CFFDF8', border: '1px solid rgba(58,189,175,0.3)', borderRadius: '999px', padding: '3px 10px', fontSize: '11px', fontWeight: 800 }}>
              {currentTab.tag}
            </span>
            <a
              href="/demo"
              style={{
                color: '#fff',
                background: 'rgba(255,255,255,0.12)',
                border: '1px solid rgba(255,255,255,0.2)',
                borderRadius: '6px',
                padding: '4px 10px',
                fontSize: '11.5px',
                fontWeight: 700,
                textDecoration: 'none',
              }}
            >
              Test in sandbox →
            </a>
          </div>
        </div>

        <div style={{ background: '#0F172A', padding: '12px' }}>
          <img
            src={currentTab.image}
            alt={currentTab.title}
            style={{ width: '100%', height: 'auto', display: 'block', borderRadius: '10px', border: '1px solid rgba(255,255,255,0.1)' }}
          />
        </div>

        <div style={{ padding: '28px 32px', background: '#FBFAF7', borderTop: `1px solid ${C.line}` }}>
          <div style={{ display: 'grid', gridTemplateColumns: '1.2fr 1fr', gap: '28px', alignItems: 'start' }} className="ss-hero-layout">
            <div>
              <strong style={{ display: 'block', fontFamily: display, fontSize: '20px', fontWeight: 850, color: C.ink, letterSpacing: '-0.02em', marginBottom: '8px' }}>
                {currentTab.title}
              </strong>
              <p style={{ margin: 0, color: C.inkSoft, fontSize: '14.5px', lineHeight: 1.6 }}>
                {currentTab.description}
              </p>
            </div>
            <div>
              <ul style={{ listStyle: 'none', padding: 0, margin: 0, display: 'grid', gap: '8px' }}>
                {currentTab.bullets.map((bullet, idx) => (
                  <li key={idx} style={{ display: 'flex', gap: '10px', alignItems: 'flex-start', fontSize: '13.5px', color: C.inkSoft, lineHeight: 1.45 }}>
                    <span style={{ color: C.sage, fontWeight: 800, marginTop: '1px' }}>✓</span>
                    <span>{bullet}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}

export default function HormoziFunnel() {
  const [isDemoOpen, setIsDemoOpen] = useState(false)
  const [gateEmail, setGateEmail] = useState('')

  useEffect(() => {
    const prevBg = document.body.style.backgroundColor
    document.body.style.backgroundColor = C.canvas
    document.body.style.overflowX = 'hidden'
    document.documentElement.style.overflowX = 'hidden'
    return () => {
      document.body.style.backgroundColor = prevBg
      document.body.style.overflowX = ''
      document.documentElement.style.overflowX = ''
    }
  }, [])

  const launchDemo = async (e: FormEvent) => {
    e.preventDefault()
    try {
      localStorage.setItem('sellspace_demo_mode', 'true')
      if (gateEmail) {
        const crmLeads = JSON.parse(localStorage.getItem('crm_leads') || '[]')
        const newLead = {
          id: `lead-gate-${Date.now()}`,
          name: gateEmail.split('@')[0] || 'Operator',
          company: 'Demo request',
          email: gateEmail,
          phone: 'N/A',
          source: 'SellSpace Demo Gate',
          interest: 'Workspace Demo',
          teamSize: 1,
          startDate: new Date().toISOString().split('T')[0],
          status: 'New Inquiry',
          urgencyScore: 70,
          intentScore: 70,
          summary: 'Launched the sample operator console from the homepage.',
          missingInfo: ['Phone Number'],
          history: [{ date: new Date().toISOString().split('T')[0], action: 'Sample Operator Console Opened', note: 'Homepage CTA.' }],
        }
        localStorage.setItem('crm_leads', JSON.stringify([newLead, ...crmLeads]))
        fetch('/api/webhooks/leads?type=inquiry', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ name: gateEmail.split('@')[0] || 'Operator', email: gateEmail, company: 'Demo request', message: 'Sample operator console launched from homepage.' }),
        }).catch(() => {})
      }
    } catch {
      // Non-blocking: proceed to the sandbox regardless.
    }
    setIsDemoOpen(false)
    window.location.href = '/demo'
  }

  const btnPrimary: CSSProperties = {
    background: C.navy,
    color: '#fff',
    textDecoration: 'none',
    border: 'none',
    borderRadius: '9px',
    padding: '13px 22px',
    fontSize: '14.5px',
    fontWeight: 800,
    cursor: 'pointer',
    display: 'inline-flex',
    alignItems: 'center',
    justifyContent: 'center',
    gap: '8px',
    boxShadow: '0 1px 2px rgba(17,24,39,0.12)',
    transition: 'background 160ms, transform 160ms, border-color 160ms',
  }

  const btnSecondary: CSSProperties = {
    background: C.surface,
    color: C.ink,
    textDecoration: 'none',
    border: `1px solid ${C.line}`,
    borderRadius: '9px',
    padding: '12px 20px',
    fontSize: '14.5px',
    fontWeight: 800,
    cursor: 'pointer',
    display: 'inline-flex',
    alignItems: 'center',
    justifyContent: 'center',
    gap: '8px',
    transition: 'border-color 160ms, background 160ms',
  }

  return (
    <div className="sellspace-funnel" style={{ background: C.canvas, color: C.inkSoft, fontFamily: "'Inter', sans-serif", minHeight: '100vh', width: '100%', overflowX: 'hidden' }}>
      <style>{`
        .sellspace-funnel { -webkit-font-smoothing: antialiased; }
        .sellspace-funnel * { box-sizing: border-box; }
        .ss-link { color: ${C.inkSoft}; text-decoration: none; font-weight: 700; font-size: 14px; transition: color 140ms; }
        .ss-link:hover { color: ${C.ink}; }
        .sellspace-logo-link { flex: 0 0 auto; }
        .ss-primary:hover { background: #1F2937; transform: translateY(-1px); }
        .ss-secondary:hover { border-color: ${C.navy}; background: #FBFAF7; }
        .ss-card { transition: border-color 180ms, box-shadow 180ms, transform 180ms; }
        .ss-card:hover { border-color: rgba(47,125,92,0.45); box-shadow: 0 16px 32px rgba(17,24,39,0.07); transform: translateY(-2px); }
        .ss-grid-4 { display: grid; grid-template-columns: repeat(4, 1fr); gap: 14px; }
        .ss-grid-3 { display: grid; grid-template-columns: repeat(3, 1fr); gap: 18px; }
        .ss-grid-2 { display: grid; grid-template-columns: repeat(2, 1fr); gap: 18px; }
        .ss-console-grid { display: grid; grid-template-columns: repeat(2, 1fr); gap: 12px; }
        details > summary { list-style: none; }
        details > summary::-webkit-details-marker { display: none; }
        details[open] .ss-faq-plus { transform: rotate(45deg); }
        @media (max-width: 980px) {
          .ss-hero-layout { grid-template-columns: 1fr !important; }
          .ss-grid-4 { grid-template-columns: repeat(2, 1fr); }
          .ss-grid-3 { grid-template-columns: 1fr; }
          .ss-nav-links { display: none !important; }
        }
        @media (max-width: 680px) {
          .ss-grid-4, .ss-grid-2, .ss-console-grid, .ss-console-bottom { grid-template-columns: 1fr !important; }
          .ss-nav-cta-secondary { display: none !important; }
          .ss-nav { padding: 12px 16px !important; }
          .ss-nav .ss-primary { padding: 11px 12px !important; font-size: 13px !important; max-width: 178px; line-height: 1.16; }
          .ss-hero { padding-top: 46px !important; }
        }
      `}</style>

      <header style={{ position: 'sticky', top: 0, zIndex: 50, background: 'rgba(250,248,243,0.88)', backdropFilter: 'saturate(180%) blur(12px)', borderBottom: `1px solid ${C.line}` }}>
        <nav className="ss-nav" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', maxWidth: '1180px', margin: '0 auto', padding: '14px 24px', gap: '18px' }}>
          <a className="sellspace-logo-link" href="/" aria-label="SellSpace.ai home" style={{ display: 'inline-flex', alignItems: 'center', textDecoration: 'none' }}>
            <BrandLogo variant="full" tone="dark" size="md" />
          </a>
          <div className="ss-nav-links" style={{ display: 'flex', alignItems: 'center', gap: '24px' }}>
            <a className="ss-link" href="#audit">Revenue Audit</a>
            <a className="ss-link" href="#product">Product</a>
            <a className="ss-link" href="#compare">Compare</a>
            <a className="ss-link" href="#faq">FAQ</a>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <a className="ss-secondary ss-nav-cta-secondary" href="/demo" style={btnSecondary}>View console</a>
            <a className="ss-primary" href="/coworking-revenue-leak-audit" style={btnPrimary}>Get Free Revenue Leak Audit</a>
          </div>
        </nav>
      </header>

      <section className="ss-hero" style={{ maxWidth: '1180px', margin: '0 auto', padding: '74px 24px 38px' }}>
        <div className="ss-hero-layout" style={{ display: 'grid', gridTemplateColumns: '0.95fr 1.05fr', gap: '48px', alignItems: 'center' }}>
          <div>
            <h1 style={{ fontFamily: display, fontSize: 'clamp(42px, 6vw, 72px)', fontWeight: 850, letterSpacing: '-0.045em', lineHeight: 0.98, margin: '0 0 24px', color: C.ink, maxWidth: '720px' }}>
              Your coworking space is leaking revenue between inquiry and move-in.
            </h1>
            <p style={{ fontSize: '19px', color: C.inkSoft, maxWidth: '650px', margin: '0 0 30px', lineHeight: 1.62 }}>
              SellSpace.ai keeps every inquiry in one workspace, shows the follow-ups that are due, and makes the tours and proposals that are getting stuck visible. Bring existing records in by CSV from OfficeRnD, Nexudus, HubSpot or Pipedrive; live sync is not part of this release.
            </p>
            <div style={{ display: 'flex', gap: '13px', flexWrap: 'wrap', marginBottom: '14px' }}>
              <a className="ss-primary" href="/coworking-revenue-leak-audit" style={{ ...btnPrimary, padding: '15px 26px', fontSize: '16px' }}>Get Free Revenue Leak Audit</a>
              <a className="ss-secondary" href="/demo" style={{ ...btnSecondary, padding: '14px 24px', fontSize: '16px' }}>View Sample Operator Console</a>
            </div>
            <p style={{ fontSize: '13.5px', color: C.muted, margin: 0, lineHeight: 1.5 }}>
              No sales pressure. We'll show you where leads, tours, and proposals are getting stuck.
            </p>
          </div>
          <OperatorConsolePreview />
        </div>
      </section>

      <section style={{ maxWidth: '1180px', margin: '0 auto', padding: '22px 24px 62px' }}>
        <p style={{ textAlign: 'center', fontSize: '12px', fontWeight: 800, letterSpacing: '0.1em', textTransform: 'uppercase', color: C.muted, margin: '0 0 20px' }}>
          Keep OfficeRnD or Nexudus. Keep Stripe. Keep Kisi. Keep Google Calendar.
        </p>
        <p style={{ textAlign: 'center', fontSize: '16px', color: C.inkSoft, maxWidth: '760px', margin: '0 auto 24px', lineHeight: 1.6 }}>
          Add SellSpace as the revenue layer that helps your team follow up, sell space, and recover stalled deals.
        </p>
        <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'center', alignItems: 'center', gap: '30px' }}>
          {stack.map((name) => (
            <span key={name} style={{ fontFamily: display, fontSize: '19px', fontWeight: 750, color: C.inkSoft, letterSpacing: '-0.01em', opacity: 0.78 }}>{name}</span>
          ))}
        </div>
      </section>

      <section style={{ background: C.surface, borderTop: `1px solid ${C.line}`, borderBottom: `1px solid ${C.line}` }}>
        <div style={{ maxWidth: '1180px', margin: '0 auto', padding: '78px 24px' }}>
          <SectionHeading
            eyebrow="Where coworking revenue leaks"
            title="The lost revenue is usually hiding in ordinary handoffs."
            body="Most operators do not lose revenue because demand never existed. They lose it when an inquiry waits, a tour is not confirmed, a proposal is not opened, or the team cannot see which office needs attention."
          />
          <div className="ss-grid-4">
            {leakCards.map((card) => (
              <article key={card.title} className="ss-card" style={{ background: '#fff', border: `1px solid ${C.line}`, borderRadius: '14px', padding: '20px', minHeight: '160px' }}>
                <span style={{ display: 'block', width: '28px', height: '3px', borderRadius: '999px', background: C.copper, marginBottom: '18px' }} />
                <strong style={{ display: 'block', fontFamily: display, fontSize: '17px', fontWeight: 800, color: C.ink, marginBottom: '9px', letterSpacing: '-0.015em' }}>{card.title}</strong>
                <p style={{ fontSize: '14px', color: C.inkSoft, lineHeight: 1.58, margin: 0 }}>{card.body}</p>
              </article>
            ))}
          </div>
        </div>
      </section>

      <section style={{ background: '#FBFAF7', borderTop: `1px solid ${C.line}`, borderBottom: `1px solid ${C.line}` }}>
        <div style={{ maxWidth: '1180px', margin: '0 auto', padding: '82px 24px' }}>
          <SectionHeading
            eyebrow="Revenue Leak Audit Preview"
            title="A sample report structure, not a calculation tool."
            body="The free audit gives operators a practical view of the handoffs most likely to slow down tours, proposals, and move-ins."
          />
          <div style={{ display: 'grid', gridTemplateColumns: '0.9fr 1.1fr', gap: '28px', alignItems: 'stretch' }} className="ss-hero-layout">
            <div style={{ background: C.navy, borderRadius: '20px', padding: '28px', color: '#fff' }}>
              <span style={{ display: 'block', fontSize: '12px', fontWeight: 900, letterSpacing: '0.08em', textTransform: 'uppercase', color: '#A7F3D0', marginBottom: '18px' }}>Sample audit report</span>
              <h3 style={{ fontFamily: display, fontSize: '30px', fontWeight: 850, letterSpacing: '-0.03em', lineHeight: 1.08, margin: '0 0 16px' }}>
                Where the next handoff may be costing momentum.
              </h3>
              <p style={{ color: '#CBD5E1', fontSize: '15px', lineHeight: 1.62, margin: '0 0 24px' }}>
                Sample audit categories. Actual findings depend on your lead flow, workspace software, and occupancy goals.
              </p>
              <a className="ss-primary" href="/coworking-revenue-leak-audit" style={{ ...btnPrimary, background: '#fff', color: C.navy }}>Get Free Revenue Leak Audit</a>
            </div>
            <div style={{ display: 'grid', gap: '12px' }}>
              {auditPreviewCategories.map((category, index) => (
                <article key={category.title} style={{ display: 'grid', gridTemplateColumns: '42px 1fr', gap: '14px', alignItems: 'center', background: C.surface, border: `1px solid ${C.line}`, borderRadius: '15px', padding: '16px' }}>
                  <span style={{ display: 'grid', placeItems: 'center', width: '42px', height: '42px', borderRadius: '12px', background: index === 2 ? C.copperSoft : C.sageSoft, color: index === 2 ? C.copper : C.sage, fontFamily: display, fontWeight: 850 }}>{index + 1}</span>
                  <div>
                    <strong style={{ display: 'block', fontFamily: display, color: C.ink, fontSize: '17px', fontWeight: 850, letterSpacing: '-0.015em' }}>{category.title}</strong>
                    <p style={{ margin: '5px 0 0', color: C.inkSoft, fontSize: '14px', lineHeight: 1.45 }}>{category.status}</p>
                  </div>
                </article>
              ))}
            </div>
          </div>
        </div>
      </section>

      <section id="audit" style={{ maxWidth: '1180px', margin: '0 auto', padding: '84px 24px' }}>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 0.82fr', gap: '34px', alignItems: 'stretch' }} className="ss-hero-layout">
          <div style={{ background: C.navy, color: '#fff', borderRadius: '22px', padding: 'clamp(34px, 5vw, 58px)', boxShadow: '0 24px 70px rgba(17,24,39,0.14)' }}>
            <h2 style={{ fontFamily: display, fontSize: 'clamp(30px, 4.4vw, 48px)', fontWeight: 850, letterSpacing: '-0.035em', lineHeight: 1.05, margin: '0 0 18px' }}>
              Most coworking teams do not need more leads first. They need to stop losing the ones already coming in.
            </h2>
            <p style={{ color: '#CBD5E1', fontSize: '17px', lineHeight: 1.65, margin: '0 0 28px', maxWidth: '720px' }}>
              We'll review your lead capture, response flow, tour booking, proposal follow-up, and occupancy goals - then show where revenue is leaking.
            </p>
            <a className="ss-primary" href="/coworking-revenue-leak-audit" style={{ ...btnPrimary, background: '#fff', color: C.navy, padding: '15px 26px', fontSize: '16px' }}>Get Free Revenue Leak Audit</a>
          </div>
          <div style={{ background: C.surface, border: `1px solid ${C.line}`, borderRadius: '22px', padding: '30px' }}>
            <span style={{ display: 'block', fontSize: '12px', fontWeight: 900, letterSpacing: '0.08em', textTransform: 'uppercase', color: C.copper, marginBottom: '20px' }}>Audit looks at</span>
            <CheckList items={auditItems} color={C.copper} />
          </div>
        </div>
      </section>

      <section style={{ maxWidth: '1180px', margin: '0 auto', padding: '0 24px 84px' }}>
        <SectionHeading
          eyebrow="What you get in the free audit"
          title="A useful operating review your team can keep either way."
          body="The audit is built to show the first practical fixes, not to force a software migration."
          align="center"
        />
        <div style={{ background: C.surface, border: `1px solid ${C.line}`, borderRadius: '22px', padding: 'clamp(26px, 5vw, 42px)' }}>
          <div className="ss-grid-2" style={{ alignItems: 'start' }}>
            <CheckList items={freeAuditIncludes.slice(0, 4)} />
            <CheckList items={freeAuditIncludes.slice(4)} color={C.copper} />
          </div>
          <p style={{ margin: '30px 0 0', padding: '18px 20px', borderRadius: '14px', background: C.sageSoft, color: C.ink, fontSize: '15px', fontWeight: 800, lineHeight: 1.5, textAlign: 'center' }}>
            No software migration required. No sales pressure. You keep the findings either way.
          </p>
        </div>
      </section>

      <section style={{ maxWidth: '1180px', margin: '0 auto', padding: '0 24px 84px' }}>
        <SectionHeading
          eyebrow="How SellSpace works"
          title="Inquiry to tour to proposal to move-in, with recovery built in."
          body="SellSpace makes the coworking sales motion visible and actionable without pretending to replace your workspace management system."
          align="center"
        />
        <div className="ss-grid-4">
          {workflowSteps.map((step, index) => (
            <article key={step.title} style={{ background: C.surface, border: `1px solid ${C.line}`, borderRadius: '16px', padding: '24px' }}>
              <span style={{ display: 'grid', placeItems: 'center', width: '34px', height: '34px', borderRadius: '10px', background: index === workflowSteps.length - 1 ? C.copperSoft : C.sageSoft, color: index === workflowSteps.length - 1 ? C.copper : C.sage, fontFamily: display, fontWeight: 850, marginBottom: '22px' }}>{index + 1}</span>
              <strong style={{ display: 'block', fontFamily: display, fontSize: '18px', fontWeight: 800, color: C.ink, marginBottom: '9px', letterSpacing: '-0.015em' }}>{step.title}</strong>
              <p style={{ margin: 0, color: C.inkSoft, fontSize: '14.5px', lineHeight: 1.6 }}>{step.body}</p>
            </article>
          ))}
        </div>
      </section>

      <section style={{ background: C.surface, borderTop: `1px solid ${C.line}`, borderBottom: `1px solid ${C.line}` }}>
        <div style={{ maxWidth: '1180px', margin: '0 auto', padding: '82px 24px' }}>
          <div style={{ display: 'grid', gridTemplateColumns: '1.02fr 0.98fr', gap: '40px', alignItems: 'center' }} className="ss-hero-layout">
            <div>
              <SectionHeading
                eyebrow="Companion Lead Intelligence: SellSpace Prospector"
                title="Proactive local demand discovery, separate from your core CRM."
                body="While SellSpace CRM manages your inbound inquiries, tours, and proposals, our companion Prospector engine uncovers local companies expanding, hiring, or seeking private offices before they reach out to brokers. Verified opportunities flow straight into your SellSpace CRM inbox."
              />
              <div style={{ display: 'grid', gap: '14px', margin: '0 0 28px' }}>
                <div style={{ display: 'flex', gap: '12px', alignItems: 'flex-start' }}>
                  <span style={{ width: '22px', height: '22px', borderRadius: '50%', background: C.sageSoft, color: C.sage, display: 'grid', placeItems: 'center', fontSize: '12px', fontWeight: 800, flexShrink: 0, marginTop: '2px' }}>✓</span>
                  <div>
                    <strong style={{ color: C.ink, fontSize: '15px' }}>SellSpace CRM (Core System)</strong>
                    <p style={{ margin: '3px 0 0', color: C.inkSoft, fontSize: '13.5px', lineHeight: 1.5 }}>
                      Speed-to-lead inbox, tour management, space inventory matching, proposal tracking, and deposit recovery.
                    </p>
                  </div>
                </div>
                <div style={{ display: 'flex', gap: '12px', alignItems: 'flex-start' }}>
                  <span style={{ width: '22px', height: '22px', borderRadius: '50%', background: C.copperSoft, color: C.copper, display: 'grid', placeItems: 'center', fontSize: '12px', fontWeight: 800, flexShrink: 0, marginTop: '2px' }}>✓</span>
                  <div>
                    <strong style={{ color: C.ink, fontSize: '15px' }}>SellSpace Prospector (Lead Intelligence)</strong>
                    <p style={{ margin: '3px 0 0', color: C.inkSoft, fontSize: '13.5px', lineHeight: 1.5 }}>
                      Local business expansion radar, hiring signal detection, and targeted outreach angle generation.
                    </p>
                  </div>
                </div>
              </div>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '13px' }}>
                <a className="ss-primary" href="/coworking-revenue-leak-audit?offer=prospecting-snapshot" style={{ ...btnPrimary, padding: '15px 24px', fontSize: '16px' }}>Request Free Prospecting Snapshot</a>
                <a className="ss-secondary" href="/demo" style={{ ...btnSecondary, padding: '14px 22px', fontSize: '16px' }}>Launch CRM Sandbox</a>
              </div>
            </div>

            <div style={{ display: 'grid', gap: '16px' }}>
              <div style={{ background: '#0F172A', borderRadius: '18px', padding: '12px', border: `1px solid ${C.line}`, boxShadow: '0 20px 50px rgba(17,24,39,0.14)' }}>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '6px 8px 10px', borderBottom: '1px solid rgba(255,255,255,0.1)' }}>
                  <span style={{ fontSize: '12px', fontWeight: 800, color: '#A7F3D0' }}>Prospector Lead Intelligence Radar</span>
                  <span style={{ fontSize: '11px', color: '#94A3B8' }}>Verified UI Screen</span>
                </div>
                <div style={{ borderRadius: '10px', overflow: 'hidden', marginTop: '8px' }}>
                  <img
                    src="/screenshots/05_lead_enrichment_ui.png"
                    alt="Prospector Lead Intelligence Radar interface showing company signals and opportunity mining"
                    style={{ width: '100%', height: 'auto', display: 'block' }}
                  />
                </div>
              </div>

              <article style={{ background: '#FBFAF7', border: `1px solid ${C.line}`, borderRadius: '16px', padding: '18px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', gap: '12px', alignItems: 'center', marginBottom: '10px' }}>
                  <strong style={{ fontFamily: display, color: C.ink, fontSize: '15.5px' }}>Example Local Opportunity Signal</strong>
                  <span style={{ border: `1px solid ${C.line}`, borderRadius: '999px', padding: '3px 8px', background: C.surface, color: C.sage, fontSize: '11px', fontWeight: 800 }}>Radar Signal</span>
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: '10px' }} className="ss-console-grid">
                  <div style={{ background: C.surface, border: `1px solid ${C.line}`, borderRadius: '10px', padding: '10px 12px' }}>
                    <span style={{ display: 'block', color: C.muted, fontSize: '10.5px', fontWeight: 800, textTransform: 'uppercase' }}>Company Signal</span>
                    <strong style={{ display: 'block', color: C.ink, fontSize: '13px', marginTop: '3px' }}>Hiring 8 Tech Roles</strong>
                  </div>
                  <div style={{ background: C.surface, border: `1px solid ${C.line}`, borderRadius: '10px', padding: '10px 12px' }}>
                    <span style={{ display: 'block', color: C.muted, fontSize: '10.5px', fontWeight: 800, textTransform: 'uppercase' }}>Suggested Inventory</span>
                    <strong style={{ display: 'block', color: C.ink, fontSize: '13px', marginTop: '3px' }}>Suite 304 (10-12 desks)</strong>
                  </div>
                </div>
              </article>
            </div>
          </div>
        </div>
      </section>

      <section id="product" style={{ background: '#FBFAF7', borderTop: `1px solid ${C.line}`, borderBottom: `1px solid ${C.line}` }}>
        <div style={{ maxWidth: '1180px', margin: '0 auto', padding: '82px 24px' }}>
          <SectionHeading
            eyebrow="Genuine CRM Product Proof"
            title="Inspect the actual SellSpace operator console."
            body="SellSpace is built specifically for the day-to-day coworking sales motion: responding to leads, preparing tours, matching office inventory, recovering proposals, and keeping owners informed."
            align="center"
          />

          <ProductShowcaseGallery />

          <div style={{ borderTop: `1px solid ${C.line}`, paddingTop: '58px', marginTop: '20px' }}>
            <SectionHeading
              eyebrow="Core modules"
              title="Built around daily coworking workflows, not disconnected records."
              body="Every module directly targets revenue loss between inquiry and move-in."
              align="center"
            />
            <div className="ss-grid-4">
              {modules.map((module) => (
                <article key={module.title} className="ss-card" style={{ background: C.surface, border: `1px solid ${C.line}`, borderRadius: '16px', padding: '22px', minHeight: '220px' }}>
                  <span style={{ display: 'grid', placeItems: 'center', width: '42px', height: '42px', borderRadius: '12px', background: C.sageSoft, marginBottom: '18px' }}>
                    <Icon d={module.icon} />
                  </span>
                  <strong style={{ display: 'block', fontFamily: display, fontSize: '17px', fontWeight: 800, color: C.ink, marginBottom: '9px', letterSpacing: '-0.012em' }}>{module.title}</strong>
                  <p style={{ margin: 0, color: C.inkSoft, fontSize: '14px', lineHeight: 1.58 }}>{module.body}</p>
                </article>
              ))}
            </div>
          </div>
        </div>
      </section>

      <section style={{ maxWidth: '1180px', margin: '0 auto', padding: '84px 24px' }}>
        <SectionHeading
          eyebrow="Who uses it"
          title="Clearer next steps for owners, managers, and sales teams."
          body="SellSpace gives each role the same revenue picture, translated into the decisions they need to make today."
          align="center"
        />
        <div className="ss-grid-3">
          {buyerValues.map((role) => (
            <article key={role.title} style={{ background: C.surface, border: `1px solid ${C.line}`, borderRadius: '18px', padding: '28px' }}>
              <strong style={{ display: 'block', fontFamily: display, fontSize: '22px', fontWeight: 850, color: C.ink, marginBottom: '20px', letterSpacing: '-0.025em' }}>{role.title}</strong>
              <CheckList items={role.points} />
            </article>
          ))}
        </div>
      </section>

      <section id="compare" style={{ maxWidth: '1180px', margin: '0 auto', padding: '0 24px 84px' }}>
        <div style={{ background: C.surface, border: `1px solid ${C.line}`, borderRadius: '24px', padding: 'clamp(28px, 5vw, 54px)' }}>
          <SectionHeading
            eyebrow="Generic CRM vs SellSpace"
            title="Coworking revenue depends on inventory, tours, proposals, and move-in timing."
            body="A contact record alone cannot tell your team which office is available, which proposal is aging, or which tour is worth recovering first."
            align="center"
          />
          <div className="ss-grid-2">
            {comparison.map((column) => (
              <article key={column.title} style={{ border: `1px solid ${column.title === 'SellSpace' ? 'rgba(47,125,92,0.35)' : C.line}`, borderRadius: '18px', padding: '28px', background: column.title === 'SellSpace' ? C.sageSoft : '#FBFAF7' }}>
                <strong style={{ display: 'block', fontFamily: display, color: C.ink, fontSize: '22px', fontWeight: 850, marginBottom: '20px', letterSpacing: '-0.02em' }}>{column.title}</strong>
                <CheckList items={column.items} color={column.title === 'SellSpace' ? C.sage : C.muted} />
              </article>
            ))}
          </div>
        </div>
      </section>

      <section style={{ maxWidth: '1180px', margin: '0 auto', padding: '0 24px 84px' }}>
        <div style={{ background: C.navy, color: '#fff', borderRadius: '22px', padding: 'clamp(40px, 6vw, 68px)', textAlign: 'center' }}>
          <h2 style={{ fontFamily: display, fontSize: 'clamp(30px, 4.5vw, 48px)', fontWeight: 850, letterSpacing: '-0.035em', color: '#fff', margin: '0 auto 16px', lineHeight: 1.06, maxWidth: '820px' }}>
            Find the first leak worth fixing.
          </h2>
          <p style={{ fontSize: '17px', color: '#CBD5E1', maxWidth: '650px', margin: '0 auto 30px', lineHeight: 1.62 }}>
            Bring your current lead flow, tour process, and occupancy goals. We'll show where the handoffs are costing you.
          </p>
          <div style={{ display: 'flex', gap: '13px', justifyContent: 'center', flexWrap: 'wrap', marginBottom: '14px' }}>
            <a className="ss-primary" href="/coworking-revenue-leak-audit" style={{ ...btnPrimary, background: '#fff', color: C.navy, padding: '15px 26px', fontSize: '16px' }}>Get Free Revenue Leak Audit</a>
            <a href="/demo" style={{ ...btnSecondary, padding: '14px 24px', fontSize: '16px', background: 'transparent', color: '#fff', borderColor: 'rgba(255,255,255,0.28)' }}>View Sample Operator Console</a>
          </div>
          <p style={{ color: '#94A3B8', fontSize: '13px', margin: 0 }}>No sales pressure. We'll show you where leads, tours, and proposals are getting stuck.</p>
        </div>
      </section>

      <section id="faq" style={{ maxWidth: '880px', margin: '0 auto', padding: '0 24px 88px' }}>
        <SectionHeading
          eyebrow="FAQ"
          title="Questions coworking operators ask before changing their sales workflow."
          body="Straight answers on fit, integrations, the audit, and how AI shows up in the operator workflow."
          align="center"
        />
        <div style={{ display: 'grid', gap: '12px' }}>
          {faqs.map((item) => (
            <details key={item.q} style={{ background: C.surface, border: `1px solid ${C.line}`, borderRadius: '13px', padding: '18px 22px' }}>
              <summary style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '16px', fontFamily: display, fontSize: '16.5px', fontWeight: 800, color: C.ink, cursor: 'pointer' }}>
                {item.q}
                <span className="ss-faq-plus" style={{ flex: 'none', transition: 'transform 200ms', color: C.sage, fontSize: '22px', lineHeight: 1, fontWeight: 500 }}>+</span>
              </summary>
              <p style={{ margin: '14px 0 0', fontSize: '15px', color: C.inkSoft, lineHeight: 1.66 }}>{item.a}</p>
            </details>
          ))}
        </div>
      </section>

      <footer style={{ borderTop: `1px solid ${C.line}`, background: '#FBFAF7' }}>
        <div style={{ maxWidth: '1180px', margin: '0 auto', padding: '40px 24px', display: 'flex', flexWrap: 'wrap', gap: '22px', alignItems: 'center', justifyContent: 'space-between' }}>
          <a href="/" aria-label="SellSpace.ai home" style={{ display: 'inline-flex', alignItems: 'center', textDecoration: 'none' }}>
            <BrandLogo variant="full" tone="dark" size="md" />
          </a>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '22px' }}>
            <a className="ss-link" href="#audit">Revenue Audit</a>
            <a className="ss-link" href="/demo">Sample Console</a>
            <a className="ss-link" href="#faq">FAQ</a>
            <a className="ss-link" href="/community">Community Edition</a>
            {operationsContact && <a className="ss-link" href={`mailto:${operationsContact}`}>Contact</a>}
          </div>
        </div>
        <div style={{ maxWidth: '1180px', margin: '0 auto', padding: '0 24px 36px', display: 'grid', gap: '8px' }}>
          <p style={{ margin: 0, fontSize: '12.5px', color: C.muted, lineHeight: 1.6 }}>
            SellSpace does not hold funds or control locks. Stripe and Kisi are not connected in this release; member deposit links, when enabled, use your own Stripe key.
          </p>
          <span style={{ fontSize: '12.5px', color: C.muted }}>© 2026 SellSpace. The coworking revenue layer for operators who want to fill the space they already have.</span>
        </div>
      </footer>

      {isDemoOpen && (
        <div role="dialog" aria-modal="true" style={{ position: 'fixed', inset: 0, background: 'rgba(17,24,39,0.48)', backdropFilter: 'blur(4px)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 99999, padding: '20px' }} onClick={() => setIsDemoOpen(false)}>
          <div onClick={(e) => e.stopPropagation()} style={{ background: C.surface, border: `1px solid ${C.line}`, borderRadius: '18px', width: 'min(100%, 460px)', boxShadow: '0 30px 70px rgba(17,24,39,0.22)', padding: '30px', position: 'relative' }}>
            <button onClick={() => setIsDemoOpen(false)} aria-label="Close" style={{ position: 'absolute', top: '16px', right: '18px', background: 'transparent', border: 'none', color: C.muted, fontSize: '22px', cursor: 'pointer', lineHeight: 1 }}>×</button>
            <h3 style={{ fontFamily: display, margin: '0 0 8px', fontSize: '22px', fontWeight: 850, color: C.ink, letterSpacing: '-0.02em' }}>Open the sample operator console</h3>
            <p style={{ margin: '0 0 22px', fontSize: '14.5px', color: C.inkSoft, lineHeight: 1.55 }}>
              Jump straight into the sample console. An email is optional and is recorded only when inquiry delivery is configured on the server.
            </p>
            <form onSubmit={launchDemo} style={{ display: 'grid', gap: '14px' }}>
              <label style={{ fontSize: '13px', fontWeight: 800, color: C.inkSoft, display: 'grid', gap: '7px' }}>
                Work email (optional)
                <input type="email" value={gateEmail} onChange={(e) => setGateEmail(e.target.value)} placeholder="you@yourspace.com" style={{ border: `1px solid ${C.line}`, borderRadius: '10px', padding: '12px', fontSize: '14.5px', color: C.ink, outline: 'none' }} />
              </label>
              <button type="submit" className="ss-primary" style={{ ...btnPrimary, justifyContent: 'center', padding: '14px', fontSize: '15px' }}>Enter the sandbox</button>
            </form>
            <p style={{ marginTop: '18px', paddingTop: '14px', borderTop: `1px solid ${C.line}`, fontSize: '11.5px', color: C.muted, textAlign: 'center', lineHeight: 1.5 }}>
              Demo environment with sample data. No real leads, payments, or door locks are affected.
            </p>
          </div>
        </div>
      )}
    </div>
  )
}
