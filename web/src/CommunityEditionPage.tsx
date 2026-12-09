import BrandLogo from './brand/BrandLogo'
import { fundingUrl, operationsContact, publicRepositoryUrl } from './funding'

const features = [
  ['Account, workspace, location, and team setup', 'Included', 'Requires a local Docker stack or hosted Supabase project. Invitations join one workspace; role changes are enforced atomically in Postgres.'],
  ['Leads, pipeline, tours, proposals, tasks, and notes', 'Included', 'Persists in Postgres with row-level security. Demo mode at /demo stays in browser memory.'],
  ['Spaces & occupancy inventory', 'Included', 'Manage private offices, dedicated desks, meeting rooms, event spaces, and virtual offices with real availability metrics.'],
  ['CSV import & filtered CSV export', 'Included', 'Supports OfficeRnD, HubSpot, Pipedrive, and generic CSV mappings with staged previews and rollback snapshots.'],
  ['Website lead intake API', 'Requires setup', 'POST /api/webhooks/leads with a hashed workspace ingestion token. Query-string keys are rejected.'],
  ['Twilio SMS & Stripe deposit links', 'Bring your own keys', 'Optional workspace-level credentials stored server-side. Nothing sends without your accounts.'],
  ['Managed cloud hosting, 2-way WMS sync, & AI add-ons', 'Paid services', 'Available separately via managed hosting, implementation, and private integrations (OfficeRnD, Nexudus, Kisi, calendar sync, AI workflows).'],
]

const cardStyle = { background: '#fff', border: '1px solid #e4e4e7', borderRadius: 10, padding: 20 } as const
const linkStyle = { color: '#0f766e', fontWeight: 600 } as const

