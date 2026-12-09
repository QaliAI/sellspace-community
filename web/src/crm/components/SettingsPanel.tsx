import type { ReactNode } from 'react'
import type { CustomField, IntegrationConnection, Location } from '../types'
import { dashboardWidgetOptions } from '../dashboard/DashboardOverview'

type SettingsPanelProps = {
  currentLocation: Location
  locations: Location[]
  customFields: CustomField[]
  integrationConnections: IntegrationConnection[]
  enabledDashboardWidgets: string[]
  isSandbox?: boolean
  setActiveTab: (tab: string) => void
  setOnboardingStep: (step: number | null) => void
  onToggleDashboardWidget: (widgetId: string, enabled: boolean) => void
}

function StatusPill({ children, tone = 'muted' }: { children: string; tone?: 'muted' | 'ok' | 'warn' | 'accent' }) {
  const cls =
    tone === 'ok'
      ? 'crm-badge tone-ok'
      : tone === 'warn'
        ? 'crm-badge tone-warn'
        : tone === 'accent'
          ? 'crm-badge tone-accent'
          : 'crm-badge tone-muted'

  return <span className={cls}>{children}</span>
}

function SettingsCard({
  title,
  status,
  statusTone,
  description,
  children,
}: {
  title: string
  status: string
  statusTone?: 'muted' | 'ok' | 'warn' | 'accent'
  description: string
  children: ReactNode
}) {
  return (
    <section className="crm-panel">
      <div className="crm-panel-head">
        <h3>{title}</h3>
        <StatusPill tone={statusTone}>{status}</StatusPill>
      </div>
      <div className="crm-panel-body" style={{ display: 'grid', gap: '12px' }}>
        <p style={{ margin: 0, fontSize: '12.5px', color: 'var(--c-text-3)', lineHeight: 1.45 }}>{description}</p>
        {children}
      </div>
    </section>
  )
}

