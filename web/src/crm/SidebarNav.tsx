import { Icons } from './icons'

export interface SidebarNavProps {
  activeTab: string
  setActiveTab: (tab: string) => void
  setSelectedLeadId: (id: string | null) => void
  activeLeadsCount: number
  onNavigate?: () => void
}

type SidebarItem = {
  id: string
  label: string
  icon: keyof typeof Icons
  badge?: number
}

type SidebarSection = {
  label: string
  items: SidebarItem[]
}

export function SidebarNav({ activeTab, setActiveTab, setSelectedLeadId, activeLeadsCount, onNavigate }: SidebarNavProps) {
  const sections: SidebarSection[] = [
    {
      label: 'Sales',
      items: [
        { id: 'home', label: 'Dashboard', icon: 'Dashboard' },
        { id: 'leads', label: 'Leads', icon: 'Leads', badge: activeLeadsCount },
        { id: 'pipeline', label: 'Pipeline', icon: 'Pipeline' },
        { id: 'tours', label: 'Tours', icon: 'Tours' },
      ],
    },
    {
      label: 'Space',
      items: [
        { id: 'inventory', label: 'Spaces', icon: 'Space' },
      ],
    },
    {
      label: 'Workspace',
      items: [
        { id: 'team', label: 'Team', icon: 'Team' },
        { id: 'migration', label: 'Import & Migration', icon: 'Import' },
        { id: 'integrations', label: 'Integrations', icon: 'Integrations' },
        { id: 'settings', label: 'Settings', icon: 'Settings' },
      ],
    },
  ]

  return (
    <nav className="sidebar-nav" aria-label="Sections">
      {sections.map(section => (
        <div key={section.label} className="crm-nav-section">
          <span className="crm-nav-label">{section.label}</span>

          {section.items.map(item => {
            const Icon = Icons[item.icon]
            const isActive = activeTab === item.id

            return (
              <button
                key={item.id}
                type="button"
                className={`nav-item ${isActive ? 'active' : ''}`}
                aria-label={item.label}
                aria-current={isActive ? 'page' : undefined}
                onClick={() => {
                  setActiveTab(item.id)
                  setSelectedLeadId(null)
                  onNavigate?.()
                }}
              >
                <Icon />
                <span>{item.label}</span>
                {item.badge && item.badge > 0 ? (
                  <span className="crm-nav-count" aria-hidden="true">{item.badge}</span>
                ) : null}
              </button>
            )
          })}
        </div>
      ))}
    </nav>
  )
}