export default function CommunityEditionPage() {
  const repoHref = publicRepositoryUrl || 'https://github.com/QaliAI/sellspace-community'

  return (
    <main style={{ background: '#fafafa', color: '#18181b', minHeight: '100vh' }}>
      <header className="site-header">
        <a className="brand" href="/" aria-label="SellSpace home">
          <BrandLogo variant="full" tone="dark" size="md" />
        </a>
        <nav aria-label="Community edition">
          <a href="/">Home</a>
          <a href="/demo">Live Demo</a>
          <a href="/coworking-revenue-leak-audit">Revenue Audit</a>
        </nav>
        <a className="button primary small" href="/app">Open CRM</a>
      </header>

      <section style={{ maxWidth: 980, margin: '0 auto', padding: '48px 20px 24px' }}>
        <p style={{ letterSpacing: '0.06em', textTransform: 'uppercase', fontSize: 12, fontWeight: 700, color: '#0f766e' }}>
          Open Source · Apache-2.0
        </p>
        <h1 style={{ fontSize: 'clamp(34px, 4.5vw, 56px)', lineHeight: 1.06, letterSpacing: '-0.03em', margin: '10px 0 14px' }}>
          SellSpace Community
        </h1>
        <p style={{ fontSize: 18, lineHeight: 1.55, maxWidth: 740, color: '#3f3f46' }}>
          The open-source CRM built for coworking and flexible workspace operators. Download, customize, and run it locally or self-host on your own infrastructure under the Apache License 2.0 — with zero software subscription.
        </p>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, marginTop: 20 }}>
          <a className="button primary" href={repoHref} target="_blank" rel="noopener noreferrer">
            View Source on GitHub
          </a>
          <a className="button secondary" href="/demo">
            Try Live Demo
          </a>
        </div>
      </section>

      <section style={{ maxWidth: 980, margin: '0 auto', padding: '16px 20px 40px' }}>
        <h2 style={{ marginTop: 0, fontSize: 22 }}>Self-host free, or let us run it for you</h2>
        <p style={{ maxWidth: 760, color: '#52525b', fontSize: 15 }}>
          Community Edition is free to self-host with no seat fees, paywalls, or email gates. Managed cloud hosting, implementation, and private integrations are offered separately for operators who want turnkey anywhere-access.
        </p>
        <div style={{ display: 'grid', gap: 16, gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))' }}>
          <article style={cardStyle}>
            <h3 style={{ marginTop: 0, fontSize: 16 }}>1. Open Source (Apache-2.0)</h3>
            <p style={{ fontSize: 14, color: '#52525b', lineHeight: 1.5 }}>
              Run SellSpace locally with Docker or on your own Supabase project. Customize the source code and keep full ownership of your database.
            </p>
            <p style={{ marginBottom: 0 }}>
              <a style={linkStyle} href={repoHref} target="_blank" rel="noopener noreferrer">Browse repository</a>
            </p>
          </article>

          <article style={cardStyle}>
            <h3 style={{ marginTop: 0, fontSize: 16 }}>2. Managed Cloud Hosting</h3>
            <p style={{ fontSize: 14, color: '#52525b', lineHeight: 1.5 }}>
              Access your CRM from anywhere without maintaining Docker, Postgres backups, TLS, or upgrades. Includes custom domain and white-labeling.
            </p>
            <p style={{ marginBottom: 0 }}>
              <a style={linkStyle} href={`mailto:${operationsContact}?subject=SellSpace%20Managed%20Cloud`}>Request cloud hosting</a>
            </p>
          </article>

          <article style={cardStyle}>
            <h3 style={{ marginTop: 0, fontSize: 16 }}>3. Implementation &amp; Customizations</h3>
            <p style={{ fontSize: 14, color: '#52525b', lineHeight: 1.5 }}>
              Done-for-you migration from OfficeRnD, Nexudus, or HubSpot, live two-way integrations, AI workflows, and custom operator reporting.
            </p>
            <p style={{ marginBottom: 0 }}>
              <a style={linkStyle} href={`mailto:${operationsContact}?subject=SellSpace%20Implementation`}>Contact {operationsContact}</a>
            </p>
          </article>

          <article style={cardStyle}>
            <h3 style={{ marginTop: 0, fontSize: 16 }}>4. Community &amp; Support</h3>
            <p style={{ fontSize: 14, color: '#52525b', lineHeight: 1.5 }}>
              Bug reports, documentation, and pull requests are welcome. Never include customer records or credentials in public issues.
            </p>
            {fundingUrl ? (
              <p style={{ marginBottom: 0 }}>
                <a style={linkStyle} href={fundingUrl} target="_blank" rel="noopener noreferrer">Sponsor maintenance</a>
              </p>
            ) : (
              <p style={{ marginBottom: 0 }}>
                <a style={linkStyle} href={repoHref} target="_blank" rel="noopener noreferrer">Contribute on GitHub</a>
              </p>
            )}
          </article>
        </div>
      </section>

      <section style={{ maxWidth: 980, margin: '0 auto', padding: '0 20px 64px' }}>
        <h2 style={{ fontSize: 22 }}>Community Edition capabilities</h2>
        <div style={{ overflowX: 'auto', background: '#fff', border: '1px solid #e4e4e7', borderRadius: 10 }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 14 }}>
            <thead>
              <tr style={{ background: '#fafafa' }}>
                <th style={{ textAlign: 'left', padding: 12 }}>Capability</th>
                <th style={{ textAlign: 'left', padding: 12 }}>Availability</th>
                <th style={{ textAlign: 'left', padding: 12 }}>Details</th>
              </tr>
            </thead>
            <tbody>
              {features.map(([name, status, limit]) => (
                <tr key={name}>
                  <td style={{ padding: 12, borderTop: '1px solid #e4e4e7', fontWeight: 600 }}>{name}</td>
                  <td style={{ padding: 12, borderTop: '1px solid #e4e4e7', whiteSpace: 'nowrap' }}>{status}</td>
                  <td style={{ padding: 12, borderTop: '1px solid #e4e4e7', color: '#52525b' }}>{limit}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p style={{ marginTop: 18, fontSize: 14, color: '#52525b' }}>
          Want help finding where inquiries, tours, and proposals stall in your coworking space?{' '}
          <a style={linkStyle} href="/coworking-revenue-leak-audit">Request a free revenue leak audit</a>.
        </p>
      </section>
    </main>
  )
}