export function SettingsPanel({
  currentLocation,
  locations,
  integrationConnections,
  enabledDashboardWidgets,
  isSandbox = false,
  setActiveTab,
  setOnboardingStep,
  onToggleDashboardWidget,
}: SettingsPanelProps) {
  const configuredCount = integrationConnections.filter(c => c.status === 'Connected').length

  return (
    <div style={{ display: 'grid', gap: '16px' }}>
      <div className="crm-page-head">
        <div>
          <h2>Workspace Settings</h2>
          <p>
            {isSandbox
              ? 'Sample workspace settings. Changes here stay in this browser and are not saved to a database.'
              : 'Manage your location profile, dashboard modules, team access, integrations, and data portability.'}
          </p>
        </div>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: '14px' }}>
        <SettingsCard
          title="Workspace profile"
          status={isSandbox ? 'Sample workspace' : 'Active'}
          statusTone={isSandbox ? 'warn' : 'ok'}
          description="Active center identity displayed across leads, tours, and quotes."
        >
          <div style={{ display: 'grid', gap: '4px', fontSize: '13px', color: 'var(--c-text)' }}>
            <strong>{currentLocation.name}</strong>
            <span style={{ color: 'var(--c-text-2)' }}>{currentLocation.market || 'Market not set'}</span>
            {currentLocation.address ? (
              <span style={{ color: 'var(--c-text-3)', fontSize: '12px' }}>{currentLocation.address}</span>
            ) : null}
          </div>
          <div>
            <button type="button" className="button small" onClick={() => setOnboardingStep(1)}>
              Edit workspace setup
            </button>
          </div>
        </SettingsCard>

        <SettingsCard
          title="Locations"
          status={`${locations.length} ${locations.length === 1 ? 'location' : 'locations'}`}
          description="Switch locations from the sidebar or add another site to track multi-location demand."
        >
          <div style={{ display: 'grid', gap: '8px' }}>
            {locations.map(location => (
              <div
                key={location.id}
                style={{
                  border: '1px solid var(--c-border)',
                  borderRadius: 'var(--c-radius)',
                  padding: '8px 10px',
                  fontSize: '12.5px',
                  background: location.id === currentLocation.id ? 'var(--c-canvas)' : '#fff',
                }}
              >
                <strong style={{ color: 'var(--c-text)' }}>{location.name}</strong>
                <span style={{ display: 'block', color: 'var(--c-text-3)', marginTop: '2px' }}>
                  {location.market || 'No market specified'}
                </span>
              </div>
            ))}
          </div>
          <div>
            <button type="button" className="button small" onClick={() => setOnboardingStep(1)}>
              + Add location
            </button>
          </div>
        </SettingsCard>

        <SettingsCard
          title="Team & access"
          status="Owner · Admin · Operator"
          statusTone="accent"
          description="Invite teammates with single-use links, manage roles, and switch between workspaces."
        >
          <p style={{ margin: 0, fontSize: '12px', color: 'var(--c-text-3)', lineHeight: 1.45 }}>
            Owners manage credentials and member roles. Admins manage intake keys and invitations. Operators work leads, tours, proposals, and spaces.
          </p>
          <div>
            <button type="button" className="button small" onClick={() => setActiveTab('team')}>
              Manage team
            </button>
          </div>
        </SettingsCard>

        <SettingsCard
          title="Integrations & webhooks"
          status={configuredCount ? `${configuredCount} configured` : 'CSV & Webhook ready'}
          description="Configure website lead intake keys, outbound webhooks, and optional Twilio or Stripe credentials."
        >
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
            <button type="button" className="button small" onClick={() => setActiveTab('integrations')}>
              Open integrations
            </button>
            <button type="button" className="button small" onClick={() => setActiveTab('migration')}>
              Import CSV data
            </button>
          </div>
        </SettingsCard>

        <SettingsCard
          title="Dashboard modules"
          status="Saved in browser"
          statusTone="ok"
          description="Choose which operational sections appear on your Today dashboard."
        >
          <div style={{ display: 'grid', gap: '6px' }}>
            {dashboardWidgetOptions.map(widget => {
              const isChecked = enabledDashboardWidgets.includes(widget.id)

              return (
                <label
                  key={widget.id}
                  style={{
                    display: 'flex',
                    alignItems: 'flex-start',
                    gap: '8px',
                    border: '1px solid var(--c-border)',
                    borderRadius: 'var(--c-radius)',
                    padding: '8px 10px',
                    cursor: 'pointer',
                  }}
                >
                  <input
                    type="checkbox"
                    data-widget-id={widget.id}
                    checked={isChecked}
                    onChange={event => onToggleDashboardWidget(widget.id, event.target.checked)}
                    style={{ marginTop: '2px' }}
                  />
                  <span style={{ display: 'grid', gap: '2px' }}>
                    <strong style={{ fontSize: '12.5px', color: 'var(--c-text)' }}>{widget.label}</strong>
                    <span style={{ fontSize: '11.5px', color: 'var(--c-text-3)', lineHeight: 1.35 }}>{widget.description}</span>
                  </span>
                </label>
              )
            })}
          </div>
        </SettingsCard>

        <SettingsCard
          title="SellSpace Community Edition"
          status="Apache-2.0"
          statusTone="ok"
          description="Self-hosted open-source CRM for coworking operators. Your data stays in your Postgres database."
        >
          <p style={{ margin: 0, fontSize: '12px', color: 'var(--c-text-3)', lineHeight: 1.5 }}>
            Need managed cloud hosting, data migration from OfficeRnD or Nexudus, live two-way integrations, or custom workflows?
          </p>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
            <a className="button small" href="/community" target="_blank" rel="noopener noreferrer">
              Community Edition & Cloud
            </a>
            <a className="button small" href="mailto:ops@sellspace.ai">
              Contact implementation team
            </a>
          </div>
        </SettingsCard>
      </div>
    </div>
  )
}
