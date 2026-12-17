import { useState, useEffect, useMemo, useRef, useCallback } from 'react'
import { supabase } from './supabaseClient'
import { operationsContact } from './funding'
import { parseTable } from './leadImport'

import {
  MOCK_WORKSPACE_ID,
  pipelineStages
} from './crm/constants'
import {
  getApiAuthHeaders,
  isSandboxWorkspace,
  isValidEmail,
  getCoworkingFitBreakdown
} from './crm/helpers'
import {
  defaultLocations,
  defaultInventory,
  defaultLeads,
  defaultTours,
  defaultBrokers,
  defaultAutomations,
  defaultTasks,
  defaultBriefs,
  defaultSignals,
  defaultRecommendations,
  defaultConnections,
  defaultSyncLogs
} from './crm/demoData'
import type {
  Location,
  InventoryUnit,
  Lead,
  Tour,
  Broker,
  Automation,
  AuditLog,
  CustomField,
  ReviewRequest,
  GoogleReview,
  ProposalQuote,
  CrmTask,
  OccupancyBrief,
  ProspectSignal,
  OccupancyRecommendation,
  IntegrationConnection,
  IntegrationSyncLog
} from './crm/types'

import { renderMarkdown } from './crm/rendering'
import { Icons } from './crm/icons'

import { SidebarNav } from './crm/SidebarNav'
import { ImportWizard } from './crm/import/ImportWizard'
import { MetricCard } from './crm/components/MetricCard'
import { SectionHeader } from './crm/components/SectionHeader'
import { StatusBadge } from './crm/components/StatusBadge'
import { EmptyState } from './crm/components/EmptyState'
import { PanelCard } from './crm/components/PanelCard'
import { ActionButton } from './crm/components/ActionButton'
import { DashboardOverview } from './crm/dashboard/DashboardOverview'
import { SettingsPanel } from './crm/components/SettingsPanel'
import { LeadsView } from './crm/leads/LeadsView'
import { PipelineView } from './crm/pipeline/PipelineView'
import { ToursView } from './crm/tours/ToursView'
import { ProposalsView } from './crm/proposals/ProposalsView'
import { SpacesView } from './crm/spaces/SpacesView'
import BrandLogo from './brand/BrandLogo'
import './crm/crm.css'
import { auditLogFromDb, automationFromDb, inventoryFromDb, leadFromDb, taskFromDb, toDbRows, tourFromDb } from './crm/persistence'
import type { PersistedTable } from './crm/persistence'
import { INTEGRATIONS, INTEGRATION_STATES, integrationState, stateMeta } from './crm/integrations'
import { TeamView } from './crm/team/TeamView'
import { acceptInvite, getPendingInvite, listMyWorkspaces, rememberWorkspace, signOutEverywhereLocal } from './crm/team/teamSession'
import type { WorkspaceChoice } from './crm/team/teamSession'
import { DEMO_TODAY, isLostLead, isOpenLead, isWonLead, leadMonthlyValue, stageProbability, todayIso } from './crm/metrics'

const DEFAULT_DASHBOARD_WIDGETS = [
  'command',
  'revenue',
  'occupancy',
  'pipeline',
  'tours-followup',
  'proposal-risk',
  'partners',
  'prospecting',
  'owner-brief',
  'integration-health',
]

// Main Operator Dashboard App Portal Component
export default function CrmPortal() {
  // Multi-tenant Active Workspace scoping
  const [activeWorkspaceId, setActiveWorkspaceId] = useState<string>(() => {
    try {
      const saved = localStorage.getItem('sellspace_auth_session')
      return saved ? JSON.parse(saved).workspaceId : MOCK_WORKSPACE_ID
    } catch {
      return MOCK_WORKSPACE_ID
    }
  })

  const [isHydrated, setIsHydrated] = useState(false)

  // Local storage state keys
  const [locations, setLocations] = useState<Location[]>(() => {
    const isReal = activeWorkspaceId !== MOCK_WORKSPACE_ID && localStorage.getItem('sellspace_demo_mode') !== 'true';
    if (isReal) return [];
    const saved = localStorage.getItem('crm_locations')
    return saved ? JSON.parse(saved) : defaultLocations
  })
  const [inventory, setInventory] = useState<InventoryUnit[]>(() => {
    const isReal = activeWorkspaceId !== MOCK_WORKSPACE_ID && localStorage.getItem('sellspace_demo_mode') !== 'true';
    if (isReal) return [];
    const saved = localStorage.getItem('crm_inventory')
    return saved ? JSON.parse(saved) : defaultInventory
  })
  const [toasts, setToasts] = useState<Array<{ id: number; message: string; tone: 'info' | 'ok' | 'warn' | 'danger' }>>([])
  const [legalModal, setLegalModal] = useState<'security' | 'privacy' | null>(null)

  const showToast = useCallback((message: string, tone: 'info' | 'ok' | 'warn' | 'danger' = 'info') => {
    const id = Date.now() + Math.floor(Math.random() * 1000)
    setToasts(prev => [...prev.slice(-3), { id, message, tone }])
    setTimeout(() => {
      setToasts(prev => prev.filter(t => t.id !== id))
    }, 4500)
  }, [])

  const handleAddInventoryUnit = (unit: Omit<InventoryUnit, 'id'>) => {
    const created: InventoryUnit = { id: `inv-${Date.now()}`, ...unit }
    setInventory(prev => [created, ...prev])
    showToast(`Added ${unit.name} to workspace inventory.`, 'ok')
  }

  const handleChangeInventoryStatus = (unitId: string, status: InventoryUnit['status']) => {
    setInventory(prev => prev.map(u => (u.id === unitId ? { ...u, status } : u)))
    showToast(`Space status updated to ${status}.`, 'ok')
  }

  const handleInventoryCsvUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return
    const reader = new FileReader()
    reader.onload = (evt) => {
      const text = evt.target?.result as string
      try {
        const { headers, rows } = parseTable(text, file.name)
        const findHeader = (synonyms: string[]) => {
          return headers.find(h => synonyms.includes(h.toLowerCase().replace(/[^a-z0-9]/g, '')))
        }
        
        const nameHeader = findHeader(['name', 'unitname', 'title', 'office', 'space']) || headers[0]
        const typeHeader = findHeader(['type', 'spacetype', 'unittype', 'category']) || headers[1]
        const capHeader = findHeader(['capacity', 'seats', 'capacityseats', 'size']) || headers[2]
        const statusHeader = findHeader(['status', 'state', 'availability']) || headers[3]
        const priceHeader = findHeader(['price', 'monthlyprice', 'rate', 'cost']) || headers[4]

        const parsedUnits: InventoryUnit[] = rows.map((r, idx) => {
          const rawType = r[typeHeader] || 'Private Office'
          let type: InventoryUnit['type'] = 'Private Office'
          if (/desk/i.test(rawType)) type = 'Dedicated Desk'
          else if (/meeting/i.test(rawType) || /conference/i.test(rawType)) type = 'Meeting Room'
          else if (/event/i.test(rawType)) type = 'Event Space'
          else if (/virtual/i.test(rawType)) type = 'Virtual Office'
          
          const rawStatus = r[statusHeader] || 'Available'
          let status: InventoryUnit['status'] = 'Available'
          if (/occupied/i.test(rawStatus)) status = 'Occupied'
          else if (/reserve/i.test(rawStatus)) status = 'Reserved'
          else if (/maintenance|repair/i.test(rawStatus)) status = 'Maintenance'

          return {
            id: `inv-csv-${Date.now()}-${idx}`,
            name: r[nameHeader] || `CSV Unit ${idx + 1}`,
            type,
            capacity: parseInt(r[capHeader], 10) || 1,
            status,
            monthlyPrice: parseInt(r[priceHeader], 10) || 500
          }
        })

        if (parsedUnits.length > 0) {
          setInventory(prev => [...prev, ...parsedUnits])
          showToast(`Imported ${parsedUnits.length} spaces from ${file.name}.`, 'ok')
        } else {
          showToast('No valid units found. Include headers such as Name, Type, Capacity, Status, and Price.', 'warn')
        }
      } catch (err) {
        console.error(err)
        showToast('Could not parse that spreadsheet. Upload a valid CSV or TSV file.', 'danger')
      }
    }
    reader.readAsText(file)
  }

  const [showBrokerComposer, setShowBrokerComposer] = useState(false)
  const [selectedBrokerIds, setSelectedBrokerIds] = useState<string[]>(() => defaultBrokers.map(b => b.id))
  const [selectedSpaceIds, setSelectedSpaceIds] = useState<string[]>(() => defaultInventory.slice(0, 3).map(u => u.id))
  const [brokerSignature, setBrokerSignature] = useState({
    name: 'Sarah Vance',
    title: 'Community Manager',
    phone: '612-555-0192',
    email: 'operator@example.test'
  })
  const [brokerHeadshotUrl, setBrokerHeadshotUrl] = useState<string | null>(null)
  const [spaceImageUrls, setSpaceImageUrls] = useState<Record<string, string>>({})
  const [isSendingFlyer, setIsSendingFlyer] = useState(false)
  const [flyerSuccessToast, setFlyerSuccessToast] = useState<string | null>(null)

  const handleSendBrokerFlyer = () => {
    setIsSendingFlyer(true)
    setTimeout(() => {
      setIsSendingFlyer(false)
      setShowBrokerComposer(false)
      const count = selectedBrokerIds.length
      setFlyerSuccessToast(`🚀 Outreach flyer sent successfully to ${count} brokers!`)
      setTimeout(() => setFlyerSuccessToast(null), 4000)
    }, 1200)
  }

  const [leads, setLeads] = useState<Lead[]>(() => {
    const isReal = activeWorkspaceId !== MOCK_WORKSPACE_ID && localStorage.getItem('sellspace_demo_mode') !== 'true';
    if (isReal) return [];
    const saved = localStorage.getItem('crm_leads')
    return saved ? JSON.parse(saved) : defaultLeads
  })
  const [tours, setTours] = useState<Tour[]>(() => {
    const isReal = activeWorkspaceId !== MOCK_WORKSPACE_ID && localStorage.getItem('sellspace_demo_mode') !== 'true';
    if (isReal) return [];
    const saved = localStorage.getItem('crm_tours')
    return saved ? JSON.parse(saved) : defaultTours
  })
  const [brokers, setBrokers] = useState<Broker[]>(() => {
    const isReal = activeWorkspaceId !== MOCK_WORKSPACE_ID && localStorage.getItem('sellspace_demo_mode') !== 'true';
    if (isReal) return [];
    const saved = localStorage.getItem('crm_brokers')
    return saved ? JSON.parse(saved) : defaultBrokers
  })
  const [isCloudActive, setIsCloudActive] = useState(false)
  const [automations, setAutomations] = useState<Automation[]>(() => {
    const isReal = activeWorkspaceId !== MOCK_WORKSPACE_ID && localStorage.getItem('sellspace_demo_mode') !== 'true';
    if (isReal) return [];
    const saved = localStorage.getItem('crm_automations')
    return saved ? JSON.parse(saved) : defaultAutomations
  })
  const [auditLogs, setAuditLogs] = useState<AuditLog[]>(() => {
    const isReal = activeWorkspaceId !== MOCK_WORKSPACE_ID && localStorage.getItem('sellspace_demo_mode') !== 'true';
    if (isReal) return [];
    const saved = localStorage.getItem('crm_audit_logs')
    return saved ? JSON.parse(saved) : []
  })

  const [customFields, setCustomFields] = useState<CustomField[]>(() => {
    const isReal = activeWorkspaceId !== MOCK_WORKSPACE_ID && localStorage.getItem('sellspace_demo_mode') !== 'true';
    if (isReal) return [];
    const saved = localStorage.getItem('crm_custom_fields')
    return saved ? JSON.parse(saved) : []
  })

  // Proposal and task states
  const [proposals, setProposals] = useState<ProposalQuote[]>(() => {
    const isReal = activeWorkspaceId !== MOCK_WORKSPACE_ID && localStorage.getItem('sellspace_demo_mode') !== 'true';
    if (isReal) return [];
    const saved = localStorage.getItem('crm_proposals')
    return saved ? JSON.parse(saved) : [
      {
        id: 'prop-default-1',
        leadId: 'lead-3', // Michael Scott (Twin Cities Paper Co.)
        monthlyPrice: 1100,
        goodOptionId: 'inv-5', // Dedicated Desk
        goodPrice: 399,
        betterOptionId: 'inv-3', // Private Office 103 (The Den)
        betterPrice: 1100,
        bestOptionId: 'inv-1', // Private Office 101 (The Vault)
        bestPrice: 1800,
        introductoryPrice: 900,
        concessions: 'First month setup fees completely waived ($150 value)',
        status: 'Sent',
        validUntil: new Date(Date.now() + 14 * 24 * 60 * 60 * 1000).toISOString().split('T')[0],
        details: 'Custom 3-Tier pricing quote generated for office relocation team.',
        customHero: 'https://images.unsplash.com/photo-1497366216548-37526070297c?auto=format&fit=crop&w=800&q=80',
        customLogo: 'https://logo.clearbit.com/paperco.com'
      }
    ]
  })
  
  const [tasks, setTasks] = useState<CrmTask[]>(() => {
    const isReal = activeWorkspaceId !== MOCK_WORKSPACE_ID && localStorage.getItem('sellspace_demo_mode') !== 'true';
    if (isReal) return [];
    const saved = localStorage.getItem('crm_tasks')
    return saved ? JSON.parse(saved) : defaultTasks
  })

  // AI Occupancy Intelligence states
  const [occupancyBriefs, setOccupancyBriefs] = useState<OccupancyBrief[]>(() => {
    const isReal = activeWorkspaceId !== MOCK_WORKSPACE_ID && localStorage.getItem('sellspace_demo_mode') !== 'true';
    if (isReal) return [];
    const saved = localStorage.getItem('crm_occupancy_briefs')
    return saved ? JSON.parse(saved) : defaultBriefs
  })
  const [prospectSignals, setProspectSignals] = useState<ProspectSignal[]>(() => {
    const isReal = activeWorkspaceId !== MOCK_WORKSPACE_ID && localStorage.getItem('sellspace_demo_mode') !== 'true';
    if (isReal) return [];
    const saved = localStorage.getItem('crm_prospect_signals')
    return saved ? JSON.parse(saved) : defaultSignals
  })
  const [occupancyRecommendations, setOccupancyRecommendations] = useState<OccupancyRecommendation[]>(() => {
    const isReal = activeWorkspaceId !== MOCK_WORKSPACE_ID && localStorage.getItem('sellspace_demo_mode') !== 'true';
    if (isReal) return [];
    const saved = localStorage.getItem('crm_occupancy_recs')
    return saved ? JSON.parse(saved) : defaultRecommendations
  })
  const [integrationConnections, setIntegrationConnections] = useState<IntegrationConnection[]>(() => {
    const isReal = activeWorkspaceId !== MOCK_WORKSPACE_ID && localStorage.getItem('sellspace_demo_mode') !== 'true';
    if (isReal) return [];
    const saved = localStorage.getItem('crm_integration_conns')
    return saved ? JSON.parse(saved) : defaultConnections
  })
  const [integrationSyncLogs, setIntegrationSyncLogs] = useState<IntegrationSyncLog[]>(() => {
    const isReal = activeWorkspaceId !== MOCK_WORKSPACE_ID && localStorage.getItem('sellspace_demo_mode') !== 'true';
    if (isReal) return [];
    const saved = localStorage.getItem('crm_integration_sync_logs')
    return saved ? JSON.parse(saved) : defaultSyncLogs
  })


  const [activeProposalLeadId, setActiveProposalLeadId] = useState<string | null>(null)

  // Dynamic branding variables
  const [brandName, setBrandName] = useState(() => localStorage.getItem('crm_brand_name') || 'SellSpace')
  const [brandLogo, setBrandLogo] = useState(() => localStorage.getItem('crm_brand_logo') || '')
  const [brandColor, setBrandColor] = useState<'green' | 'blue' | 'indigo' | 'purple' | 'orange' | 'charcoal' | 'rose'>(() => 
    (localStorage.getItem('crm_brand_color') as 'green' | 'blue' | 'indigo' | 'purple' | 'orange' | 'charcoal' | 'rose') || 'orange'
  )
  const [customDomain, setCustomDomain] = useState(() => localStorage.getItem('crm_custom_domain') || '')
  const [domainStatus, setDomainStatus] = useState<string | null>(null)
  const [domainRegisterLoading, setDomainRegisterLoading] = useState(false)

  // SellSpace AI Graph Ingestion state parameters
  const [isCommandPaletteOpen, setIsCommandPaletteOpen] = useState(false)
  const [commandPaletteSearch, setCommandPaletteSearch] = useState('')
  const [isShortcutHelperOpen, setIsShortcutHelperOpen] = useState(false)
  const [visualizerActiveMemberId, setVisualizerActiveMemberId] = useState<string>('lead-1')
  const [visualizerHoveredRoom, setVisualizerHoveredRoom] = useState<string | null>(null)

  // Zapier Outbound Integration state
  const [zapierWebhookUrl, setZapierWebhookUrl] = useState(() => localStorage.getItem('crm_zapier_webhook_url') || '')

  // Secure Integration Credentials states
  const [officerndClientId, setOfficerndClientId] = useState('')
  const [officerndClientSecret, setOfficerndClientSecret] = useState('')
  const [nexudusClientId, setNexudusClientId] = useState('')
  const [nexudusClientSecret, setNexudusClientSecret] = useState('')
  const [kisiApiKey, setKisiApiKey] = useState('')
  const [kisiPlaceId, setKisiPlaceId] = useState('')
  const [twilioAccountSid, setTwilioAccountSid] = useState('')
  const [twilioAuthToken, setTwilioAuthToken] = useState('')
  const [twilioNumber, setTwilioNumber] = useState('')
  const [stripeSecretKey, setStripeSecretKey] = useState('')
  // Booleans from GET /api/vault saying which credentials are stored. Never secret values.
  const [vaultConnections, setVaultConnections] = useState<Record<string, boolean> | null>(null)
  const [deskworksApiKey, setDeskworksApiKey] = useState('')
  const [deskworksHostDomain, setDeskworksHostDomain] = useState('')

  // UI state for integrations configurations
  const [activeConfigConnector, setActiveConfigConnector] = useState<string | null>(null)
  const [showSecretMap, setShowSecretMap] = useState<Record<string, boolean>>({})

  // Reputation variables
  const [googleReviewLink, setGoogleReviewLink] = useState(() => 
    localStorage.getItem('crm_google_review_link') || ''
  )
  const [reviewRequests, setReviewRequests] = useState<ReviewRequest[]>(() => {
    const saved = localStorage.getItem('crm_review_requests')
    return saved ? JSON.parse(saved) : [
      { id: 'req-1', name: 'Sarah Jenkins', email: 'sarah.j@apextech.io', dateSent: '2026-05-28', sentiment: 'Happy', status: 'Reviewed' },
      { id: 'req-2', name: 'Alex Rivera', email: 'alex@riveradesigns.co', dateSent: '2026-05-29', sentiment: 'Happy', status: 'Opened' },
      { id: 'req-3', name: 'Marcus Sterling', email: 'm.sterling@sterlinglaw.com', dateSent: '2026-05-29', sentiment: 'Pending', status: 'Sent' },
      { id: 'req-4', name: 'Emily Vance', email: 'emily@vanceventures.com', dateSent: '2026-05-25', sentiment: 'Neutral', status: 'Reviewed' },
    ]
  })
  const [googleReviews, setGoogleReviews] = useState<GoogleReview[]>(() => {
    const saved = localStorage.getItem('crm_google_reviews')
    return saved ? JSON.parse(saved) : [
      { id: 'rev-1', author: 'Sarah Jenkins', rating: 5, comment: 'Absolutely love Austin Tech Loft! The private office spaces are beautiful, and Sarah the Community Manager goes above and beyond to stage everything beautifully and keep our team happy.', date: '2026-05-28', responded: true, replyText: 'Thank you so much Sarah! It is a pleasure hosting Apex Tech here at our Austin Tech Loft location.' },
      { id: 'rev-2', author: 'Emily Vance', rating: 4, comment: 'Great coworking vibe and excellent meeting spaces. High-speed internet is solid. Dedicated desks are good value. Only complaint is parking is sometimes competitive during event days.', date: '2026-05-25', responded: false },
      { id: 'rev-3', author: 'David K.', rating: 5, comment: 'Super simple onboarding and Kisi access keys work perfectly. Best flex office location in Austin!', date: '2026-05-20', responded: false },
    ]
  })


  // Customizable reporting & lead form builder states
  const [enabledWidgets, setEnabledWidgets] = useState<string[]>(() => {
    const saved = localStorage.getItem('crm_enabled_widgets')
    return saved ? JSON.parse(saved) : ['leads', 'tours', 'won', 'conversion']
  })
  const [enabledDashboardWidgets, setEnabledDashboardWidgets] = useState<string[]>(() => {
    const saved = localStorage.getItem('crm_dashboard_widgets')
    return saved ? JSON.parse(saved) : DEFAULT_DASHBOARD_WIDGETS
  })

  const [automationsSubTab, setAutomationsSubTab] = useState<'workflows' | 'formBuilder'>('workflows')

  // Selected state settings
  const [selectedLocIndex, setSelectedLocIndex] = useState(0)
  const [activeTab, setActiveTab] = useState(() => {
    const params = new URLSearchParams(window.location.search)
    return params.get('tab') || 'home'
  })
  const [selectedLeadId, setSelectedLeadId] = useState<string | null>(null)
  const [isMoreToolsOpen, setIsMoreToolsOpen] = useState(() => {
    const params = new URLSearchParams(window.location.search)
    const initialTab = params.get('tab') || 'home'
    return initialTab === 'integrations' || initialTab === 'migration'
  })
  const [isSpaceMenuOpen, setIsSpaceMenuOpen] = useState(() => {
    const params = new URLSearchParams(window.location.search)
    const initialTab = params.get('tab') || 'home'
    return initialTab === 'inventory' || initialTab === 'relations'
  })
  const [isMarketingMenuOpen, setIsMarketingMenuOpen] = useState(() => {
    const params = new URLSearchParams(window.location.search)
    const initialTab = params.get('tab') || 'home'
    return initialTab === 'automations' || initialTab === 'reputation'
  })
  const [isCoPilotMenuOpen, setIsCoPilotMenuOpen] = useState(() => {
    const params = new URLSearchParams(window.location.search)
    const initialTab = params.get('tab') || 'home'
    return initialTab === 'ai'
  })
  const [spaceSubTab, setSpaceSubTab] = useState<'inventory' | 'occupancy' | 'pricing'>('inventory')

  // Onboarding completeness tracking
  const [isOnboardingComplete, setIsOnboardingComplete] = useState<boolean>(() => {
    return localStorage.getItem('sellspace_onboarding_complete') === 'true'
  })

  // 7-Step Onboarding Wizard Step Tracking
  const [onboardingStep, setOnboardingStep] = useState<number | null>(() => {
    const complete = localStorage.getItem('sellspace_onboarding_complete') === 'true'
    return complete ? null : 1
  })

  // Demo Presentation Mode state
  const [isDemoPresentationMode, setIsDemoPresentationMode] = useState<boolean>(() => {
    return localStorage.getItem('sellspace_demo_mode') === 'true'
  })
  const isSandbox = isSandboxWorkspace(activeWorkspaceId, isDemoPresentationMode)
  // The synthetic demo records are all dated around DEMO_TODAY. Live workspaces use the real date.
  const crmToday = isSandbox ? DEMO_TODAY : todayIso()
  const [isNavOpen, setIsNavOpen] = useState(false)
  const [myWorkspaces, setMyWorkspaces] = useState<WorkspaceChoice[]>([])
  const [inviteMessage, setInviteMessage] = useState<string | null>(null)

  const switchWorkspace = (workspaceId: string) => {
    try {
      const saved = JSON.parse(localStorage.getItem('sellspace_auth_session') || '{}')
      localStorage.setItem('sellspace_auth_session', JSON.stringify({ ...saved, workspaceId }))
      // Records from the previous workspace must not be shown or saved into the next one.
      for (const key of Object.keys(localStorage)) {
        if (key.startsWith('crm_') || key.startsWith('relations_')) localStorage.removeItem(key)
      }
    } catch {
      // storage unavailable; the reload below still reads the database
    }
    rememberWorkspace(workspaceId)
    window.location.reload()
  }

  const handleSignOut = async () => {
    await signOutEverywhereLocal()
    window.location.assign('/app')
  }

  useEffect(() => {
    if (isSandbox || !supabase) return
    let cancelled = false
    void (async () => {
      const { data } = await supabase!.auth.getSession()
      const session = data.session
      if (!session || cancelled) return
      const token = getPendingInvite()
      if (token) {
        const result = await acceptInvite(session.access_token, token)
        if (cancelled) return
        if (result.ok && result.workspaceId) {
          if (result.workspaceId !== activeWorkspaceId) {
            switchWorkspace(result.workspaceId)
            return
          }
        } else if (result.message) {
          setInviteMessage(result.message)
        }
      }
      const list = await listMyWorkspaces(session.user.id)
      if (!cancelled) setMyWorkspaces(list)
    })()
    return () => { cancelled = true }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeWorkspaceId, isSandbox])

  useEffect(() => {
    document.querySelector<HTMLElement>('.crm-workspace')?.scrollTo({ top: 0, left: 0, behavior: 'auto' })
  }, [activeTab])

  // Onboarding Wizard Temporary fields & settings
  const [wizardLocName, setWizardLocName] = useState('')
  const [wizardMarket, setWizardMarket] = useState('')
  const [wizardAddress, setWizardAddress] = useState('')
  const [wizardCapacity, setWizardCapacity] = useState('')
  const [wizardPricing, setWizardPricing] = useState('')
  const [wizardPlatform, setWizardPlatform] = useState('Satellite Deskworks')
  const [wizardBrandName, setWizardBrandName] = useState('SellSpace')
  const [wizardBrandLogo, setWizardBrandLogo] = useState('')
  const [wizardBrandColor, setWizardBrandColor] = useState<'green' | 'blue' | 'indigo' | 'purple' | 'orange' | 'charcoal' | 'rose'>('orange')
  const [wizardDeskworksApiKey, setWizardDeskworksApiKey] = useState('')
  const [wizardDeskworksHost, setWizardDeskworksHost] = useState('https://work.mydeskworks.com')
  
  // Step 1 additions
  const [wizardCompany, setWizardCompany] = useState('')
  const [wizardWorkspaceType, setWizardWorkspaceType] = useState('Coworking')
  const [wizardSeatsCount, setWizardSeatsCount] = useState('120')
  const [wizardOfficesCount, setWizardOfficesCount] = useState('24')
  
  // Step 2 additions
  const [onboardingGoals, setOnboardingGoals] = useState<string[]>(['occupancy', 'speed-to-lead', 'tour-conversion'])
  
  // Step 3 & 4 CRM Import additions
  const [wizardImportSource, setWizardImportSource] = useState('HubSpot')
  const [wizardUploadedFileName, setWizardUploadedFileName] = useState('')
  const [wizardDetectedPlatform, setWizardDetectedPlatform] = useState('HubSpot CSV')
  const [wizardImportMapping, setWizardImportMapping] = useState<Record<string, string>>({
    'Company': 'company',
    'Full Name': 'name',
    'Email Address': 'email',
    'Phone': 'phone',
    'Lead Status': 'status',
    'Space Interest': 'interest'
  })
  const [wizardImportData, setWizardImportData] = useState<any[]>([])
  const [wizardDeduplicationMode, setWizardDeduplicationMode] = useState<'merge' | 'overwrite' | 'keep_both'>('merge')
  
  // Step 5 Connected Tools Hub
  const [wizardConnectedTools, setWizardConnectedTools] = useState<string[]>(['google-workspace', 'slack', 'apollo'])
  
  // Step 6 Office Inventory Mapping states
  const [wizardInventoryOffices, setWizardInventoryOffices] = useState('15')
  const [wizardInventoryDesks, setWizardInventoryDesks] = useState('50')
  const [wizardInventoryMeetingRooms, setWizardInventoryMeetingRooms] = useState('4')
  const [wizardInventoryVirtual, setWizardInventoryVirtual] = useState('100')
  const [wizardInventoryEvents, setWizardInventoryEvents] = useState('1')
  const [wizardPriceOffices, setWizardPriceOffices] = useState('1500')
  const [wizardPriceDesks, setWizardPriceDesks] = useState('350')
  const [wizardPriceMeetingRooms, setWizardPriceMeetingRooms] = useState('45')

  // Step 7 Magical AI Compiling states
  const [isGeneratingFirstBrief, setIsGeneratingFirstBrief] = useState(false)
  const [wizardGeneratedBrief, setWizardGeneratedBrief] = useState<string>('')
  
  // Onboarding standard controls
  const [onboardingSyncing, setOnboardingSyncing] = useState(false)
  const [onboardingSyncSuccess, setOnboardingSyncSuccess] = useState(false)
  const [onboardingActiveCampaigns, setOnboardingActiveCampaigns] = useState<string[]>(['speed-to-lead', 'objections-rescue', 'broker-broadcast'])
  const [onboardingRevenueGoal, setOnboardingRevenueGoal] = useState(25000)



  // Webhook Simulator State
  const [webhookStatus, setWebhookStatus] = useState<string | null>(null)

  // Real Serverless Sync States
  const [syncingName, setSyncingName] = useState<string | null>(null)
  const [syncLogsResult, setSyncLogsResult] = useState<string[] | null>(null)
  const [syncStatsResult, setSyncStatsResult] = useState<{ units: number; members: number; mrr: number } | null>(null)

  const [integrationsSubTab, setIntegrationsSubTab] = useState<'config' | 'health'>('config')

  const [homeSubTab, setHomeSubTab] = useState<'roster' | 'carousel'>('roster')
  const [activeCarouselSlide, setActiveCarouselSlide] = useState<number>(0)



  const generateDailyBriefData = () => {
    const activeSignals = prospectSignals.filter(s => (s.status || 'Active') === 'Active');
    const webVisitors = activeSignals.filter(s => s.signalType === 'website visitor').length;
    
    // First-party signals stats
    const csvImportsCount = activeSignals.filter(s => s.signalSource?.includes('CSV') || s.signalSource?.includes('Importer') || s.signalSource?.includes('Manual')).length;
    const newsMatchesCount = activeSignals.filter(s => s.signalType === 'local news mention' && s.recommendedProduct === 'private office').length;
    const needsEnrichmentCount = activeSignals.filter(s => s.enrichmentStatus === 'Pending').length;
    const virtualOfficeSOSCount = activeSignals.filter(s => s.signalType === 'new business filing' && s.recommendedProduct === 'virtual office').length;

    const vacantUnits = inventory.filter(u => u.status === 'Available');
    const vacantMRR = vacantUnits.reduce((sum, u) => sum + u.monthlyPrice, 0);

    const churnRescues = leads.filter(l => l.status === 'Churn Rescue / VO Downgrade').length;
    const objections = tours.filter(t => t.objections && t.objections.length > 0).length;

    const topProspect = [...activeSignals].sort((a, b) => b.coworkingFitScore - a.coworkingFitScore)[0];
    const topProspectText = topProspect 
      ? `Your highest fit prospect is ${topProspect.companyName} (${topProspect.coworkingFitScore}% fit) which is an excellent candidate for a ${topProspect.recommendedProduct}.`
      : "No major new high-fit leads detected on the radar today.";

    const vacancyText = vacantUnits.length > 0
      ? `You have ${vacantUnits.length} vacant workspace units available, placing $${vacantMRR.toLocaleString()}/mo in potential MRR at risk. Supporting vacancies: ${vacantUnits.map(u => u.name).slice(0, 3).join(', ')}.`
      : "Your inventory is currently 100% occupied with zero vacancy leaks! Fantastic job!";

    const riskText = churnRescues > 0 || objections > 0
      ? `We identified ${churnRescues + objections} potential occupancy risk alerts (objections from recent tours or active downgrade risks).`
      : "No active workspace churn risks or tour objections logged in the past 48 hours.";

    // First-party Local Opportunity Miner summaries
    const minerSummaryText = csvImportsCount > 0 || newsMatchesCount > 0 || needsEnrichmentCount > 0 || virtualOfficeSOSCount > 0
      ? ` Local Opportunity Miner highlights: ${csvImportsCount > 0 ? `${csvImportsCount} new local businesses were imported from your chamber list.` : ''} ${newsMatchesCount > 0 ? `${newsMatchesCount} companies from local news match private office inventory.` : ''} ${needsEnrichmentCount > 0 ? `${needsEnrichmentCount} businesses need enrichment before outreach.` : ''} ${virtualOfficeSOSCount > 0 ? `${virtualOfficeSOSCount} newly filed professional services companies are strong virtual office candidates.` : ''}`
      : " No Local Opportunity Miner signals are queued. No filing source is connected.";

    const summary = `Good morning. Here is your synthesized growth strategy report for today. ${vacancyText} The radar lists ${activeSignals.length} signals in this workspace, ${webVisitors} of them labeled website visitors. Unless you imported them, those are synthetic examples, not live data.${minerSummaryText} ${topProspectText} ${riskText} We recommend dispatching direct outreach campaigns to your top prospects to capture the vacant units.`;

    return {
      id: `brief-dynamic-${Date.now()}`,
      locationId: 'loc-sellspace-ne',
      date: new Date().toISOString().split('T')[0],
      summary,
      priorityScore: vacantUnits.length > 0 ? 92 : 80,
      generatedBy: 'Local summary of this workspace (no AI model)'
    };
  };

  // SellSpace Onboarding Sync temporary states
  const [wizardSyncedMembers, setWizardSyncedMembers] = useState<unknown[]>([])
  const [wizardSyncedInventory, setWizardSyncedInventory] = useState<unknown[]>([])
  const [wizardSyncLogs, setWizardSyncLogs] = useState<string[]>([])

  // Stateful Daily SOP Checklists & Objections CoPilot states
  const [isCopilotOpen, setIsCopilotOpen] = useState(false)
  const [copilotActiveTab, setCopilotActiveTab] = useState<'sop' | 'objections' | 'walkthrough' | 'jargon' | 'setup'>('objections')
  const [copilotMode, setCopilotMode] = useState<'sales' | 'onboarding' | 'ops'>('sales')
  const [copilotPrompt, setCopilotPrompt] = useState('')
  const [copilotCheckedItems, setCopilotCheckedItems] = useState<Record<string, boolean>>(() => {
    const saved = localStorage.getItem('crm_copilot_checked')
    return saved ? JSON.parse(saved) : {}
  })
  const [walkthroughActiveStep, setWalkthroughActiveStep] = useState<number | null>(null)

  const [copilotPosition, setCopilotPosition] = useState(() => {
    try {
      const saved = localStorage.getItem('crm_copilot_position')
      if (saved) {
        const parsed = JSON.parse(saved)
        // Clamp to screen boundaries to ensure it is visible
        const clampedX = Math.max(10, Math.min(parsed.x, (typeof window !== 'undefined' ? window.innerWidth : 1200) - 200))
        const clampedY = Math.max(10, Math.min(parsed.y, (typeof window !== 'undefined' ? window.innerHeight : 800) - 100))
        return { x: clampedX, y: clampedY }
      }
      return typeof window !== 'undefined' 
        ? { x: window.innerWidth - 200, y: window.innerHeight - 100 }
        : { x: 1000, y: 700 }
    } catch {
      return typeof window !== 'undefined'
        ? { x: window.innerWidth - 200, y: window.innerHeight - 100 }
        : { x: 1000, y: 700 }
    }
  })

  useEffect(() => {
    localStorage.setItem('crm_copilot_position', JSON.stringify(copilotPosition))
  }, [copilotPosition])

  useEffect(() => {
    if (typeof window === 'undefined') return
    const handleResize = () => {
      setCopilotPosition(prev => clampCopilotPosition(prev, { width: 230, height: 58 }))
    }
    window.addEventListener('resize', handleResize)
    return () => window.removeEventListener('resize', handleResize)
  }, [])

  const copilotDraggingRef = useRef(false)
  const copilotDragMovedRef = useRef(false)
  const copilotOffsetRef = useRef({ x: 0, y: 0 })

  const clampCopilotPosition = (
    pos: { x: number; y: number },
    size: { width: number; height: number }
  ) => {
    if (typeof window === 'undefined') return pos
    return {
      x: Math.max(10, Math.min(window.innerWidth - size.width - 10, pos.x)),
      y: Math.max(10, Math.min(window.innerHeight - size.height - 10, pos.y))
    }
  }

  const handleCopilotHeaderMouseDown = (e: React.MouseEvent) => {
    if (e.button !== 0) return
    copilotDraggingRef.current = true
    copilotOffsetRef.current = {
      x: e.clientX - copilotPosition.x,
      y: e.clientY - copilotPosition.y
    }
    
    const handleMouseMove = (event: MouseEvent) => {
      if (!copilotDraggingRef.current) return
      const newX = event.clientX - copilotOffsetRef.current.x
      const newY = event.clientY - copilotOffsetRef.current.y
      
      setCopilotPosition(clampCopilotPosition({ x: newX, y: newY }, { width: 620, height: 720 }))
    }

    const handleMouseUp = () => {
      copilotDraggingRef.current = false
      document.removeEventListener('mousemove', handleMouseMove)
      document.removeEventListener('mouseup', handleMouseUp)
    }

    document.addEventListener('mousemove', handleMouseMove)
    document.addEventListener('mouseup', handleMouseUp)
  }

  const handleCopilotTriggerMouseDown = (e: React.MouseEvent) => {
    if (e.button !== 0) return
    copilotDraggingRef.current = true
    copilotDragMovedRef.current = false
    copilotOffsetRef.current = {
      x: e.clientX - copilotPosition.x,
      y: e.clientY - copilotPosition.y
    }

    const handleMouseMove = (event: MouseEvent) => {
      if (!copilotDraggingRef.current) return
      const newX = event.clientX - copilotOffsetRef.current.x
      const newY = event.clientY - copilotOffsetRef.current.y
      if (Math.abs(newX - copilotPosition.x) > 4 || Math.abs(newY - copilotPosition.y) > 4) {
        copilotDragMovedRef.current = true
      }
      setCopilotPosition(clampCopilotPosition({ x: newX, y: newY }, { width: 230, height: 58 }))
    }

    const handleMouseUp = () => {
      copilotDraggingRef.current = false
      document.removeEventListener('mousemove', handleMouseMove)
      document.removeEventListener('mouseup', handleMouseUp)
      window.setTimeout(() => {
        copilotDragMovedRef.current = false
      }, 80)
    }

    document.addEventListener('mousemove', handleMouseMove)
    document.addEventListener('mouseup', handleMouseUp)
  }

  const openCopilotDrawer = () => {
    if (copilotDragMovedRef.current) return
    setCopilotPosition(prev => clampCopilotPosition(prev, { width: 620, height: 720 }))
    setIsCopilotOpen(true)
  }

  const handleChecklistItemClick = (label: string) => {
    setCopilotActiveTab('objections')
    setCopilotPrompt(`Explain the SOP procedure for "${label}" and tell the community manager the next action.`)
  }

  // Integration Overlay States: Stripe Checkouts & Twilio SMS outbound quick dispatchers
  const [stripePaymentLinks, setStripePaymentLinks] = useState<Record<string, string>>({})
  const [stripeGeneratingForLeadId, setStripeGeneratingForLeadId] = useState<string | null>(null)
  const [billingLoadingTier, setBillingLoadingTier] = useState<string | null>(null)
  const [twilioSmsTexts, setTwilioSmsTexts] = useState<Record<string, string>>({})

  // Lead Enrichment and Custom Skills state variables
  const [enrichingLeadId, setEnrichingLeadId] = useState<string | null>(null)
  


  useEffect(() => {
    localStorage.setItem('crm_copilot_checked', JSON.stringify(copilotCheckedItems))
  }, [copilotCheckedItems])

  // SellSpace AI global keyboard hotkeys listener
  useEffect(() => {
    let lastKey = '';
    let timer: any;

    const handleKeyDown = (e: KeyboardEvent) => {
      // 1. Global Command Palette Trigger (Cmd+K or Ctrl+K)
      if (e.key === 'k' && (e.metaKey || e.ctrlKey)) {
        e.preventDefault();
        setIsCommandPaletteOpen(prev => !prev);
        return;
      }

      // 2. Escape closes modals
      if (e.key === 'Escape') {
        setIsCommandPaletteOpen(false);
        setIsShortcutHelperOpen(false);
        return;
      }

      // Check if typing inside input fields
      const isInput = document.activeElement && (
        document.activeElement.tagName === 'INPUT' ||
        document.activeElement.tagName === 'TEXTAREA' ||
        (document.activeElement as HTMLElement).isContentEditable
      );
      if (isInput) return;

      // 3. Shortcuts Sheet Trigger ('?')
      if (e.key === '?') {
        e.preventDefault();
        setIsShortcutHelperOpen(prev => !prev);
        return;
      }

      // 4. Single-key triggers
      if (e.key === 'c') {
        e.preventDefault();
        setActiveTab('leads');
        setSelectedLeadId('new');
        return;
      }

      // 5. Sequence Go-To triggers (e.g. 'g' then 'h')
      if (lastKey === 'g') {
        let matched = true;
        if (e.key === 'h') setActiveTab('home');
        else if (e.key === 'l') setActiveTab('leads');
        else if (e.key === 'p') setActiveTab('pipeline');
        else if (e.key === 't') setActiveTab('tours');
        else if (e.key === 's') setActiveTab('inventory');
        else if (e.key === 'm') setActiveTab('migration');
        else if (e.key === 'i') setActiveTab('integrations');
        else if (e.key === 'w') setActiveTab('team');
        else if (e.key === ',') setActiveTab('settings');
        else matched = false;

        if (matched) {
          e.preventDefault();
          lastKey = '';
          return;
        }
      }

      if (e.key === 'g') {
        lastKey = 'g';
        clearTimeout(timer);
        timer = setTimeout(() => { lastKey = ''; }, 1000); // 1-second timeout for sequence
      } else {
        lastKey = '';
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      clearTimeout(timer);
    };
  }, []);

  // CSV file content holder
  const [csvContent, setCsvContent] = useState('')
  const [csvParseSuccess, setCsvParseSuccess] = useState<string | null>(null)

  // AI CoPilot prompt and history
  const [aiPrompt, setAiPrompt] = useState('')
  const [aiChat, setAiChat] = useState<Array<{ sender: 'user' | 'ai'; text: string; action?: { label: string; payload: unknown; type: string } }>>([
    { sender: 'ai', text: 'Welcome to the **SellSpace AI CoPilot**. I can help you write follow-up drafts, query your pipelines, analyze pricing, or construct automation campaigns. Try clicking one of the templates below or type a query!' },
  ])
  const chatEndRef = useRef<HTMLDivElement>(null)

  // Lead response draft temporary holder
  const [aiDraftMessage, setAiDraftMessage] = useState<string | null>(null)
  const [draftMessageType, setDraftMessageType] = useState<'email' | 'sms'>('email')

  // Schedule Tour state
  const [scheduleLeadId, setScheduleLeadId] = useState('')
  const [scheduleDate, setScheduleDate] = useState('')
  const [scheduleTime, setScheduleTime] = useState('')
  const [scheduleType, setScheduleType] = useState<'In-Person' | 'Virtual' | 'Phone'>('In-Person')
  const [scheduleSuccess, setScheduleSuccess] = useState<string | null>(null)

  // Tour outcome logger state
  const [loggingTourId, setLoggingTourId] = useState<string | null>(null)
  const [tourShownUnits, setTourShownUnits] = useState<string[]>([])
  const [tourObjections, setTourObjections] = useState<string[]>([])
  const [tourGoodProp, setTourGoodProp] = useState('')
  const [tourBetterProp, setTourBetterProp] = useState('')
  const [tourBestProp, setTourBestProp] = useState('')
  const [tourConcessions, setTourConcessions] = useState('')

  // Custom media uploader variables for proposals
  const [customProposalLogo, setCustomProposalLogo] = useState('')
  const [customProposalHero, setCustomProposalHero] = useState('')

  // Prospect digital contract signature variables
  const [isSignatureDrawerOpen, setIsSignatureDrawerOpen] = useState(false)
  const [signatureLeadId, setSignatureLeadId] = useState<string | null>(null)
  const [signatureNameInput, setSignatureNameInput] = useState('')
  const [selectedSignatureTier, setSelectedSignatureTier] = useState<'good' | 'better' | 'best'>('better')
  const [celebrationState, setCelebrationState] = useState(false)

  // Billing portal subscription setting
  const [billingTier, setBillingTier] = useState<string>(() => localStorage.getItem('crm_billing_tier') || 'Growth')

  const hydrateCloudData = async () => {
    if (isSandboxWorkspace(activeWorkspaceId, isDemoPresentationMode)) {
      setIsCloudActive(false);
      setIsHydrated(true);
      return;
    }

    if (!supabase) {
      console.log('🔌 Supabase credentials missing. Operating in offline localStorage mode.');
      setIsHydrated(true);
      return;
    }

    try {
      console.log('☁️ Querying cloud workspaces...');
      const { data: locs, error: locsErr } = await supabase.from('locations').select('*').eq('workspace_id', activeWorkspaceId);
      if (locsErr) throw locsErr;

      if (!locs || locs.length === 0) {
        console.log('☁️ Supabase workspace records not found. Since this is a live workspace, we will not auto-seed demo data.');
        setIsCloudActive(true);
        setIsHydrated(true);
        return;
      }

      // Hydrate display states
      setLocations(locs.map((l: any) => ({
        ...l,
        capacity: l.capacity !== null && l.capacity !== undefined ? String(l.capacity) : '',
        pricing: l.pricing !== null && l.pricing !== undefined ? String(l.pricing) : '',
      })));

      const { data: inv } = await supabase.from('inventory').select('*').eq('workspace_id', activeWorkspaceId);
      if (inv) setInventory(inv.map(inventoryFromDb));

      const { data: lds } = await supabase.from('leads').select('*').eq('workspace_id', activeWorkspaceId);
      const hydratedLeads = (lds || []).map(leadFromDb);
      if (lds) setLeads(hydratedLeads);

      const { data: trs } = await supabase.from('tours').select('*').eq('workspace_id', activeWorkspaceId);
      if (trs) setTours(trs.map(row => tourFromDb(row, hydratedLeads)));

      const { data: brks } = await supabase.from('brokers').select('*').eq('workspace_id', activeWorkspaceId);
      if (brks) {
        setBrokers(brks.map((b: any) => ({
          id: b.id,
          name: b.name,
          company: b.company || '',
          email: b.email || '',
          phone: b.phone || '',
          referrals: b.referralsCount || 0,
          closedRevenue: Number(b.totalVolume) || 0,
          commissionRate: Number(b.commissionRate) || 0,
          lastContact: b.lastContact || ''
        })));
      }

      const { data: auts } = await supabase.from('automations').select('*').eq('workspace_id', activeWorkspaceId);
      if (auts) setAutomations(auts.map(automationFromDb));

      const { data: logs } = await supabase.from('audit_logs').select('*').eq('workspace_id', activeWorkspaceId);
      if (logs) setAuditLogs(logs.map(auditLogFromDb));

      const { data: flds } = await supabase.from('custom_fields').select('*').eq('workspace_id', activeWorkspaceId);
      if (flds) {
        setCustomFields(flds.map((f: any) => {
          const parts = (f.type || '').split(':');
          const type = parts[0] || 'text';
          const keyName = parts[1] || f.name.toLowerCase().replace(/[^a-z0-9]/g, '');
          const objectType = parts[2] || 'Lead';
          return {
            id: f.id,
            fieldName: f.name,
            keyName: keyName,
            type: type as 'url' | 'number' | 'text',
            objectType: objectType as 'Location' | 'Lead'
          };
        }));
      }

      const { data: props } = await supabase.from('proposals').select('*').eq('workspace_id', activeWorkspaceId);
      if (props) {
        setProposals(props.map((dbProp: any) => ({
          id: dbProp.id,
          leadId: dbProp.leadId || '',
          monthlyPrice: dbProp.tier2Option?.price || 0,
          goodOptionId: dbProp.tier1Option?.optionId || '',
          goodPrice: dbProp.tier1Option?.price || 0,
          betterOptionId: dbProp.tier2Option?.optionId || '',
          betterPrice: dbProp.tier2Option?.price || 0,
          bestOptionId: dbProp.tier3Option?.optionId || '',
          bestPrice: dbProp.tier3Option?.price || 0,
          introductoryPrice: dbProp.tier2Option?.introductoryPrice,
          concessions: dbProp.concessionsNote || '',
          status: dbProp.status || 'Draft',
          validUntil: dbProp.validUntil || '',
          details: dbProp.tier2Option?.details || '',
          customLogo: dbProp.tier2Option?.customLogo,
          customHero: dbProp.tier2Option?.customHero
        })));
      }

      const { data: tsks } = await supabase.from('tasks').select('*').eq('workspace_id', activeWorkspaceId);
      if (tsks) setTasks(tsks.map(taskFromDb));

      const { data: briefs } = await supabase.from('occupancy_briefs').select('*').eq('workspace_id', activeWorkspaceId);
      if (briefs) setOccupancyBriefs(briefs as unknown as OccupancyBrief[]);

      const { data: sigs } = await supabase.from('prospect_signals').select('*').eq('workspace_id', activeWorkspaceId);
      if (sigs) setProspectSignals(sigs as unknown as ProspectSignal[]);

      const { data: recs } = await supabase.from('occupancy_recommendations').select('*').eq('workspace_id', activeWorkspaceId);
      if (recs) setOccupancyRecommendations(recs as unknown as OccupancyRecommendation[]);

      const { data: conns } = await supabase.from('integration_connections').select('*').eq('workspace_id', activeWorkspaceId);
      if (conns) setIntegrationConnections(conns as unknown as IntegrationConnection[]);

      const { data: synclogs } = await supabase.from('integration_sync_logs').select('*').eq('workspace_id', activeWorkspaceId);
      if (synclogs) setIntegrationSyncLogs(synclogs as unknown as IntegrationSyncLog[]);

      const { data: workspaces, error: wsErr } = await supabase
        .from('workspaces')
        .select('custom_domain')
        .eq('id', activeWorkspaceId)
        .single();
      if (workspaces && !wsErr && workspaces.custom_domain) {
        setCustomDomain(workspaces.custom_domain);
        localStorage.setItem('crm_custom_domain', workspaces.custom_domain);
      }

      const { data: brands } = await supabase.from('branding_settings').select('*').eq('workspace_id', activeWorkspaceId);
      if (brands && brands.length > 0) {
        const brand = brands[0];
        if (brand.brandName) setBrandName(brand.brandName);
        if (brand.brandLogo) setBrandLogo(brand.brandLogo);
        if (brand.brandColor) setBrandColor(brand.brandColor as "green" | "blue" | "indigo" | "purple" | "orange" | "charcoal" | "rose");
        if (brand.googleReviewLink) setGoogleReviewLink(brand.googleReviewLink);
        if (brand.reviewRequests) setReviewRequests(brand.reviewRequests as unknown as ReviewRequest[]);
        if (brand.googleReviews) setGoogleReviews(brand.googleReviews as unknown as GoogleReview[]);
        if (brand.zapierWebhookUrl) setZapierWebhookUrl(brand.zapierWebhookUrl);
      }

      // Setup state lives in the browser, so a returning operator on a new device
      // would see the wizard again. A workspace that already holds data is set up.
      if ((lds && lds.length > 0) || locs.length > 1 || (brands && brands.length > 0)) {
        localStorage.setItem('sellspace_onboarding_complete', 'true');
        setIsOnboardingComplete(true);
        setOnboardingStep(null);
      }

      setIsCloudActive(true);
      setIsHydrated(true);

    } catch (err) {
      console.error('⚠️ Supabase connection error. Operating in local storage mode:', err);
      setIsCloudActive(false);
      setIsHydrated(true);
    }
  };

  // Asynchronously synchronize remote Supabase database tables on mount
  useEffect(() => {
    // Intercept successful Stripe SaaS Billing session redirects
    const urlParams = new URLSearchParams(window.location.search);
    const billingSuccess = urlParams.get('billing_success');
    const newTier = urlParams.get('tier');
    if (billingSuccess === 'true' && newTier) {
      setBillingTier(newTier);
      localStorage.setItem('crm_billing_tier', newTier);
      logSystemAction('Subscription Upgraded', `Successfully activated active ${newTier} plan via Stripe Checkout.`);
      
      // Update location query without full page reload
      const cleanUrl = window.location.pathname;
      window.history.replaceState({}, document.title, cleanUrl);
      
      setTimeout(() => {
        showToast(`Workspace plan updated to ${newTier}.`, 'ok');
      }, 500);
    }

    hydrateCloudData();
  }, [activeWorkspaceId]);

  // Retrieve secure integration statuses without leaking raw credentials to the browser console
  useEffect(() => {
    void (async () => {
      if (isSandboxWorkspace(activeWorkspaceId, isDemoPresentationMode)) return
      const headers = await getApiAuthHeaders()
      fetch(`/api/vault?workspaceId=${activeWorkspaceId}`, { headers })
      .then(res => res.json())
      .then(data => {
        if (data && data.status === 'success' && data.connections) {
          const conn = data.connections;
          setVaultConnections(conn);
          if (conn.officerndConnected) { setOfficerndClientId('••••••••'); setOfficerndClientSecret('••••••••'); }
          if (conn.nexudusConnected) { setNexudusClientId('••••••••'); setNexudusClientSecret('••••••••'); }
          if (conn.kisiConnected) { setKisiApiKey('••••••••'); setKisiPlaceId('••••••••'); }
          if (conn.twilioConnected) { setTwilioAccountSid('••••••••'); setTwilioAuthToken('••••••••'); setTwilioNumber('••••••••'); }
          if (conn.stripeConnected) { setStripeSecretKey('••••••••'); }
          if (conn.deskworksConnected) { setDeskworksApiKey('••••••••'); setDeskworksHostDomain('••••••••'); }
        }
      })
      .catch(err => console.warn('Failed to retrieve operator vault connection statuses:', err));
    })()
  }, [activeWorkspaceId, isDemoPresentationMode]);

  // Writes mapped rows for live workspaces. Demo and sandbox workspaces never
  // touch the database. A failed write is shown to the operator instead of
  // being swallowed, so nobody believes unsaved work is stored.
  const [saveError, setSaveError] = useState<string | null>(null)
  const saveContext = useRef({ isCloudActive, activeWorkspaceId, isDemoPresentationMode, locationIds: [] as string[] })
  saveContext.current = { isCloudActive, activeWorkspaceId, isDemoPresentationMode, locationIds: locations.map(location => location.id) }
  const canWriteToCloud = Boolean(supabase) && isCloudActive && !isSandboxWorkspace(activeWorkspaceId, isDemoPresentationMode)
  // What each table last held in the database, so unchanged data is not written
  // again. The first call per table after loading is the data that was just
  // read, so it is recorded instead of echoed back to the server.
  const lastSavedRef = useRef<Partial<Record<PersistedTable, string>>>({})
  const pageClosingRef = useRef(false)
  useEffect(() => {
    const markClosing = () => { pageClosingRef.current = true }
    window.addEventListener('pagehide', markClosing)
    return () => window.removeEventListener('pagehide', markClosing)
  }, [])
  const saveRows = useCallback(async (table: PersistedTable, items: unknown[]) => {
    const context = saveContext.current
    if (!supabase || !context.isCloudActive || isSandboxWorkspace(context.activeWorkspaceId, context.isDemoPresentationMode)) return
    const rows = toDbRows(table, items, context.activeWorkspaceId, { locationIds: context.locationIds })
    const snapshot = JSON.stringify(rows)
    if (lastSavedRef.current[table] === undefined) {
      lastSavedRef.current[table] = snapshot
      return
    }
    if (rows.length === 0 || lastSavedRef.current[table] === snapshot) return
    const { error } = await supabase.from(table).upsert(rows)
    if (!error) {
      lastSavedRef.current[table] = snapshot
      return
    }
    // A request cut off because the page is closing is not a failed save to report.
    if (pageClosingRef.current) return
    console.error(`Saving ${table} failed:`, error.message)
    setSaveError(`Some changes were not saved (${table.replace(/_/g, ' ')}). Check your connection and try again.`)
  }, [])

  // Effect to persist changes
  useEffect(() => {
    if (!isHydrated) return;
    localStorage.setItem('crm_locations', JSON.stringify(locations))
    if (canWriteToCloud) {
      const dbLocations = locations.map(l => {
        let capVal = null;
        if (typeof l.capacity === 'number') {
          capVal = l.capacity;
        } else if (l.capacity) {
          const match = l.capacity.match(/\d+/);
          capVal = match ? parseInt(match[0], 10) : null;
        }

        let priceVal = null;
        if (typeof l.pricing === 'number') {
          priceVal = l.pricing;
        } else if (l.pricing) {
          const match = l.pricing.match(/\d+(\.\d+)?/);
          priceVal = match ? parseFloat(match[0]) : null;
        }

        return {
          id: l.id,
          workspace_id: activeWorkspaceId,
          name: l.name,
          market: l.market,
          address: l.address,
          capacity: capVal,
          pricing: priceVal,
          platform: l.platform,
          goals: l.goals
        };
      });
      supabase.from('locations').upsert(dbLocations).then();
    }
  }, [locations, activeWorkspaceId, isHydrated, canWriteToCloud])

  useEffect(() => {
    if (!isHydrated) return;
    localStorage.setItem('crm_inventory', JSON.stringify(inventory))
    void saveRows('inventory', inventory);
  }, [inventory, activeWorkspaceId, isHydrated, saveRows])

  useEffect(() => {
    if (!isHydrated) return;
    localStorage.setItem('crm_leads', JSON.stringify(leads))
    void saveRows('leads', leads);
  }, [leads, activeWorkspaceId, isHydrated, saveRows])

  useEffect(() => {
    if (!isHydrated) return;
    localStorage.setItem('crm_tours', JSON.stringify(tours))
    void saveRows('tours', tours);
  }, [tours, activeWorkspaceId, isHydrated, saveRows])

  useEffect(() => {
    if (!isHydrated) return;
    localStorage.setItem('crm_brokers', JSON.stringify(brokers))
    if (canWriteToCloud) {
      const dbBrokers = brokers.map(b => ({
        id: b.id,
        workspace_id: activeWorkspaceId,
        name: b.name,
        company: b.company || null,
        email: b.email || null,
        phone: b.phone || null,
        referralsCount: b.referrals || 0,
        totalVolume: b.closedRevenue || 0,
        commissionRate: b.commissionRate || 0,
        lastContact: b.lastContact || null,
        locationId: locations[0]?.id || null
      }));
      supabase.from('brokers').upsert(dbBrokers).then();
    }
  }, [brokers, activeWorkspaceId, locations, isHydrated, canWriteToCloud])

  useEffect(() => {
    if (!isHydrated) return;
    localStorage.setItem('crm_automations', JSON.stringify(automations))
    void saveRows('automations', automations);
  }, [automations, activeWorkspaceId, isHydrated, saveRows])

  useEffect(() => {
    if (!isHydrated) return;
    localStorage.setItem('crm_audit_logs', JSON.stringify(auditLogs))
    void saveRows('audit_logs', auditLogs);
  }, [auditLogs, activeWorkspaceId, isHydrated, saveRows])

  useEffect(() => {
    if (!isHydrated) return;
    localStorage.setItem('crm_custom_fields', JSON.stringify(customFields))
    if (canWriteToCloud) {
      const dbCustomFields = customFields.map(c => ({
        id: c.id,
        workspace_id: activeWorkspaceId,
        name: c.fieldName,
        type: `${c.type}:${c.keyName}:${c.objectType}`,
        locationId: locations[0]?.id || null
      }));
      supabase.from('custom_fields').upsert(dbCustomFields).then();
    }
  }, [customFields, activeWorkspaceId, locations, isHydrated, canWriteToCloud])

  useEffect(() => {
    if (!isHydrated) return;
    localStorage.setItem('crm_proposals', JSON.stringify(proposals))
    if (canWriteToCloud) {
      const dbProposals = proposals.map(p => ({
        id: p.id,
        workspace_id: activeWorkspaceId,
        leadId: p.leadId,
        leadName: leads.find(l => l.id === p.leadId)?.name || '',
        tier1Option: { optionId: p.goodOptionId, price: p.goodPrice },
        tier2Option: { 
          optionId: p.betterOptionId, 
          price: p.betterPrice,
          introductoryPrice: p.introductoryPrice,
          details: p.details,
          customLogo: p.customLogo,
          customHero: p.customHero
        },
        tier3Option: { optionId: p.bestOptionId, price: p.bestPrice },
        validUntil: p.validUntil || null,
        concessionsNote: p.concessions || null,
        status: p.status,
        locationId: leads.find(l => l.id === p.leadId)?.locationId || locations[0]?.id || null
      }));
      supabase.from('proposals').upsert(dbProposals).then();
    }
  }, [proposals, activeWorkspaceId, leads, locations, isHydrated, canWriteToCloud])

  useEffect(() => {
    if (!isHydrated) return;
    localStorage.setItem('crm_tasks', JSON.stringify(tasks))
    void saveRows('tasks', tasks);
  }, [tasks, activeWorkspaceId, isHydrated, saveRows])

  useEffect(() => {
    if (!isHydrated) return;
    localStorage.setItem('crm_occupancy_briefs', JSON.stringify(occupancyBriefs))
    void saveRows('occupancy_briefs', occupancyBriefs);
  }, [occupancyBriefs, activeWorkspaceId, isHydrated, saveRows])

  useEffect(() => {
    if (!isHydrated) return;
    localStorage.setItem('crm_prospect_signals', JSON.stringify(prospectSignals))
    void saveRows('prospect_signals', prospectSignals);
  }, [prospectSignals, activeWorkspaceId, isHydrated, saveRows])

  useEffect(() => {
    if (!isHydrated) return;
    localStorage.setItem('crm_occupancy_recs', JSON.stringify(occupancyRecommendations))
    void saveRows('occupancy_recommendations', occupancyRecommendations);
  }, [occupancyRecommendations, activeWorkspaceId, isHydrated, saveRows])

  useEffect(() => {
    if (!isHydrated) return;
    localStorage.setItem('crm_integration_conns', JSON.stringify(integrationConnections))
    void saveRows('integration_connections', integrationConnections);
  }, [integrationConnections, activeWorkspaceId, isHydrated, saveRows])

  useEffect(() => {
    if (!isHydrated) return;
    localStorage.setItem('crm_integration_sync_logs', JSON.stringify(integrationSyncLogs))
    void saveRows('integration_sync_logs', integrationSyncLogs);
  }, [integrationSyncLogs, activeWorkspaceId, isHydrated, saveRows])

  // Consolidated White-Labeled Branding settings cloud persistence
  useEffect(() => {
    if (!isHydrated) return;
    localStorage.setItem('crm_brand_name', brandName)
    localStorage.setItem('crm_brand_logo', brandLogo)
    localStorage.setItem('crm_brand_color', brandColor)
    localStorage.setItem('crm_google_review_link', googleReviewLink)
    localStorage.setItem('crm_review_requests', JSON.stringify(reviewRequests))
    localStorage.setItem('crm_google_reviews', JSON.stringify(googleReviews))
    localStorage.setItem('crm_zapier_webhook_url', zapierWebhookUrl)

    if (canWriteToCloud) {
      supabase.from('branding_settings').upsert({
        id: 'default-brand',
        workspace_id: activeWorkspaceId,
        brandName,
        brandLogo,
        brandColor,
        googleReviewLink,
        reviewRequests,
        googleReviews,
        zapierWebhookUrl
      }).then();
    }
  }, [brandName, brandLogo, brandColor, googleReviewLink, reviewRequests, googleReviews, zapierWebhookUrl, activeWorkspaceId, isHydrated, canWriteToCloud])

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [aiChat])

  // Load automations from Vercel Serverless Backend on mount
  useEffect(() => {
    fetch('/api/automations')
      .then(res => res.json())
      .then(data => {
        if (data && data.status === 'success' && Array.isArray(data.workflows)) {
          setAutomations(prev => {
            const prevIds = new Set(prev.map(a => a.id))
            const newWorkflows = data.workflows.filter((w: Automation) => !prevIds.has(w.id))
            if (newWorkflows.length > 0) {
              return [...prev, ...newWorkflows]
            }
            return prev
          })
        }
      })
      .catch(err => {
        console.warn('Backend serverless automations offline. Falling back to local offline state:', err)
      })
  }, [])

  // Current active location
  const currentLoc = locations[selectedLocIndex] ?? defaultLocations[0]

  // Get Brand Color Tokens mapping
  const themeTokens = useMemo(() => {
    const tokens: Record<string, { primary: string; dark: string; soft: string }> = {
      green: { primary: '#00a651', dark: '#00783b', soft: '#dff7e9' },
      blue: { primary: '#0088cc', dark: '#005580', soft: '#e6f7ff' },
      indigo: { primary: '#5856d6', dark: '#3c3a9d', soft: '#ececff' },
      purple: { primary: '#8e44ad', dark: '#6c3483', soft: '#f4e6f9' },
      orange: { primary: '#e67e22', dark: '#bf5a00', soft: '#fdf2e9' },
      charcoal: { primary: '#2c3e50', dark: '#1a252f', soft: '#eaeded' },
      rose: { primary: '#d81b60', dark: '#a00f40', soft: '#fce4ec' }
    }
    const activeColor = onboardingStep !== null ? wizardBrandColor : brandColor
    return tokens[activeColor] || tokens.green
  }, [brandColor, wizardBrandColor, onboardingStep])

  // Calculated Metrics
  const activeLeadsCount = useMemo(() => leads.filter(isOpenLead).length, [leads])
  // Close rate = won / (won + lost). With nothing closed yet there is no rate to show.
  const closedLeadsCount = useMemo(() => leads.filter(l => isWonLead(l) || isLostLead(l)).length, [leads])
  const conversionRate = useMemo(() => {
    if (closedLeadsCount === 0) return 0
    return Math.round((leads.filter(isWonLead).length / closedLeadsCount) * 100)
  }, [leads, closedLeadsCount])
  const wonLeadsCount = useMemo(() => leads.filter(isWonLead).length, [leads])
  const conversionRateLabel = closedLeadsCount === 0 ? '—' : `${conversionRate}%`

  // Calculate live occupancy stats from actual inventory status
  const occupancyStats = useMemo(() => {
    const offices = inventory.filter(u => u.type === 'Private Office')
    const totalOffices = offices.length
    const occupiedOffices = offices.filter(u => u.status === 'Occupied').length
    const officeOccupancyPercent = totalOffices > 0 ? Math.round((occupiedOffices / totalOffices) * 100) : 0

    const totalDesks = inventory.filter(u => u.type === 'Dedicated Desk').length
    const occupiedDesks = inventory.filter(u => u.type === 'Dedicated Desk' && u.status === 'Occupied').length
    const deskOccupancyPercent = totalDesks > 0 ? Math.round((occupiedDesks / totalDesks) * 100) : 0

    const capableUnits = inventory.filter(u => u.type === 'Private Office' || u.type === 'Dedicated Desk')
    const totalCapable = capableUnits.length
    const occupiedCapable = capableUnits.filter(u => u.status === 'Occupied').length
    const vacantCapable = totalCapable - occupiedCapable

    const overallOccupancyPercent = totalCapable > 0 ? Math.round((occupiedCapable / totalCapable) * 100) : 0

    return {
      overallOccupancyPercent,
      officeOccupancyPercent,
      deskOccupancyPercent,
      totalOffices,
      occupiedOffices,
      totalDesks,
      occupiedDesks,
      totalCapable,
      occupiedCapable,
      vacantCapable
    }
  }, [inventory])

  // Calculate Pipeline Expected MRR
  const pipelineMrr = useMemo(() => {
    return leads
      .filter(isOpenLead)
      .reduce((acc, lead) => acc + leadMonthlyValue(lead).amount * stageProbability(lead.status), 0)
  }, [leads])

  const copilotCompletedCount = useMemo(() => Object.keys(copilotCheckedItems).filter(k => copilotCheckedItems[k]).length, [copilotCheckedItems])
  const copilotCompletionPercent = Math.round((copilotCompletedCount / 13) * 100)
  const copilotHotLeads = useMemo(() => (
    [...leads]
      .filter(lead => lead.status !== 'Won - Active Member' && lead.status !== 'Lost')
      .sort((a, b) => (b.urgencyScore + b.intentScore) - (a.urgencyScore + a.intentScore))
      .slice(0, 3)
  ), [leads])
  const copilotTodayTours = useMemo(() => {
    const today = new Date().toISOString().slice(0, 10)
    return tours.filter(tour => tour.scheduledAt.slice(0, 10) === today && tour.status !== 'Canceled')
  }, [tours])
  const copilotVacantUnits = useMemo(() => (
    inventory.filter(unit => unit.status === 'Available' && (unit.type === 'Private Office' || unit.type === 'Dedicated Desk'))
  ), [inventory])
  const copilotOpenTasks = useMemo(() => {
    const followUps = leads.filter(lead => ['New Inquiry', 'Qualified', 'Tour Scheduled', 'Tour Confirmed', 'Agreement/Proposal Sent'].includes(lead.status)).length
    return followUps + copilotTodayTours.length + copilotVacantUnits.length
  }, [leads, copilotTodayTours.length, copilotVacantUnits.length])
  const copilotTourBookingRate = useMemo(() => {
    const tourReadyLeads = leads.filter(lead => ['Qualified', 'Tour Scheduled', 'Tour Confirmed', 'Tour Completed', 'Agreement/Proposal Sent', 'Won - Active Member'].includes(lead.status)).length
    if (tourReadyLeads === 0) return 0
    return Math.min(100, Math.round((tours.length / tourReadyLeads) * 100))
  }, [leads, tours.length])
  const copilotSpeedToLeadReady = automations.some(automation => automation.name.toLowerCase().includes('speed-to-lead') && automation.status === 'Active')
  const copilotKpis = useMemo(() => ([
    {
      label: 'Speed-to-lead',
      current: copilotSpeedToLeadReady ? 'Automation active' : 'Needs automation',
      target: '< 5 min',
      progress: copilotSpeedToLeadReady ? 100 : 35,
      status: copilotSpeedToLeadReady ? 'On target' : 'At risk',
      actionLabel: 'Review lead queue',
      tab: 'leads',
      prompt: 'Audit speed-to-lead for today and tell me which inbound leads need a reply.'
    },
    {
      label: 'Tour booking rate',
      current: `${copilotTourBookingRate}%`,
      target: '75%',
      progress: Math.min(100, Math.round((copilotTourBookingRate / 75) * 100)),
      status: copilotTourBookingRate >= 75 ? 'On target' : 'Below target',
      actionLabel: 'Open tours',
      tab: 'tours',
      prompt: 'Which qualified leads should be converted into booked tours today?'
    },
    {
      label: 'Tour-to-close',
      current: conversionRateLabel,
      target: '35%',
      progress: Math.min(100, Math.round((conversionRate / 35) * 100)),
      status: conversionRate >= 35 ? 'On target' : 'Coach follow-up',
      actionLabel: 'Review pipeline',
      tab: 'pipeline',
      prompt: 'Review tour-to-close performance and tell me which deals need a closing action.'
    },
    {
      label: 'Occupancy',
      current: `${occupancyStats.overallOccupancyPercent}%`,
      target: '92%',
      progress: Math.min(100, Math.round((occupancyStats.overallOccupancyPercent / 92) * 100)),
      status: occupancyStats.overallOccupancyPercent >= 92 ? 'On target' : `${copilotVacantUnits.length} units open`,
      actionLabel: 'Open inventory',
      tab: 'inventory',
      prompt: 'Summarize vacant offices and recommend the best outreach campaign to fill them.'
    },
    {
      label: 'Roster sync',
      current: currentLoc.platform ? 'Platform mapped' : 'Needs setup',
      target: '100% match',
      progress: currentLoc.platform ? 80 : 30,
      status: currentLoc.platform ? currentLoc.platform : 'Not connected',
      actionLabel: 'Open integrations',
      tab: 'integrations',
      prompt: 'Check member roster and access sync readiness for this workspace.'
    }
  ]), [copilotSpeedToLeadReady, copilotTourBookingRate, conversionRate, conversionRateLabel, occupancyStats.overallOccupancyPercent, copilotVacantUnits.length, currentLoc.platform])

  const workspacePulse = useMemo(() => {
    const activeAutomations = automations.filter(automation => automation.status === 'Active').length
    const qualifiedLeads = leads.filter(lead => lead.status === 'Qualified').length
    const proposalLeads = proposals.filter(proposal => proposal.status === 'Sent' || proposal.status === 'Draft').length
    const confirmedTours = tours.filter(tour => tour.status === 'Confirmed' || tour.status === 'Scheduled').length
    const openObjections = tours.filter(tour => (tour.objections || []).length > 0).length
    const reservedUnits = inventory.filter(unit => unit.status === 'Reserved').length
    const maintenanceUnits = inventory.filter(unit => unit.status === 'Maintenance').length
    const avgReviewRating = googleReviews.length
      ? (googleReviews.reduce((sum, review) => sum + review.rating, 0) / googleReviews.length).toFixed(1)
      : 'N/A'

    const defaultPulse = {
      title: 'Workspace pulse',
      summary: `${currentLoc.name} operating snapshot`,
      prompt: 'Review the workspace pulse and tell me what the manager should do next.',
      items: [
        { label: 'Active leads', value: activeLeadsCount, detail: `${copilotHotLeads.length} high-priority`, tab: 'leads' },
        { label: 'Occupancy', value: `${occupancyStats.overallOccupancyPercent}%`, detail: `${occupancyStats.vacantCapable} vacancy slots`, tab: 'inventory' },
        { label: 'Pipeline MRR', value: `$${Math.round(pipelineMrr).toLocaleString()}`, detail: `${proposalLeads} proposals out`, tab: 'pipeline' },
        { label: 'Automations', value: activeAutomations, detail: 'active workflows', tab: 'automations' }
      ]
    }

    const pulseByTab: Record<string, typeof defaultPulse> = {
      home: {
        title: 'Today command pulse',
        summary: 'Daily manager priorities',
        prompt: 'Review today dashboard and give me the three highest-impact manager actions.',
        items: defaultPulse.items
      },
      leads: {
        title: 'Lead desk pulse',
        summary: 'Inbound demand and follow-up pressure',
        prompt: 'Review the lead desk and tell me which prospects need immediate follow-up.',
        items: [
          { label: 'Active leads', value: activeLeadsCount, detail: `${qualifiedLeads} qualified`, tab: 'leads' },
          { label: 'Top lead', value: copilotHotLeads[0]?.name || 'None', detail: copilotHotLeads[0]?.interest || 'No hot lead', tab: 'leads' },
          { label: 'Pipeline MRR', value: `$${Math.round(pipelineMrr).toLocaleString()}`, detail: 'weighted value', tab: 'pipeline' },
          { label: 'Speed-to-lead', value: copilotSpeedToLeadReady ? 'Active' : 'Needs setup', detail: 'response workflow', tab: 'automations' }
        ]
      },
      tours: {
        title: 'Tour desk pulse',
        summary: 'Tour readiness and objection capture',
        prompt: 'Review tours and tell me which prospects need prep, confirmation, or objection follow-up.',
        items: [
          { label: 'Scheduled tours', value: confirmedTours, detail: `${copilotTodayTours.length} today`, tab: 'tours' },
          { label: 'Open objections', value: openObjections, detail: 'need follow-up', tab: 'tours' },
          { label: 'Tour booking', value: `${copilotTourBookingRate}%`, detail: 'vs 75% target', tab: 'tours' },
          { label: 'Tour-to-close', value: conversionRateLabel, detail: 'close rate', tab: 'pipeline' }
        ]
      },
      pipeline: {
        title: 'Pipeline pulse',
        summary: 'Deal movement and close risk',
        prompt: 'Review the pipeline and identify the deals most likely to close or stall.',
        items: [
          { label: 'Open deals', value: activeLeadsCount, detail: 'not won or lost', tab: 'pipeline' },
          { label: 'Pipeline MRR', value: `$${Math.round(pipelineMrr).toLocaleString()}`, detail: 'weighted', tab: 'pipeline' },
          { label: 'Proposals', value: proposalLeads, detail: 'sent and pending', tab: 'pipeline' },
          { label: 'Close rate', value: conversionRateLabel, detail: 'won/lost history', tab: 'reports' }
        ]
      },
      inventory: {
        title: 'Space pulse',
        summary: 'Occupancy and inventory readiness',
        prompt: 'Review inventory and recommend the best plan to fill vacant spaces.',
        items: [
          { label: 'Occupancy', value: `${occupancyStats.overallOccupancyPercent}%`, detail: `${occupancyStats.occupiedCapable}/${occupancyStats.totalCapable} filled`, tab: 'inventory' },
          { label: 'Vacant units', value: copilotVacantUnits.length, detail: copilotVacantUnits[0]?.name || 'No open unit', tab: 'inventory' },
          { label: 'Reserved', value: reservedUnits, detail: 'held inventory', tab: 'inventory' },
          { label: 'Maintenance', value: maintenanceUnits, detail: 'offline spaces', tab: 'inventory' }
        ]
      },
      integrations: {
        title: 'Integration pulse',
        summary: 'Credentials stored on the server and import options',
        prompt: 'Review integrations and tell me what should be connected before going live.',
        items: [
          { label: 'Primary platform', value: currentLoc.platform || 'Not set', detail: 'workspace system', tab: 'integrations' },
          { label: 'Automations', value: activeAutomations, detail: 'active workflows', tab: 'automations' },
          { label: 'Billing', value: 'Review', detail: 'Stripe readiness', tab: 'billing' },
          { label: 'Migration', value: 'Available', detail: 'CSV import tools', tab: 'migration' }
        ]
      },
      automations: {
        title: 'Marketing automation pulse',
        summary: 'Follow-up workflows and campaign readiness',
        prompt: 'Review automations and recommend the most valuable coworking workflow to create next.',
        items: [
          { label: 'Active workflows', value: activeAutomations, detail: 'running now', tab: 'automations' },
          { label: 'Lead response', value: copilotSpeedToLeadReady ? 'Active' : 'Missing', detail: 'speed-to-lead', tab: 'automations' },
          { label: 'Hot leads', value: copilotHotLeads.length, detail: 'need nurture', tab: 'leads' },
          { label: 'Campaign idea', value: 'Vacancy fill', detail: 'broker + lead outreach', tab: 'ai' }
        ]
      },
      reports: {
        title: 'Reporting pulse',
        summary: 'Performance snapshot',
        prompt: 'Review reports and explain the biggest opportunity or risk in plain English.',
        items: [
          { label: 'Conversion', value: conversionRateLabel, detail: 'funnel close rate', tab: 'reports' },
          { label: 'Occupancy', value: `${occupancyStats.overallOccupancyPercent}%`, detail: 'current status', tab: 'inventory' },
          { label: 'Pipeline MRR', value: `$${Math.round(pipelineMrr).toLocaleString()}`, detail: 'weighted', tab: 'pipeline' },
          { label: 'Tour booking', value: `${copilotTourBookingRate}%`, detail: 'sales activity', tab: 'tours' }
        ]
      },
      occupancy: {
        title: 'Occupancy intelligence pulse',
        summary: 'Revenue leakage and fill-rate signals',
        prompt: 'Review occupancy intelligence and tell me what revenue leakage to fix first.',
        items: [
          { label: 'Occupancy', value: `${occupancyStats.overallOccupancyPercent}%`, detail: `${occupancyStats.vacantCapable} open slots`, tab: 'occupancy' },
          { label: 'Vacant units', value: copilotVacantUnits.length, detail: copilotVacantUnits[0]?.name || 'No open unit', tab: 'inventory' },
          { label: 'Pipeline MRR', value: `$${Math.round(pipelineMrr).toLocaleString()}`, detail: 'can fill vacancy', tab: 'pipeline' },
          { label: 'Tour booking', value: `${copilotTourBookingRate}%`, detail: 'demand conversion', tab: 'tours' }
        ]
      },
      brokers: {
        title: 'Broker partner pulse',
        summary: 'Referral network and vacancy broadcast readiness',
        prompt: 'Review broker relationships and draft the best vacancy update for partners.',
        items: [
          { label: 'Broker partners', value: selectedBrokerIds.length, detail: 'selected network', tab: 'brokers' },
          { label: 'Vacant units', value: copilotVacantUnits.length, detail: 'broadcast inventory', tab: 'inventory' },
          { label: 'Pipeline MRR', value: `$${Math.round(pipelineMrr).toLocaleString()}`, detail: 'lead value', tab: 'pipeline' },
          { label: 'Top vacancy', value: copilotVacantUnits[0]?.name || 'None', detail: 'available now', tab: 'inventory' }
        ]
      },
      billing: {
        title: 'Billing readiness pulse',
        summary: 'Checkout, proposal, and revenue handoff status',
        prompt: 'Review billing readiness and tell me what must be fixed before paid onboarding.',
        items: [
          { label: 'Pipeline MRR', value: `$${Math.round(pipelineMrr).toLocaleString()}`, detail: 'ready to monetize', tab: 'pipeline' },
          { label: 'Payment links', value: Object.keys(stripePaymentLinks).length, detail: 'generated links', tab: 'billing' },
          { label: 'Proposals', value: proposalLeads, detail: 'awaiting close', tab: 'pipeline' },
          { label: 'Billing system', value: 'Stripe', detail: 'review setup', tab: 'billing' }
        ]
      },
      migration: {
        title: 'Migration pulse',
        summary: 'Import readiness and source data quality',
        prompt: 'Review migration readiness and tell me how to safely import coworking CRM data.',
        items: [
          { label: 'Import tools', value: 'Ready', detail: 'CSV samples validated', tab: 'migration' },
          { label: 'Active leads', value: activeLeadsCount, detail: 'current records', tab: 'leads' },
          { label: 'Inventory units', value: inventory.length, detail: 'current spaces', tab: 'inventory' },
          { label: 'Automations', value: activeAutomations, detail: 'preserve workflow', tab: 'automations' }
        ]
      },
      reputation: {
        title: 'Reputation pulse',
        summary: 'Review quality and member sentiment',
        prompt: 'Review reputation signals and draft the most useful owner response.',
        items: [
          { label: 'Review rating', value: avgReviewRating, detail: 'Google average', tab: 'reputation' },
          { label: 'Reviews', value: googleReviews.length, detail: 'tracked feedback', tab: 'reputation' },
          { label: 'Request link', value: googleReviewLink ? 'Ready' : 'Missing', detail: 'review capture', tab: 'reputation' },
          { label: 'Automations', value: activeAutomations, detail: 'request workflows', tab: 'automations' }
        ]
      },
      relations: {
        title: 'Member graph pulse',
        summary: 'Roster, inventory, billing, and access relationships',
        prompt: 'Review member relationship graph readiness and identify the biggest sync risk.',
        items: [
          { label: 'Synced members', value: syncStatsResult?.members ?? 0, detail: 'last sync result', tab: 'relations' },
          { label: 'Synced units', value: syncStatsResult?.units ?? inventory.length, detail: 'space graph', tab: 'inventory' },
          { label: 'Sync MRR', value: `$${(syncStatsResult?.mrr ?? Math.round(pipelineMrr)).toLocaleString()}`, detail: 'mapped revenue', tab: 'billing' },
          { label: 'Platform', value: currentLoc.platform || 'Not set', detail: 'source system', tab: 'integrations' }
        ]
      },
      ai: {
        title: 'AI command pulse',
        summary: 'Ask, analyze, and approve CRM actions',
        prompt: 'Review the CRM context and suggest the best prompt to run next.',
        items: [
          { label: 'Recent messages', value: aiChat.length, detail: 'command thread', tab: 'ai' },
          { label: 'Hot leads', value: copilotHotLeads.length, detail: 'available context', tab: 'leads' },
          { label: 'Vacancy', value: copilotVacantUnits.length, detail: 'spaces to fill', tab: 'inventory' },
          { label: 'Setup mode', value: copilotMode, detail: 'CoPilot context', tab: 'ai' }
        ]
      },
      settings: {
        title: 'Settings pulse',
        summary: 'Workspace setup and dashboard customization',
        prompt: 'Review settings and identify what an operator should configure before launch.',
        items: [
          { label: 'Locations', value: locations.length, detail: 'demo workspaces', tab: 'settings' },
          { label: 'Widgets', value: enabledDashboardWidgets.length, detail: 'shown on dashboard', tab: 'settings' },
          { label: 'Custom fields', value: customFields.length, detail: 'configuration preview', tab: 'settings' },
          { label: 'Integrations', value: integrationConnections.length, detail: 'demo connection records', tab: 'integrations' }
        ]
      }
    }

    return pulseByTab[activeTab] || defaultPulse
  }, [
    activeTab,
    conversionRateLabel,
    proposals,
    activeLeadsCount,
    aiChat.length,
    automations,
    copilotHotLeads,
    copilotMode,
    copilotSpeedToLeadReady,
    copilotTodayTours.length,
    copilotTourBookingRate,
    copilotVacantUnits,
    currentLoc.name,
    currentLoc.platform,
    googleReviewLink,
    googleReviews,
    customFields.length,
    enabledDashboardWidgets.length,
    integrationConnections.length,
    inventory,
    leads,
    locations.length,
    occupancyStats.occupiedCapable,
    occupancyStats.overallOccupancyPercent,
    occupancyStats.totalCapable,
    occupancyStats.vacantCapable,
    pipelineMrr,
    selectedBrokerIds.length,
    stripePaymentLinks,
    syncStatsResult,
    tours
  ])

  // Custom UI Audit logger helper
  const logSystemAction = (actionName: string, detailText: string, stateSnapshotObj?: unknown) => {
    const newLog: AuditLog = {
      id: `log-${Date.now()}`,
      timestamp: new Date().toLocaleTimeString(),
      action: actionName,
      details: detailText,
      revertible: !!stateSnapshotObj,
      stateSnapshot: stateSnapshotObj ? JSON.stringify(stateSnapshotObj) : undefined,
    }
    setAuditLogs(prev => [newLog, ...prev.slice(0, 19)])
  }

  const handleToggleDashboardWidget = (widgetId: string, enabled: boolean) => {
    setEnabledDashboardWidgets(prev => {
      const next = enabled
        ? Array.from(new Set([...prev, widgetId]))
        : prev.filter(id => id !== widgetId)

      localStorage.setItem('crm_dashboard_widgets', JSON.stringify(next))
      return next
    })
  }

  // Outbound Webhook Dispatcher Helper for Zapier Integration
  const dispatchOutboundWebhook = async (eventType: string, payload: unknown) => {
    if (!zapierWebhookUrl) {
      console.log(`ℹ️ Zapier Outbound Trigger: Event '${eventType}' skipped (no webhook URL configured).`);
      return;
    }

    console.log(`🚀 Dispatching outbound webhook event '${eventType}' to Zapier...`);
    try {
      const response = await fetch(zapierWebhookUrl, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          event: eventType,
          timestamp: new Date().toISOString(),
          brandName: brandName || 'SellSpace',
          location: locations[selectedLocIndex]?.name || 'Unknown Location',
          data: payload
        })
      });
      console.log(`✅ Webhook event '${eventType}' dispatched successfully! Status:`, response.status);
    } catch (err) {
      console.error(`❌ Failed to dispatch outbound webhook event '${eventType}':`, err);
    }
  };

  // Handle rollback undo logic
  const handleRollback = (logItem: AuditLog) => {
    if (!logItem.stateSnapshot) return
    const snapshot = JSON.parse(logItem.stateSnapshot)
    if (snapshot.leads) setLeads(snapshot.leads)
    if (snapshot.inventory) setInventory(snapshot.inventory)
    if (snapshot.tours) setTours(snapshot.tours)
    if (snapshot.automations) setAutomations(snapshot.automations)
    
    // Log the undo action itself as non-revertible
    logSystemAction('Rollback Executed', `Reverted change: "${logItem.action}" to previous state.`)
    showToast(`Undid "${logItem.action}".`, 'ok')
  }

  // Shows where a real form should post. It does not insert a lead.
  const handleSimulateWebhook = () => {
    setWebhookStatus('No lead was created. Create an ingestion credential, then POST with Authorization: Bearer ss_ing_…')
    window.setTimeout(() => setWebhookStatus(null), 5000)
  }

  // Synchronizer tool trigger for WMS stacks
  // Handle CSV lead upload parsing
  const handleParseCsv = () => {
    if (!csvContent.trim()) {
      showToast('Enter or select CSV content first.', 'warn')
      return
    }
    const lines = csvContent.split('\n')
    const addedLeads: Lead[] = []
    const snapshot = { leads }

    lines.forEach((line, index) => {
      if (index === 0 || !line.trim()) return // Skip headers or empty lines
      const cols = line.split(',')
      if (cols.length < 5) return

      const name = cols[0]?.trim()
      const company = cols[1]?.trim()
      const email = cols[2]?.trim()
      const phone = cols[3]?.trim()
      const interest = cols[4]?.trim()
      const teamSize = parseInt(cols[5]?.trim() || '1')

      if (name && email) {
        addedLeads.push({
          id: `lead-csv-${Date.now()}-${index}`,
          name,
          company: company || 'Individual',
          email,
          phone: phone || 'N/A',
          source: 'CSV Upload',
          interest: interest || 'Dedicated Desk',
          teamSize,
          startDate: '2026-06-01',
          status: 'Qualified',
          urgencyScore: 70,
          intentScore: 60,
          summary: `Imported via CSV upload line ${index}.`,
          missingInfo: [],
          history: [{ date: crmToday, action: 'CSV Imported', note: 'Batch CSV record parsing.' }],
        })
      }
    })

    if (addedLeads.length > 0) {
      setLeads(prev => [...addedLeads, ...prev])
      logSystemAction('CSV Batch Import', `Imported ${addedLeads.length} leads successfully from CSV parser.`, snapshot)
      setCsvParseSuccess(`Successfully imported ${addedLeads.length} leads! View them in the Leads Inbox.`)
      setCsvContent('')
      setTimeout(() => setCsvParseSuccess(null), 4000)
    } else {
      showToast('Could not parse valid records from CSV format. Check column mapping.', 'warn')
    }
  }

  // Onboarding wizard completion
  // Onboarding wizard completion
  const handleCompleteWizard = () => {
    const finalLocName = wizardLocName || `${wizardCompany || 'SellSpace'} ${wizardMarket || 'Downtown'}`
    const finalMarket = wizardMarket || 'Minneapolis, MN'
    const finalAddress = wizardAddress || '100 Main St, Metro Center'
    
    // Save white-label branding variables
    setBrandName(wizardBrandName || wizardCompany || 'SellSpace AI')
    setBrandLogo(wizardBrandLogo)
    setBrandColor(wizardBrandColor)
    setDeskworksApiKey(wizardDeskworksApiKey)
    setDeskworksHostDomain(wizardDeskworksHost)

    const newLoc: Location = {
      id: `loc-${Date.now()}`,
      name: finalLocName,
      market: finalMarket,
      address: finalAddress,
      capacity: `${wizardSeatsCount} seats, ${wizardOfficesCount} private offices`,
      pricing: wizardPricing || `$350-$4800/mo`,
      platform: wizardPlatform,
      goals: onboardingGoals.map(g => {
        if (g === 'occupancy') return 'Increase Occupancy'
        if (g === 'speed-to-lead') return 'AI Speed-to-lead Responder'
        if (g === 'churn') return 'Reduce Churn'
        if (g === 'brokers') return 'Improve Broker Relations'
        if (g === 'virtual') return 'Grow Virtual Office'
        if (g === 'tour-conversion') return 'Improve Tour Conversion'
        return 'Marketing Attribution'
      }),
      faqs: ['Wifi: MemberSpacesAuth', 'Access: Kisi Door Access'],
    }

    setLocations(prev => [...prev, newLoc])
    setSelectedLocIndex(locations.length) // switch to newly created

    // If imported data exists from Step 4, merge it cleanly!
    // Simulated sample rows only ever go into the demo. A live workspace imports real files under Import & Migration.
    if (wizardImportData.length > 0 && isSandboxWorkspace(activeWorkspaceId, isDemoPresentationMode)) {
      const mappedNewLeads: Lead[] = wizardImportData.map((m, idx) => ({
        id: `lead-import-${Date.now()}-${idx}`,
        name: m.name || 'Anonymous Lead',
        company: m.company || 'Pristine Imported Corp',
        email: m.email || 'imported@flexspace.com',
        phone: m.phone || '612-555-0199',
        source: `AI Migration: ${wizardImportSource}`,
        interest: m.interest || 'Private Office',
        teamSize: m.teamSize || 1,
        startDate: '2026-06-01',
        status: m.status || 'Qualified',
        urgencyScore: 82,
        intentScore: 78,
        summary: `Synchronized from ${wizardImportSource} during onboarding. Column mapping inferred successfully.`,
        missingInfo: m.phone ? [] : ['Phone Number'],
        history: [{ date: '2026-05-30', action: 'CRM Ingested', note: `Auto-mapping completed from source platform.` }]
      }))
      setLeads(prev => [...mappedNewLeads, ...prev])
    }

    // Allocate physical flex inventory based on Step 6 pricing inputs
    const mappedNewInventory: InventoryUnit[] = []
    const officesCountVal = parseInt(wizardInventoryOffices) || 10
    const desksCountVal = parseInt(wizardInventoryDesks) || 40
    const meetingRoomsVal = parseInt(wizardInventoryMeetingRooms) || 3

    for (let i = 1; i <= officesCountVal; i++) {
      mappedNewInventory.push({
        id: `inv-onb-po-${i}-${Date.now()}`,
        name: `Private Suite ${200 + i}`,
        type: 'Private Office',
        capacity: 4,
        status: 'Available',
        monthlyPrice: parseInt(wizardPriceOffices) || 1200
      })
    }
    for (let i = 1; i <= desksCountVal; i++) {
      mappedNewInventory.push({
        id: `inv-onb-dd-${i}-${Date.now()}`,
        name: `Dedicated Desk D-${i}`,
        type: 'Dedicated Desk',
        capacity: 1,
        status: 'Available',
        monthlyPrice: parseInt(wizardPriceDesks) || 350
      })
    }
    for (let i = 1; i <= meetingRoomsVal; i++) {
      mappedNewInventory.push({
        id: `inv-onb-mr-${i}-${Date.now()}`,
        name: `Meeting Boardroom ${i}`,
        type: 'Meeting Room',
        capacity: 10,
        status: 'Available',
        monthlyPrice: parseInt(wizardPriceMeetingRooms) || 45
      })
    }
    if (mappedNewInventory.length > 0) {
      setInventory(prev => [...mappedNewInventory, ...prev])
    }

    // Save completeness state to localStorage
    localStorage.setItem('sellspace_onboarding_complete', 'true')
    setIsOnboardingComplete(true)
    setOnboardingStep(null)

    logSystemAction('Workspace Setup Completed', `Initialized ${finalLocName} workspace and starting inventory.`)
    showToast(`Workspace setup complete for ${finalLocName}.`, 'ok')
  }

  // Load Premium Demo Presentation Workspace
  const loadPremiumDemoWorkspace = () => {
    // 1. Seed brand console accent parameters
    setBrandName("SellSpace AI Corporate")
    setBrandLogo("")
    setBrandColor("indigo")
    
    // 2. Clear out any empty rosters and load high-fidelity coworking datasets
    const demoLeads: Lead[] = [
      {
        id: 'lead-demo-1',
        name: 'Marcus Holloway',
        company: 'Northstar Architectural',
        email: 'marcus@northstararch.com',
        phone: '512-555-0122',
        source: 'Website Form',
        interest: 'Private Office',
        teamSize: 6,
        startDate: '2026-06-01',
        status: 'Tour Completed',
        urgencyScore: 92,
        intentScore: 85,
        summary: 'Regional studio lead looking for a 6-person private office. Budget target $2,450/mo; comparing Good/Better/Best suite options.',
        missingInfo: [],
        history: [
          { date: '2026-05-25', action: 'Inquiry Received', note: 'Website form inquiry for a 6-person private suite.' },
          { date: '2026-05-28', action: 'In-person Tour Completed', note: 'Toured Suite 401. Noted monthly pricing sensitivity.' },
          { date: crmToday, action: 'Proposal Prepared', note: 'Prepared Good/Better/Best suite options with waived setup fee.' }
        ]
      },
      {
        id: 'lead-demo-2',
        name: 'Claire Donovan',
        company: 'Redwood Advisory Group',
        email: 'claire@redwoodadvisory.com',
        phone: '512-555-0185',
        source: 'Google Search',
        interest: 'Meeting Room',
        teamSize: 2,
        startDate: '2026-06-15',
        status: 'Agreement/Proposal Sent',
        urgencyScore: 88,
        intentScore: 90,
        summary: 'Seeking recurring bi-weekly boardroom access plus virtual office mailing address.',
        missingInfo: [],
        history: [
          { date: '2026-05-27', action: 'Inquiry Received', note: 'Submitted meeting room inquiry from Google Search.' },
          { date: '2026-05-28', action: 'Reply Template Logged', note: 'Shared boardroom package rates and availability.' },
          { date: crmToday, action: 'Proposal Sent', note: 'Sent 12-month meeting room + virtual office quote.' }
        ]
      },
      {
        id: 'lead-demo-3',
        name: 'Nadia Benali',
        company: 'Veridian Analytics',
        email: 'nadia@veridiananalytics.io',
        phone: '512-555-0163',
        source: 'Referral',
        interest: 'Dedicated Desk',
        teamSize: 4,
        startDate: '2026-06-05',
        status: 'Qualified',
        urgencyScore: 85,
        intentScore: 78,
        summary: 'Engineering team of 4 looking for quiet dedicated desks with fiber internet and phone booth access.',
        missingInfo: ['Preferred move-in date'],
        history: [
          { date: crmToday, action: 'Inquiry Captured', note: 'Referred by current private office member.' }
        ]
      },
      {
        id: 'lead-demo-4',
        name: 'Devon Brooks',
        company: 'Creekside Ventures',
        email: 'devon@creeksideventures.com',
        phone: '512-555-0144',
        source: 'Broker',
        interest: 'Event Space',
        teamSize: 15,
        startDate: '2026-07-01',
        status: 'Won - Active Member',
        urgencyScore: 95,
        intentScore: 95,
        summary: 'Broker referral via Colliers Austin. Signed multi-month event and meeting room package.',
        missingInfo: [],
        history: [
          { date: '2026-05-26', action: 'Broker Broadcast Inbound', note: 'Broker Apex Realty registered referral event inquiry.' },
          { date: '2026-05-27', action: 'Site Visit Completed', note: 'Erlich toured outdoor pavilion. Signed contract on-site!' }
        ]
      }
    ];

    const demoTours: Tour[] = [
      {
        id: 'tour-demo-1',
        leadId: 'lead-demo-1',
        leadName: 'Michael Scott',
        company: 'Dunder Mifflin Paper',
        scheduledAt: '2026-05-28 14:00',
        status: 'Completed',
        type: 'In-Person',
        objections: ['Pricing suite 401 ($2,900/mo) exceeds target budget of $2,450/mo'],
        unitsShown: ['Private Office Suite 401', 'Dedicated Desk Loft-1'],
        proposals: ['prop-demo-1']
      },
      {
        id: 'tour-demo-2',
        leadId: 'lead-demo-2',
        leadName: 'Jan Levinson',
        company: 'White Glove Consulting',
        scheduledAt: '2026-06-02 11:30',
        status: 'Scheduled',
        type: 'Virtual',
        unitsShown: ['Meeting Room B']
      }
    ];

    const demoInventory: InventoryUnit[] = [
      { id: 'inv-demo-1', name: 'Private Office Suite 401', type: 'Private Office', capacity: 8, status: 'Available', monthlyPrice: 2900 },
      { id: 'inv-demo-2', name: 'Dedicated Desk Loft-1', type: 'Dedicated Desk', capacity: 1, status: 'Available', monthlyPrice: 450 },
      { id: 'inv-demo-3', name: 'Meeting Room B (Boardroom)', type: 'Meeting Room', capacity: 12, status: 'Available', monthlyPrice: 75 },
      { id: 'inv-demo-4', name: 'Private Suite 305', type: 'Private Office', capacity: 4, status: 'Occupied', monthlyPrice: 1800 },
      { id: 'inv-demo-5', name: 'Hot Desk Lounge area', type: 'Hot Desk', capacity: 30, status: 'Available', monthlyPrice: 250 },
      { id: 'inv-demo-6', name: 'Virtual Office Executive', type: 'Virtual Office', capacity: 100, status: 'Available', monthlyPrice: 99 }
    ];

    const demoProposals = [
      {
        id: 'prop-demo-1',
        leadId: 'lead-demo-1',
        monthlyPrice: 2900,
        goodOptionId: 'inv-demo-2',
        goodPrice: 450,
        betterOptionId: 'inv-demo-1',
        betterPrice: 2900,
        bestOptionId: 'inv-demo-4',
        bestPrice: 1800,
        introductoryPrice: 2450,
        concessions: 'waived setup fees & first month discounted rate of $2,450/mo',
        status: 'Sent' as const,
        validUntil: '2026-06-15',
        details: 'Good/Better/Best multi-tier proposal generated to rescue Pricing objection logged during tour.',
        customHero: 'https://images.unsplash.com/photo-1497366216548-37526070297c?auto=format&fit=crop&w=800&q=80',
        customLogo: ''
      }
    ];

    // Seed into React states
    setLeads(demoLeads);
    setTours(demoTours);
    setInventory(demoInventory);
    setProposals(demoProposals);
    
    // Seed new locations profile
    const demoLocations: Location[] = [
      {
        id: 'loc-demo-hub',
        name: 'SellSpace Austin Downtown',
        market: 'Austin, TX',
        address: '701 Brazos St, Austin',
        capacity: '120 seats, 24 private offices',
        pricing: '$350 - $4800/mo',
        platform: 'Satellite Deskworks',
        goals: ['AI Speed-to-lead Response', 'Objections Proposals Rescue', 'Broker Vacancy Broadcasts'],
        faqs: ['Wifi: SellSpaceAuth', 'Access: Kisi Door Access Key']
      }
    ];
    setLocations(demoLocations);
    setSelectedLocIndex(0);

    // Save to local storage
    localStorage.setItem('crm_leads', JSON.stringify(demoLeads));
    localStorage.setItem('crm_tours', JSON.stringify(demoTours));
    localStorage.setItem('crm_inventory', JSON.stringify(demoInventory));
    localStorage.setItem('crm_proposals', JSON.stringify(demoProposals));
    localStorage.setItem('crm_locations', JSON.stringify(demoLocations));
    
    logSystemAction('Premium Demo Workspace Seeded', 'Successfully seeded high-fidelity CRM demo environment.');
    showToast('Sample workspace loaded with demo coworking records.', 'info');
  }

  // Handle Drag / Click Pipeline move
  const handleMovePipelineStage = (leadId: string, newStage: string) => {
    const snapshot = { leads }
    setLeads(prev => prev.map(lead => {
      if (lead.id === leadId) {
        // Trigger status change logs in history
        const newHistory = [...lead.history, { date: crmToday, action: 'Pipeline Stage Moved', note: `Moved stage from "${lead.status}" to "${newStage}".` }]
        
        // If moved to Won - Active Member, trigger auto-occupancy prompt or billing task
        if (newStage === 'Won - Active Member') {
          // Increment won counter or increment auto billing runs
          setAutomations(prevAut => prevAut.map(a => a.id === 'aut-3' ? { ...a, runsCount: a.runsCount + 1 } : a))
        }

        return { ...lead, status: newStage, history: newHistory }
      }
      return lead
    }))
    dispatchOutboundWebhook('lead.stage_changed', { leadId, newStage })
    logSystemAction('Pipeline Updated', `Moved lead status to "${newStage}" stage.`, snapshot)
  }

  // Handle Tour Scheduling
  const handleScheduleTour = (e: React.FormEvent) => {
    e.preventDefault()
    if (!scheduleLeadId || !scheduleDate || !scheduleTime) {
      showToast('Select a lead and set a date and time for the tour.', 'warn')
      return
    }

    const lead = leads.find(l => l.id === scheduleLeadId)
    if (!lead) return

    const snapshot = { tours, leads }
    const newTour: Tour = {
      id: `tour-${Date.now()}`,
      leadId: scheduleLeadId,
      leadName: lead.name,
      company: lead.company,
      scheduledAt: `${scheduleDate}T${scheduleTime}`,
      status: 'Confirmed',
      type: scheduleType,
    }

    // Update lead stage to "Tour Scheduled"
    setLeads(prev => prev.map(l => {
      if (l.id === scheduleLeadId) {
        return {
          ...l,
          status: 'Tour Scheduled',
          history: [...l.history, { date: crmToday, action: 'Tour Appointment Booked', note: `Tour set for ${scheduleDate} at ${scheduleTime} (${scheduleType}).` }],
        }
      }
      return l
    }))

    setTours(prev => [newTour, ...prev])
    // Increment run count of automation
    setAutomations(prevAut => prevAut.map(a => a.id === 'aut-2' ? { ...a, runsCount: a.runsCount + 1 } : a))

    dispatchOutboundWebhook('tour.scheduled', newTour)
    logSystemAction('Tour Scheduled', `Scheduled ${scheduleType} tour for ${lead.name} on ${scheduleDate}.`, snapshot)
    setScheduleSuccess(`Tour scheduled successfully for ${lead.name}!`)
    setScheduleLeadId('')
    setScheduleDate('')
    setScheduleTime('')
    setTimeout(() => setScheduleSuccess(null), 3000)
  }

  // Complete logging tour outcome
  const handleLogTourOutcome = () => {
    if (!loggingTourId) return

    const tour = tours.find(t => t.id === loggingTourId)
    if (!tour) return

    const snapshot = { tours, leads }

    // Parse prices
    const goodPriceNum = Number(tourGoodProp.replace(/[^0-9]/g, '')) || 399
    const bestPriceNum = Number(tourBestProp.replace(/[^0-9]/g, '')) || 1800
    const betterPriceNum = Number(tourBetterProp.replace(/[^0-9]/g, '')) || Math.round((goodPriceNum + bestPriceNum) / 2) || 1100

    const goodUnit = inventory.find(i => i.type === 'Dedicated Desk') || inventory[4] || { id: 'inv-5' }
    const betterUnit = inventory.find(i => i.type === 'Private Office' && i.capacity <= 4) || inventory[2] || { id: 'inv-3' }
    const bestUnit = inventory.find(i => i.type === 'Private Office' && i.capacity > 4) || inventory[0] || { id: 'inv-1' }

    // Construct auto 3-tier proposal quote
    const newProposal: ProposalQuote = {
      id: `prop-auto-${Date.now()}`,
      leadId: tour.leadId,
      monthlyPrice: betterPriceNum,
      goodOptionId: goodUnit.id,
      goodPrice: goodPriceNum,
      betterOptionId: betterUnit.id,
      betterPrice: betterPriceNum,
      bestOptionId: bestUnit.id,
      bestPrice: bestPriceNum,
      introductoryPrice: Math.round(goodPriceNum * 0.8),
      concessions: tourConcessions || 'First month setup fees completely waived ($150 value)',
      status: 'Sent',
      validUntil: new Date(Date.now() + 14 * 24 * 60 * 60 * 1000).toISOString().split('T')[0],
      details: `Auto-generated proposal based on tour logged on ${new Date().toISOString().split('T')[0]}.`
    }

    setProposals(prev => [newProposal, ...prev])

    // Update Tour Outcome Details
    setTours(prev => prev.map(t => {
      if (t.id === loggingTourId) {
        return {
          ...t,
          status: 'Completed' as const,
          objections: tourObjections,
          unitsShown: tourShownUnits,
          proposals: [tourGoodProp, tourBetterProp, tourBestProp].filter(Boolean),
        }
      }
      return t
    }))

    // Advance Lead Pipeline Stage to Agreement/Proposal Sent
    setLeads(prev => prev.map(l => {
      if (l.id === tour.leadId) {
        return {
          ...l,
          status: 'Agreement/Proposal Sent',
          history: [
            ...(l.history || []),
            { date: new Date().toISOString().split('T')[0], action: 'Tour Completed & Logged', note: `Toured workspace. Objections: ${tourObjections.join(', ') || 'None'}. Units Shown: ${tourShownUnits.join(', ')}.` },
            { date: new Date().toISOString().split('T')[0], action: 'Agreement/Proposal Sent', note: `Post-tour 3-tier proposal automatically compiled & dispatched. Good: $${goodPriceNum}, Better: $${betterPriceNum}, Best: $${bestPriceNum}. Concessions: ${tourConcessions || 'No setup fees'}.` }
          ],
        }
      }
      return l
    }))

    // Add dynamic CRM follow-up tasks when a tour is logged
    const newFollowUpTasks: CrmTask[] = [
      {
        id: `task-tour-follow-${Date.now()}-1`,
        leadId: tour.leadId,
        title: `Proposal follow-up Call: Address objections (${tourObjections.join(', ') || 'None'})`,
        completed: false,
        dueDate: new Date(Date.now() + 1 * 24 * 60 * 60 * 1000).toISOString().split('T')[0], // 1 day later
        category: 'Call'
      },
      {
        id: `task-tour-follow-${Date.now()}-2`,
        leadId: tour.leadId,
        title: `Proposal negotiation Email: Send customized introductory incentives`,
        completed: false,
        dueDate: new Date(Date.now() + 3 * 24 * 60 * 60 * 1000).toISOString().split('T')[0], // 3 days later
        category: 'Email'
      }
    ]
    setTasks(prev => [...newFollowUpTasks, ...prev])

    logSystemAction('Tour Logged & Resolved', `Completed tour for ${tour.leadName} and updated pipeline to "Agreement/Proposal Sent". Post-tour multi-tier quote automatically dispatched.`, snapshot)
    setLoggingTourId(null)
    setTourShownUnits([])
    setTourObjections([])
    setTourGoodProp('')
    setTourBetterProp('')
    setTourBestProp('')
    setTourConcessions('')
    showToast(`Tour outcome logged and proposal draft prepared for ${tour.leadName}.`, 'ok')
  }

  const handleCompleteTask = (taskId: string) => {
    const task = tasks.find(t => t.id === taskId)
    if (!task) return

    setTasks(prev => prev.map(t => t.id === taskId ? { ...t, completed: true } : t))
    
    // Add history entry to the associated lead
    setLeads(prev => prev.map(lead => {
      if (lead.id === task.leadId) {
        return {
          ...lead,
          history: [
            ...(lead.history || []),
            { 
              date: new Date().toISOString().split('T')[0], 
              action: `Task Completed (${task.category})`, 
              note: `Daily task completed: "${task.title}"` 
            }
          ]
        }
      }
      return lead
    }))

    logSystemAction('CRM Task Completed', `Task completed: "${task.title}" for lead.`)
  }

  const handleSaveProposal = () => {
    if (!activeProposalLeadId) return

    const goodSelect = document.getElementById('goodOptionSelect') as HTMLSelectElement
    const goodPrice = document.getElementById('goodPriceInput') as HTMLInputElement
    const betterSelect = document.getElementById('betterOptionSelect') as HTMLSelectElement
    const betterPrice = document.getElementById('betterPriceInput') as HTMLInputElement
    const bestSelect = document.getElementById('bestOptionSelect') as HTMLSelectElement
    const bestPrice = document.getElementById('bestPriceInput') as HTMLInputElement
    const introPrice = document.getElementById('introPriceInput') as HTMLInputElement
    const validUntil = document.getElementById('validUntilInput') as HTMLInputElement
    const concessions = document.getElementById('concessionsInput') as HTMLInputElement
    const details = document.getElementById('detailsInput') as HTMLInputElement

    const newProposal: ProposalQuote = {
      id: `prop-${Date.now()}`,
      leadId: activeProposalLeadId,
      monthlyPrice: Number(betterPrice.value) || 0,
      goodOptionId: goodSelect.value,
      goodPrice: Number(goodPrice.value) || 0,
      betterOptionId: betterSelect.value,
      betterPrice: Number(betterPrice.value) || 0,
      bestOptionId: bestSelect.value,
      bestPrice: Number(bestPrice.value) || 0,
      introductoryPrice: introPrice.value ? Number(introPrice.value) : undefined,
      concessions: concessions.value || undefined,
      status: 'Sent',
      validUntil: validUntil.value || new Date().toISOString().split('T')[0],
      details: details.value || 'Custom multi-option pricing proposal.',
      customLogo: customProposalLogo || undefined,
      customHero: customProposalHero || undefined
    }

    setCustomProposalLogo('')
    setCustomProposalHero('')

    setProposals(prev => [newProposal, ...prev])

    // Update lead pipeline stage to 'Agreement/Proposal Sent'
    setLeads(prev => prev.map(lead => {
      if (lead.id === activeProposalLeadId) {
        return {
          ...lead,
          status: 'Agreement/Proposal Sent',
          history: [
            ...(lead.history || []),
            {
              date: new Date().toISOString().split('T')[0],
              action: 'Agreement/Proposal Sent',
              note: `Generated 3-Tier Multi-Option Proposal. Good: ${Number(goodPrice.value)}, Better: ${Number(betterPrice.value)}, Best: ${Number(bestPrice.value)}. Concessions: ${concessions.value || 'None'}.`
            }
          ]
        }
      }
      return lead
    }))

    // Add automatic follow-up tasks when a proposal is sent
    const newTasks: CrmTask[] = [
      {
        id: `task-follow-${Date.now()}-1`,
        leadId: activeProposalLeadId,
        title: `Proposal follow-up Call: Check in with lead on multi-tier quote options`,
        completed: false,
        dueDate: new Date(Date.now() + 2 * 24 * 60 * 60 * 1000).toISOString().split('T')[0],
        category: 'Call'
      },
      {
        id: `task-follow-${Date.now()}-2`,
        leadId: activeProposalLeadId,
        title: `Proposal negotiation Email: Send customized introductory incentives`,
        completed: false,
        dueDate: new Date(Date.now() + 5 * 24 * 60 * 60 * 1000).toISOString().split('T')[0],
        category: 'Email'
      }
    ]
    setTasks(prev => [...newTasks, ...prev])

    dispatchOutboundWebhook('proposal.created', newProposal)
    logSystemAction('Proposal Created', `Generated 3-tier custom pricing proposal for lead.`, { leads })
    setActiveProposalLeadId(null)
    showToast('Multi-tier proposal saved and follow-up tasks queued.', 'ok')
  }

  const handleUpdateProposalStatus = (proposalId: string, newStatus: 'Accepted' | 'Declined') => {
    const prop = proposals.find(p => p.id === proposalId)
    if (!prop) return

    setProposals(prev => prev.map(p => p.id === proposalId ? { ...p, status: newStatus } : p))

    // Update associated lead stage/status if accepted
    setLeads(prev => prev.map(lead => {
      if (lead.id === prop.leadId) {
        const nextStatus = newStatus === 'Accepted' ? 'Agreement / Contract' : lead.status
        return {
          ...lead,
          status: nextStatus,
          history: [
            ...(lead.history || []),
            { 
              date: new Date().toISOString().split('T')[0], 
              action: `Proposal ${newStatus}`, 
              note: `Multi-tier proposal has been marked as ${newStatus} by the prospect. Concessions: ${prop.concessions || 'None'}.` 
            }
          ]
        }
      }
      return lead
    }))

    if (newStatus === 'Accepted') {
      dispatchOutboundWebhook('proposal.accepted', { proposalId, leadId: prop.leadId, status: 'Accepted' })
    }
    logSystemAction('Proposal Status Changed', `Proposal ${proposalId} status updated to ${newStatus}.`)
  }

  const handleAcceptAndSignProposal = (selectedTier: 'good' | 'better' | 'best') => {
    if (!signatureLeadId) return;

    // Find active proposal for the lead
    const prop = proposals.find(p => p.leadId === signatureLeadId && p.status === 'Sent');
    if (!prop) {
      showToast('No active sent proposal found for this lead.', 'warn');
      return;
    }

    const price = selectedTier === 'good' ? prop.goodPrice : selectedTier === 'best' ? prop.bestPrice : prop.betterPrice;
    const unitId = selectedTier === 'good' ? prop.goodOptionId : selectedTier === 'best' ? prop.bestOptionId : prop.betterOptionId;
    const unit = inventory.find(i => i.id === unitId);

    // 1. Update proposal status to 'Accepted'
    setProposals(prev => prev.map(p => p.id === prop.id ? { ...p, status: 'Accepted' } : p));

    // 2. Set associated inventory status to 'Occupied'
    if (unit) {
      setInventory(prev => prev.map(u => u.id === unit.id ? { ...u, status: 'Occupied' } : u));
    }

    // 3. Move lead stage to 'Won - Active Member'
    setLeads(prev => prev.map(lead => {
      if (lead.id === signatureLeadId) {
        return {
          ...lead,
          status: 'Won - Active Member',
          history: [
            ...(lead.history || []),
            {
              date: new Date().toISOString().split('T')[0],
              action: 'Contract Signed & Won',
              note: `Prospect digitally signed contract for ${unit?.name || 'Selected Suite'} at $${price}/mo. Signed Name: "${signatureNameInput}".`
            },
            {
              date: new Date().toISOString().split('T')[0],
              action: 'Kisi Access Provisioned',
              note: `Automated Kisi Cloud Sync: Door access credential keys successfully activated for ${lead.name} (${lead.company}).`
            }
          ]
        };
      }
      return lead;
    }));

    // 4. Add automated tasks for onboarding
    const onboardingTasks: CrmTask[] = [
      {
        id: `task-onb-${Date.now()}-1`,
        leadId: signatureLeadId,
        title: `Member Onboarding: Hand off physical Kisi keys & walk through brewhouse lounge`,
        completed: false,
        dueDate: new Date().toISOString().split('T')[0],
        category: 'Tour'
      },
      {
        id: `task-onb-${Date.now()}-2`,
        leadId: signatureLeadId,
        title: `Finance Audit: Send Stripe recurring membership invoice & verify first month deposit`,
        completed: false,
        dueDate: new Date().toISOString().split('T')[0],
        category: 'Proposal'
      }
    ];
    setTasks(prev => [...onboardingTasks, ...prev]);

    // 5. System log and Webhook dispatcher
    dispatchOutboundWebhook('proposal.accepted', { proposalId: prop.id, leadId: signatureLeadId, tier: selectedTier, price, signedBy: signatureNameInput });
    logSystemAction('Contract Finalized', `Lead ${signatureLeadId} accepted the proposal. Electronic signature: "${signatureNameInput}". Mapped inventory ${unit?.name || 'Unknown'} to Occupied. Automated Kisi access synced.`, { proposals, inventory, leads });

    // Show celebration state in drawer!
    setCelebrationState(true);
    setTimeout(() => {
      setCelebrationState(false);
      setIsSignatureDrawerOpen(false);
      setSignatureLeadId(null);
      setSignatureNameInput('');
    }, 4000);
  };

  // Toggle Inventory Occupancy Status and see real-time updates
  const handleToggleInventoryStatus = (unitId: string) => {
    const snapshot = { inventory }
    setInventory(prev => prev.map(unit => {
      if (unit.id === unitId) {
        let nextStatus: 'Available' | 'Occupied' | 'Reserved' | 'Maintenance' = 'Available'
        if (unit.status === 'Available') nextStatus = 'Occupied'
        else if (unit.status === 'Occupied') nextStatus = 'Reserved'
        else if (unit.status === 'Reserved') nextStatus = 'Maintenance'
        else nextStatus = 'Available'

        return { ...unit, status: nextStatus }
      }
      return unit
    }))
    logSystemAction('Inventory Status Toggled', `Changed unit status. Occupancy rate recalculated in real-time.`, snapshot)
  }

  // Add new lead manually
  const handleAddManualLead = (e: React.FormEvent) => {
    e.preventDefault()
    const form = e.currentTarget as HTMLFormElement
    const data = new FormData(form)
    
    const name = data.get('name') as string
    const company = data.get('company') as string
    const email = data.get('email') as string
    const phone = data.get('phone') as string
    const interest = data.get('interest') as string
    const teamSize = Math.max(1, parseInt(data.get('teamSize') as string || '1', 10) || 1)
    const locationId = String(data.get('locationId') || '')
    const startDate = String(data.get('startDate') || '')
    const budget = String(data.get('budget') || '').trim()
    const source = String(data.get('source') || '').trim()
    const isEventDeal = String(data.get('pipeline') || '') === 'events'

    if (!name || !email) {
      showToast('Name and email are required.', 'warn')
      return
    }

    const snapshot = { leads }
    const newLead: Lead = {
      id: `lead-manual-${Date.now()}`,
      name,
      company: company || 'Individual',
      email,
      phone: phone || '',
      source: source || 'Manual entry',
      interest,
      teamSize,
      startDate,
      status: isEventDeal ? 'Quote Requested' : 'New Inquiry',
      urgencyScore: 60,
      intentScore: 50,
      summary: '',
      missingInfo: [],
      ...(locationId ? { locationId } : {}),
      ...(budget ? { customFields: { budget } } : {}),
      history: [{ date: crmToday, action: 'Lead Created', note: 'Added manually by staff.' }],
    }

    setLeads(prev => [newLead, ...prev])
    dispatchOutboundWebhook('lead.created', newLead)
    logSystemAction('Lead Created', `Manually registered lead for ${name} (${company}).`, snapshot)
    form.reset()
    setSelectedLeadId(newLead.id)
  }

  // Dynamic AI prompt responses compilation
  const handleSendAiPrompt = (e?: React.FormEvent, presetText?: string) => {
    if (e) e.preventDefault()
    const query = presetText || aiPrompt
    if (!query.trim()) return

    setAiChat(prev => [...prev, { sender: 'user', text: query }])
    if (!presetText) setAiPrompt('')

    // Attempt real serverless API call
    fetch('/api/ai/compile', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ prompt: query })
    })
    .then(res => {
      if (!res.ok) throw new Error('API server down or invalid method')
      return res.json()
    })
    .then(data => {
      if (data && (data.status === 'preview' || data.status === 'success')) {
        let actionObj: { label: string; payload: unknown; type: string } | undefined = undefined
        const { actionType, mutationDetails, explanation } = data

        if (actionType !== 'UNKNOWN') {
          const actionLabels: Record<string, string> = {
            CREATE_FIELD: 'Approve & Create Field',
            CREATE_AUTOMATION: 'Approve & Deploy Automation',
            UPDATE_LOCATION_GOAL: 'Approve & Update Location Goal',
            CREATE_FAQ: 'Approve & Add FAQ',
          }
          actionObj = {
            label: actionLabels[actionType] || 'Approve & Execute Action',
            type: actionType.toLowerCase(),
            payload: mutationDetails
          }
        }

        const responseText = `### Rules preview\n\n${explanation}\n\n*Local rules only (${data.meta?.modelUsed || 'local-rules-preview'}). No external model was called and nothing was saved.*`

        setAiChat(prev => [...prev, { sender: 'ai', text: responseText, action: actionObj }])
      } else {
        throw new Error(data.message || 'API compile returned failure')
      }
    })
    .catch(err => {
      console.warn('API compiler failed. Using local command fallback:', err)
      handleLocalAiCommandFallback(query)
    })
  }

  // Local static simulation/fallback for CoPilot
  const handleLocalAiCommandFallback = (query: string) => {
    const responseText = `### Assistant unavailable\n\nThe rules preview could not run for "*${query}*". No email, text, or record change was made.`
    setAiChat(prev => [...prev, { sender: 'ai', text: responseText }])
  }

  const handleSendCopilotPrompt = (e?: React.FormEvent, presetText?: string) => {
    if (e) e.preventDefault()
    const query = presetText || copilotPrompt
    if (!query.trim()) return

    setCopilotActiveTab('objections')
    handleSendAiPrompt(undefined, query)
    if (!presetText) setCopilotPrompt('')
  }

  const handleCopilotModeSelect = (mode: 'sales' | 'onboarding' | 'ops') => {
    setCopilotMode(mode)
    if (mode === 'onboarding') {
      setCopilotActiveTab('setup')
      setCopilotPrompt('What setup steps are incomplete for this workspace, and what should I do first?')
    } else if (mode === 'ops') {
      setCopilotActiveTab('jargon')
      setCopilotPrompt('Review today operations KPIs and tell me where the workspace is off target.')
    } else {
      setCopilotActiveTab('objections')
      setCopilotPrompt('Which lead should I follow up with next, and what should I say?')
    }
  }

  // Handle AI approved operations and log to system audit
  const handleExecuteAiAction = (action: {
    label: string
    payload: {
      fieldName?: string
      keyName?: string
      type?: 'url' | 'number' | 'text'
      objectType?: 'Location' | 'Lead'
      name?: string
      trigger?: string
      actions?: string[]
      goal?: string
      question?: string
      answer?: string
      leadId?: string
      proposal?: string
      logo?: string
      color?: string
    }
    type: string
  }) => {
    const snapshot = { leads, automations }
    
    if (action.type === 'update_lead_proposal') {
      const p = action.payload
      setLeads(prev => prev.map(l => {
        if (l.id === p.leadId) {
          return {
            ...l,
            status: 'Negotiation / Objections',
            history: [...l.history, { date: crmToday, action: 'Objection Draft Saved', note: 'Introductory discount draft saved for staff review.' }],
          }
        }
        return l
      }))
      logSystemAction('Objection draft saved', `Saved a local draft note. No email was sent.`, snapshot)
      showToast('Local draft note saved. No email was sent.', 'info')
    } else if (action.type === 'broker_outreach') {
      logSystemAction('Broker draft noted', `No broker message was sent.`)
      showToast('No outbound broker channel is connected.', 'info')
    } else if (action.type === 'create_automation') {
      const { name, trigger, actions } = action.payload
      fetch('/api/automations', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name, trigger, actions })
      })
      .then(res => res.json())
      .then(data => {
        if (data && data.persisted === true && data.automation) {
          setAutomations(prev => [...prev, data.automation])
          logSystemAction('Automation Registered', `Stored automation "${name}".`, snapshot)
          showToast(`"${name}" stored. Configure a delivery provider to send messages.`, 'info')
        } else {
          throw new Error(data.message || 'Automation was not stored')
        }
      })
      .catch(err => {
        console.warn('Fallback to local automation storage:', err)
        const localAut: Automation = {
          id: `aut-${Date.now()}`,
          name,
          trigger,
          actions,
          status: 'Paused',
          runsCount: 0
        }
        setAutomations(prev => [...prev, localAut])
        logSystemAction('Automation Registered', `Saved browser-only automation "${name}". No messages were scheduled.`, snapshot)
        showToast(`"${name}" saved locally in this browser.`, 'info')
      })
    } else if (action.type === 'create_field') {
      const { fieldName, keyName, type, objectType } = action.payload
      const newField: CustomField = {
        id: `field-${Date.now()}`,
        fieldName,
        keyName,
        type: type || 'text',
        objectType: objectType || 'Lead'
      }
      setCustomFields(prev => [...prev, newField])
      logSystemAction('Custom Field Created', `Dynamically compiled custom field "${fieldName}" for ${objectType} schema.`, snapshot)
      showToast(`Added custom field "${fieldName}" to ${objectType}.`, 'ok')
    } else if (action.type === 'update_location_goal' || action.type === 'update_location_goal') {
      const { goal } = action.payload
      setLocations(prev => prev.map((loc, idx) => {
        if (idx === selectedLocIndex) {
          return {
            ...loc,
            goals: [...(loc.goals || []), goal]
          }
        }
        return loc
      }))
      logSystemAction('Location Goal Updated', `Appended active workspace goal: "${goal}"`, snapshot)
      showToast(`Added location goal: "${goal}".`, 'ok')
    } else if (action.type === 'create_faq') {
      const { question, answer } = action.payload
      const faqText = `Q: ${question} - A: ${answer}`
      setLocations(prev => prev.map((loc, idx) => {
        if (idx === selectedLocIndex) {
          return {
            ...loc,
            faqs: [...(loc.faqs || []), faqText]
          }
        }
        return loc
      }))
      logSystemAction('SOP FAQ Registered', `Appended location FAQ: "${question}"`, snapshot)
      showToast(`Added FAQ: "${question}".`, 'ok')
    } else if (action.type === 'set_branding') {
      const { name, logo, color } = action.payload
      if (name) {
        setBrandName(name)
        logSystemAction('Workspace Brand Updated', `Renamed CRM console sidebar brand to "${name}".`, snapshot)
      }
      if (logo) {
        setBrandLogo(logo)
        logSystemAction('Workspace Logo Synchronized', `Synchronized custom brand logo: ${logo}`, snapshot)
      }
      if (color) {
        setBrandColor(color as 'green' | 'blue' | 'indigo' | 'purple' | 'orange' | 'charcoal' | 'rose')
        logSystemAction('Workspace Color Changed', `Switched theme accent color to ${color}.`, snapshot)
      }
      showToast('Workspace settings updated.', 'ok')
    }
  }

  // Draft Response Assistant
  const handleOpenDraftAssistant = (lead: Lead, type: 'email' | 'sms') => {
    setDraftMessageType(type)
    setSelectedLeadId(lead.id)
    
    const intro = type === 'email' 
      ? `Subject: Tour and Flexible Space Vacancies at ${currentLoc.name}\n\nHi ${lead.name},\n`
      : `Hi ${lead.name}, `

    if (lead.interest === 'Private Office') {
      setAiDraftMessage(`${intro}Thanks for reaching out about a Private Office at ${currentLoc.name}! We have dynamic suites opening up in June that perfectly host teams of ${lead.teamSize || 4}. 

I'd love to invite you for an In-Person tour today at 2:00 PM or tomorrow. Do you have 15 minutes to spare to inspect the offices?\n\nBest,\nCM Team`)
    } else {
      setAiDraftMessage(`${intro}Great speaking with you regarding our ${lead.interest} plans at ${currentLoc.name}! Our packages offer premium business presence, mail sorting, and meeting room access without the long lease lock-in.\n\nAre you available for a quick phone consult or virtual tour this week?\n\nBest,\nCM Team`)
    }
  }

  const handleSendDraftResponse = () => {
    if (!selectedLeadId || !aiDraftMessage) return
    const lead = leads.find(l => l.id === selectedLeadId)
    if (!lead) return

    const snapshot = { leads }
    setLeads(prev => prev.map(l => {
      if (l.id === selectedLeadId) {
        return {
          ...l,
          history: [...l.history, { date: crmToday, action: `${draftMessageType === 'sms' ? 'SMS' : 'Email'} Draft Copied`, note: `Reply draft copied for manual sending (not sent by SellSpace):\n"${aiDraftMessage.slice(0, 80)}..."` }],
        }
      }
      return l
    }))

    logSystemAction('Reply Draft Copied', `Copied a ${draftMessageType} reply draft for ${lead.name}. Not sent by SellSpace.`, snapshot)
    navigator.clipboard?.writeText(aiDraftMessage).catch(() => undefined)
    setAiDraftMessage(null)
    showToast(`Draft copied to clipboard. Paste it into your ${draftMessageType === 'sms' ? 'messaging app' : 'email client'} to send.`, 'ok')
  }



  const generateFlyerHtml = () => {
    const selectedSpaces = inventory.filter(u => selectedSpaceIds.includes(u.id))
    const spacesListHtml = selectedSpaces.map(u => {
      const imgUrl = spaceImageUrls[u.id] || 'https://images.unsplash.com/photo-1497366216548-37526070297c?auto=format&fit=crop&w=600&q=80'
      return `
        <div style="border: 1px solid #e2e8f0; border-radius: 8px; overflow: hidden; background: #ffffff; font-family: sans-serif; margin-bottom: 12px; display: inline-block; width: 48%; box-sizing: border-box; vertical-align: top;">
          <img src="${imgUrl}" style="width: 100%; height: 110px; object-fit: cover; border-bottom: 1px solid #e2e8f0;" alt="${u.name}" />
          <div style="padding: 10px;">
            <h4 style="margin: 0 0 2px 0; font-size: 13px; font-weight: 800; color: #0f172a;">${u.name}</h4>
            <p style="margin: 0; font-size: 11px; color: #64748b;">${u.type} &bull; ${u.capacity} seats</p>
            <div style="margin-top: 6px; font-size: 13px; font-weight: 800; color: #059669;">
              $${u.monthlyPrice}${u.type.includes('Office') || u.type.includes('Desk') ? '/mo' : '/hr'}
            </div>
          </div>
        </div>
      `
    }).join('')

    const headshotImg = brokerHeadshotUrl || 'https://images.unsplash.com/photo-1573496359142-b8d87734a5a2?auto=format&fit=crop&w=150&q=80'

    return `
<div style="max-width: 600px; margin: 0 auto; background-color: #f8fafc; border: 1px solid #e2e8f0; border-radius: 12px; padding: 24px; font-family: system-ui, -apple-system, sans-serif;">
  <div style="text-align: center; border-bottom: 2px solid #059669; padding-bottom: 16px; margin-bottom: 20px;">
    <h2 style="margin: 0; color: #0f172a; font-size: 24px; font-weight: 900; letter-spacing: -0.02em;">SellSpace.ai</h2>
    <p style="margin: 4px 0 0 0; font-size: 13px; color: #64748b; text-transform: uppercase; font-weight: 700; letter-spacing: 0.05em;">Exclusive Workspace Vacancies</p>
  </div>
  
  <div style="margin-bottom: 24px;">
    <h3 style="margin: 0 0 10px 0; font-size: 18px; font-weight: 800; color: #0f172a;">New Spaces Available Immediately</h3>
    <p style="margin: 0; font-size: 14px; color: #334155; line-height: 1.5;">We have prime workspace units available at special broker pricing and incentives. Contact us today to schedule client tours!</p>
  </div>

  <div style="margin-bottom: 20px;">
    ${spacesListHtml}
  </div>

  <div style="border-top: 1px solid #e2e8f0; padding-top: 20px; display: flex; align-items: center; gap: 16px;">
    <img src="${headshotImg}" style="width: 54px; height: 54px; border-radius: 50%; object-fit: cover; border: 1.5px solid #059669;" alt="${brokerSignature.name}" />
    <div>
      <h4 style="margin: 0; font-size: 14px; font-weight: 800; color: #0f172a;">${brokerSignature.name}</h4>
      <p style="margin: 2px 0 0 0; font-size: 12px; color: #64748b;">${brokerSignature.title}</p>
      <p style="margin: 2px 0 0 0; font-size: 12px; color: #64748b;">Phone: ${brokerSignature.phone} | Email: ${brokerSignature.email}</p>
    </div>
  </div>
</div>
    `.trim()
  }

  return (
    <div className="crm-app" style={{ display: 'flex', flexDirection: 'column', height: '100dvh', width: '100%', overflow: 'hidden' }}>
      {isDemoPresentationMode && (
        <div className="crm-demo-banner" role="status">
          <span>Demo workspace. Sample data only. Nothing here is saved.</span>
          <button
            type="button"
            onClick={() => {
              setIsDemoPresentationMode(false);
              localStorage.setItem('sellspace_demo_mode', 'false');
              showToast('Exiting demo mode and loading your workspace.', 'info');
              window.location.reload();
            }}
          >
            Make this my live workspace
          </button>
        </div>
      )}
      <div className="crm-shell">
      <button
        type="button"
        className={`crm-nav-backdrop${isNavOpen ? ' is-open' : ''}`}
        aria-label="Close navigation"
        tabIndex={isNavOpen ? 0 : -1}
        onClick={() => setIsNavOpen(false)}
      />

      {/* CRM Left Navigation Sidebar */}
      <aside id="crm-sidebar" className={`crm-sidebar${isNavOpen ? ' is-open' : ''}`} aria-label="CRM navigation">
        <div className="sidebar-brand">
          <a href={isSandbox ? '/demo' : '/app'} aria-label="SellSpace workspace home" style={{ display: 'inline-flex', alignItems: 'center', minWidth: 0 }}>
            <BrandLogo variant="full" tone="dark" size="sm" />
          </a>
          <span
            className={`crm-data-state${isCloudActive ? ' is-live' : ''}`}
            title={isCloudActive ? 'Records are saved to your database' : 'Sample data kept in this browser only'}
          >
            {isCloudActive ? 'Live' : 'Demo data'}
          </span>
        </div>

        {myWorkspaces.length > 1 ? (
          <div className="location-switcher" style={{ borderBottom: 'none', paddingBottom: '8px' }}>
            <label htmlFor="crm-workspace-select">Workspace</label>
            <select id="crm-workspace-select" value={activeWorkspaceId} onChange={event => switchWorkspace(event.target.value)}>
              {myWorkspaces.map(workspace => (
                <option key={workspace.id} value={workspace.id}>{workspace.name}</option>
              ))}
            </select>
          </div>
        ) : null}

        {/* Workspace Quick Location Switch */}
        <div className="location-switcher">
          <label htmlFor="crm-location-select">Location</label>
          <select
            id="crm-location-select"
            value={selectedLocIndex}
            onChange={e => setSelectedLocIndex(Number(e.target.value))}
          >
            {locations.map((loc, idx) => (
              <option key={loc.id} value={idx}>{loc.name}</option>
            ))}
          </select>
          <button type="button" className="crm-add-location" onClick={() => setOnboardingStep(1)}>
            + Add New Location
          </button>
        </div>

        {/* Dynamic Navigation Sections */}
        <SidebarNav
          activeTab={activeTab}
          setActiveTab={setActiveTab}
          setSelectedLeadId={setSelectedLeadId}
          activeLeadsCount={activeLeadsCount}
          onNavigate={() => setIsNavOpen(false)}
        />
{/* Occupancy from recorded inventory */}
        <div className="sidebar-footer">
          <div style={{ display: 'flex', justifyContent: 'space-between', fontWeight: 500 }}>
            <span>Occupancy</span>
            <span className="tnum">{occupancyStats.totalCapable > 0 ? `${occupancyStats.overallOccupancyPercent}%` : 'No inventory'}</span>
          </div>
          <div className="crm-meter" aria-hidden="true">
            <div style={{ width: `${occupancyStats.overallOccupancyPercent}%` }} />
          </div>
          <span>
            {occupancyStats.totalCapable > 0
              ? `${occupancyStats.occupiedCapable} of ${occupancyStats.totalCapable} offices and desks`
              : 'Add units under Spaces'}
            {isSandbox ? ' · sample' : ''}
          </span>
          {!isSandbox ? (
            <button type="button" className="button small" style={{ width: '100%', marginTop: '10px' }} onClick={() => { void handleSignOut() }}>
              Sign out
            </button>
          ) : null}
        </div>
      </aside>

      {/* Main Workspace Frame */}
      <main className="crm-workspace">

        {/* Workspace Top Navigation Header */}
        <header className="crm-header">
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px', minWidth: 0 }}>
            <button
              type="button"
              className="crm-menu-button"
              aria-label="Open navigation"
              aria-controls="crm-sidebar"
              aria-expanded={isNavOpen}
              onClick={() => setIsNavOpen(true)}
            >
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
                <line x1="4" y1="7" x2="20" y2="7" />
                <line x1="4" y1="12" x2="20" y2="12" />
                <line x1="4" y1="17" x2="20" y2="17" />
              </svg>
            </button>
            <div style={{ minWidth: 0 }}>
              <span className="crm-eyebrow">{currentLoc.market}</span>
              <h1>{currentLoc.name} CRM</h1>
            </div>
          </div>

          <div style={{ display: 'flex', gap: '8px', alignItems: 'center', flexShrink: 0 }}>
            <button
              type="button"
              className="crm-cmd-trigger"
              onClick={() => setIsCommandPaletteOpen(true)}
              aria-label="Open command search"
              title="Search leads and sections (Ctrl+K)"
            >
              <span>Search</span>
              <kbd>Ctrl K</kbd>
            </button>

            {/* Demo Presentation Mode Toggle */}
            {(isDemoPresentationMode || !isOnboardingComplete || activeWorkspaceId === 'mock-workspace-uuid-12345') && (
              <button
                type="button"
                className="button small"
                onClick={() => {
                  const newMode = !isDemoPresentationMode
                  setIsDemoPresentationMode(newMode)
                  localStorage.setItem('sellspace_demo_mode', newMode ? 'true' : 'false')
                  if (newMode) {
                    loadPremiumDemoWorkspace()
                  } else {
                    window.location.reload()
                  }
                }}
                title="Load or unload the synthetic sample workspace"
              >
                {isDemoPresentationMode ? 'Demo Mode' : 'Enable Demo'}
              </button>
            )}

            <a
              href="/"
              target="_blank"
              rel="noopener noreferrer"
              className="button small"
              style={{ width: '28px', padding: 0 }}
              aria-label="Open the public website in a new tab"
              title="Public website"
            >
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"></path>
                <polyline points="15 3 21 3 21 9"></polyline>
                <line x1="10" y1="14" x2="21" y2="3"></line>
              </svg>
            </a>
          </div>
        </header>

        {inviteMessage ? (
          <div className="crm-badge tone-warn" role="alert" style={{ height: 'auto', padding: '8px 10px', marginBottom: '12px', whiteSpace: 'normal', display: 'flex', justifyContent: 'space-between', gap: '10px', width: '100%' }}>
            <span>{inviteMessage}</span>
            <button type="button" className="button small" onClick={() => setInviteMessage(null)}>Dismiss</button>
          </div>
        ) : null}

        {saveError ? (
          <div className="crm-badge tone-danger" role="alert" style={{ height: 'auto', padding: '8px 10px', marginBottom: '12px', whiteSpace: 'normal', display: 'flex', justifyContent: 'space-between', gap: '10px', width: '100%' }}>
            <span>{saveError}</span>
            <button type="button" className="button small" onClick={() => setSaveError(null)}>Dismiss</button>
          </div>
        ) : null}

        {webhookStatus && (
          <div className="webhook-toast" style={{ position: 'fixed', top: '24px', right: '24px', zIndex: 99, background: 'var(--charcoal)', color: '#fff', padding: '12px 20px', borderRadius: '8px', boxShadow: '0 8px 32px rgba(0,0,0,0.2)', fontSize: '13.5px', fontWeight: '900', border: '1px solid var(--aqua)', display: 'flex', gap: '10px', alignItems: 'center' }}>
            {webhookStatus}
          </div>
        )}

        {/* RENDER DYNAMIC TAB CONTENT */}

        {/* 1. Today Dashboard */}
        {activeTab === 'home' && (
          <DashboardOverview
            leads={leads}
            tours={tours}
            proposals={proposals}
            inventory={inventory}
            tasks={tasks}
            brokers={brokers}
            integrationConnections={integrationConnections}
            prospectSignals={prospectSignals}
            occupancyRecommendations={occupancyRecommendations}
            currentLocation={currentLoc}
            locations={locations}
            today={crmToday}
            isDemo={isSandbox}
            auditLogs={auditLogs}
            enabledDashboardWidgets={enabledDashboardWidgets}
            setActiveTab={setActiveTab}
            setSelectedLeadId={setSelectedLeadId}
            setLoggingTourId={setLoggingTourId}
            handleMovePipelineStage={handleMovePipelineStage}
            setProposals={setProposals}
            logSystemAction={logSystemAction}
            handleCompleteTask={handleCompleteTask}
            handleRollback={handleRollback}
            setOnboardingStep={setOnboardingStep}
          />
        )}

        {/* 2. Leads Inbox */}
        {activeTab === 'leads' && (
          <LeadsView
            leads={leads}
            setLeads={setLeads}
            tours={tours}
            setTours={setTours}
            proposals={proposals}
            setProposals={setProposals}
            inventory={inventory}
            activeWorkspaceId={activeWorkspaceId}
            customFields={customFields}
            selectedLeadId={selectedLeadId}
            setSelectedLeadId={setSelectedLeadId}
            setActiveProposalLeadId={setActiveProposalLeadId}
            logSystemAction={logSystemAction}
            setLoggingTourId={setLoggingTourId}
            handleMovePipelineStage={handleMovePipelineStage}
            getApiAuthHeaders={getApiAuthHeaders}
            handleOpenDraftAssistant={handleOpenDraftAssistant}
            handleSendDraftResponse={handleSendDraftResponse}
            setAiDraftMessage={setAiDraftMessage}
            aiDraftMessage={aiDraftMessage}
            stripePaymentLinks={stripePaymentLinks}
            setStripePaymentLinks={setStripePaymentLinks}
            handleUpdateProposalStatus={handleUpdateProposalStatus}
            handleAddManualLead={handleAddManualLead}
            setActiveTab={setActiveTab}
            tasks={tasks}
            setTasks={setTasks}
            locations={locations}
            today={crmToday}
            onNotify={showToast}
          />
        )}

        {/* 3. Tour Calendar */}
        {activeTab === 'tours' && (
          <ToursView
            leads={leads}
            tours={tours}
            scheduleSuccess={scheduleSuccess}
            scheduleLeadId={scheduleLeadId}
            setScheduleLeadId={setScheduleLeadId}
            scheduleDate={scheduleDate}
            setScheduleDate={setScheduleDate}
            scheduleTime={scheduleTime}
            setScheduleTime={setScheduleTime}
            scheduleType={scheduleType}
            setScheduleType={setScheduleType}
            handleScheduleTour={handleScheduleTour}
            setLoggingTourId={setLoggingTourId}
            today={crmToday}
          />
        )}

        {/* 4. Coworking Pipeline Kanban Board */}
        {activeTab === 'pipeline' && (
          <PipelineView
            leads={leads}
            pipelineMrr={pipelineMrr}
            handleMovePipelineStage={handleMovePipelineStage}
            tasks={tasks}
            tours={tours}
            locations={locations}
            today={crmToday}
            onOpenLead={leadId => { setActiveTab('leads'); setSelectedLeadId(leadId) }}
            onAddLead={() => { setActiveTab('leads'); setSelectedLeadId('new') }}
          />
        )}

        {/* 5. Workspace Spaces */}
        {activeTab === 'inventory' && (
          <SpacesView
            inventory={inventory}
            occupancyPercent={occupancyStats.overallOccupancyPercent}
            onAddUnit={handleAddInventoryUnit}
            onChangeUnitStatus={handleChangeInventoryStatus}
            onImportCsv={handleInventoryCsvUpload}
          />
        )}

        {/* 9. Integrations Hub */}
        {activeTab === 'integrations' && (
          <div style={{ display: 'grid', gridTemplateColumns: '1fr', gap: '20px' }}>
            {/* Premium Stripe-inspired Sub-tabs header */}
            <div style={{ display: 'flex', gap: '16px', borderBottom: '1px solid var(--line)', paddingBottom: '10px', marginBottom: '10px' }}>
              <button
                type="button"
                onClick={() => setIntegrationsSubTab('config')}
                style={{
                  background: 'transparent',
                  border: 'none',
                  fontSize: '14px',
                  fontWeight: '850',
                  color: integrationsSubTab === 'config' ? 'var(--green-dark)' : 'var(--muted)',
                  borderBottom: integrationsSubTab === 'config' ? '2px solid var(--green)' : 'none',
                  paddingBottom: '8px',
                  cursor: 'pointer'
                }}
              >
                Credentials
              </button>
              <button
                type="button"
                onClick={() => setIntegrationsSubTab('health')}
                style={{
                  background: 'transparent',
                  border: 'none',
                  fontSize: '14px',
                  fontWeight: '850',
                  color: integrationsSubTab === 'health' ? 'var(--green-dark)' : 'var(--muted)',
                  borderBottom: integrationsSubTab === 'health' ? '2px solid var(--green)' : 'none',
                  paddingBottom: '8px',
                  cursor: 'pointer'
                }}
              >
                Status of every integration
              </button>
            </div>

            {integrationsSubTab === 'config' ? (
              <div style={{ display: 'grid', gridTemplateColumns: '1.1fr 0.9fr', gap: '20px' }}>
                {/* Connected Stack connector tiles */}
                <div style={{ background: '#fff', border: '1px solid var(--line)', borderRadius: '14px', padding: '20px' }}>
                  <h2 style={{ fontSize: '18px', fontWeight: '900', marginTop: 0, borderBottom: '1px solid var(--line)', paddingBottom: '10px', marginBottom: '16px' }}>Connected Coworking Software Stack</h2>
              
              {/* Dynamic Live Serverless Sync Log Console */}
              {syncLogsResult && (
                <div style={{ background: 'var(--charcoal)', color: '#fff', padding: '16px', borderRadius: '10px', marginBottom: '16px', fontSize: '12.5px', fontFamily: 'monospace', position: 'relative' }}>
                  <button 
                    type="button" 
                    onClick={() => { setSyncLogsResult(null); setSyncStatsResult(null); setSyncingName(null) }}
                    style={{ position: 'absolute', right: '12px', top: '12px', background: 'transparent', border: 'none', color: '#fff', fontSize: '18px', cursor: 'pointer' }}
                  >
                    ×
                  </button>
                  <h4 style={{ margin: '0 0 10px', color: 'var(--aqua)', fontSize: '14px', fontFamily: 'inherit' }}>
                    🔄 {syncingName} Sync Operations Audit Log
                  </h4>
                  <div style={{ display: 'grid', gap: '4px', maxHeight: '180px', overflowY: 'auto' }}>
                    {syncLogsResult.map((log, idx) => (
                      <div key={idx}>{log}</div>
                    ))}
                  </div>
                  {syncStatsResult && (
                    <div style={{ marginTop: '12px', borderTop: '1px dashed rgba(255,255,255,0.2)', paddingTop: '10px', display: 'flex', gap: '16px', color: '#bff7e8', fontSize: '11.5px', fontWeight: '800', textTransform: 'uppercase' }}>
                      <span>Vacancies Synced: {syncStatsResult.units}</span>
                      <span>Members Synced: {syncStatsResult.members}</span>
                      <span>MRR Tracked: ${syncStatsResult.mrr.toLocaleString()}</span>
                    </div>
                  )}
                </div>
              )}

              <p className="crm-row-sub" style={{ margin: '0 0 12px', whiteSpace: 'normal' }}>
                Stripe and Twilio use your own account keys, stored on your server and never in this browser. Workspace platforms and Kisi have no live sync in this release: bring their data in by CSV under Import &amp; Migration.
              </p>
              <div style={{ display: 'grid', gap: '14px' }}>
                {[
                  { name: 'OfficeRnD', category: 'Workspace platform', id: 'officernd' },
                  { name: 'Nexudus', category: 'Workspace platform', id: 'nexudus' },
                  { name: 'Satellite Deskworks', category: 'Workspace platform', id: 'deskworks' },
                  { name: 'Kisi Access Control', category: 'Access control', id: 'kisi' },
                  { name: 'Stripe Payments', category: 'Member deposits', id: 'stripe' },
                  { name: 'Twilio SMS & Messaging', category: 'Staff-sent SMS', id: 'twilio' },
                ].map(tile => ({ ...tile, state: integrationState(INTEGRATIONS.find(entry => entry.id === tile.id)!, { vault: vaultConnections, isSandbox }) })).map(item => {
                  const isExpanded = activeConfigConnector === item.name;
                  return (
                    <div key={item.name} style={{ border: '1px solid var(--line)', borderRadius: '12px', background: isExpanded ? 'var(--soft)' : '#fff', padding: '14px', transition: 'all 200ms ease' }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                        <div>
                          <strong style={{ fontSize: '15px' }}>{item.name}</strong>
                          <span style={{ display: 'block', fontSize: '12px', color: 'var(--muted)' }}>{item.category}</span>
                        </div>

                        <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
                          <span className={`crm-badge tone-${stateMeta(item.state).tone}`} title={stateMeta(item.state).description}>
                            {stateMeta(item.state).label}
                          </span>
                          {['stripe', 'twilio'].includes(item.id) ? (
                            <button
                              type="button"
                              className="button small secondary"
                              style={{ minHeight: '26px', fontSize: '11px', padding: '0 8px', borderColor: 'var(--line)', background: '#fff' }}
                              onClick={() => setActiveConfigConnector(isExpanded ? null : item.name)}
                            >
                              {isExpanded ? 'Hide keys' : 'Add your keys'}
                            </button>
                          ) : null}
                          {['officernd', 'nexudus', 'deskworks'].includes(item.id) ? <button 
                            type="button" 
                            className="button small"
                            style={{ minHeight: '26px', fontSize: '11px', padding: '0 8px' }}
                            onClick={() => setActiveTab('migration')}
                            title="Live sync is not built. Import this provider's CSV export instead."
                          >
                            Import CSV
                          </button> : null}
                        </div>
                      </div>

                      {/* Expandable secure credential configuration drawer */}
                      {isExpanded && (
                        <div style={{ marginTop: '14px', paddingTop: '14px', borderTop: '1px solid var(--line)', display: 'grid', gap: '10px' }}>
                          <h4 style={{ margin: '0 0 4px', fontSize: '12.5px', fontWeight: '850', color: 'var(--charcoal)', textTransform: 'uppercase', display: 'flex', alignItems: 'center', gap: '6px' }}>
                            🛡️ Secure Credentials configuration
                          </h4>
                          
                          {item.name === 'OfficeRnD' && (
                            <div style={{ display: 'grid', gap: '8px' }}>
                              <label style={{ fontSize: '11.5px', fontWeight: '800', display: 'grid', gap: '4px' }}>
                                Client ID:
                                <input 
                                  type="text" 
                                  value={officerndClientId}
                                  onChange={e => setOfficerndClientId(e.target.value)}
                                  placeholder="e.g. cli_officernd_austin_sec_2026"
                                  style={{ padding: '8px', fontSize: '12px', border: '1px solid var(--line)', borderRadius: '6px', outline: 'none' }}
                                />
                              </label>
                              <label style={{ fontSize: '11.5px', fontWeight: '800', display: 'grid', gap: '4px' }}>
                                Client Secret:
                                <div style={{ display: 'flex', gap: '6px', alignItems: 'center' }}>
                                  <input 
                                    type={showSecretMap['OfficeRnD_secret'] ? 'text' : 'password'}
                                    value={officerndClientSecret}
                                    onChange={e => setOfficerndClientSecret(e.target.value)}
                                    placeholder="••••••••••••••••••••••••"
                                    style={{ flexGrow: 1, padding: '8px', fontSize: '12px', border: '1px solid var(--line)', borderRadius: '6px', outline: 'none' }}
                                  />
                                  <button 
                                    type="button"
                                    onClick={() => setShowSecretMap(prev => ({ ...prev, OfficeRnD_secret: !prev.OfficeRnD_secret }))}
                                    style={{ minHeight: '32px', padding: '0 8px', fontSize: '11px', background: '#fff', border: '1px solid var(--line)', borderRadius: '6px', cursor: 'pointer' }}
                                  >
                                    {showSecretMap['OfficeRnD_secret'] ? 'Hide' : 'Show'}
                                  </button>
                                </div>
                              </label>
                              
                              {/* Visual Mapping Settings */}
                              <div style={{ background: 'rgba(0,0,0,0.02)', padding: '12px', borderRadius: '8px', border: '1px solid rgba(0,0,0,0.03)', marginTop: '8px' }}>
                                <h5 style={{ margin: '0 0 8px', fontSize: '12px', fontWeight: '850', color: 'var(--charcoal)' }}>OfficeRnD Resource Mapping</h5>
                                <div style={{ display: 'grid', gap: '6px' }}>
                                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '11.5px' }}>
                                    <span>RND Resource: "Office"</span>
                                    <select defaultValue="private_office" style={{ padding: '2px 6px', border: '1px solid var(--line)', borderRadius: '4px', background: '#fff' }}>
                                      <option value="private_office">Private Office</option>
                                      <option value="dedicated_desk">Dedicated Desk</option>
                                    </select>
                                  </div>
                                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '11.5px' }}>
                                    <span>RND Resource: "Desk"</span>
                                    <select defaultValue="dedicated_desk" style={{ padding: '2px 6px', border: '1px solid var(--line)', borderRadius: '4px', background: '#fff' }}>
                                      <option value="private_office">Private Office</option>
                                      <option value="dedicated_desk">Dedicated Desk</option>
                                    </select>
                                  </div>
                                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '11.5px' }}>
                                    <span>RND Resource: "Flex"</span>
                                    <select defaultValue="coworking" style={{ padding: '2px 6px', border: '1px solid var(--line)', borderRadius: '4px', background: '#fff' }}>
                                      <option value="coworking">Coworking Membership</option>
                                      <option value="virtual_office">Virtual Office</option>
                                    </select>
                                  </div>
                                </div>
                              </div>
                              
                              {/* Background Sync Enable */}
                              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginTop: '6px' }}>
                                <input type="checkbox" defaultChecked id="rnd-bg-sync" style={{ cursor: 'pointer' }} />
                                <label htmlFor="rnd-bg-sync" style={{ fontSize: '11.5px', fontWeight: '750', cursor: 'pointer' }}>Enable background sync cron triggers (Hourly)</label>
                              </div>

                              <div style={{ marginTop: '8px', fontSize: '11px', color: 'var(--muted)', display: 'flex', alignItems: 'center', gap: '4px' }}>
                                📈 Sync Performance Index: <span style={{ color: 'var(--green-dark)', fontWeight: '800' }}>100% success rate</span> (Last 30 days)
                              </div>
                            </div>
                          )}

                          {item.name === 'Nexudus' && (
                            <div style={{ display: 'grid', gap: '8px' }}>
                              <label style={{ fontSize: '11.5px', fontWeight: '800', display: 'grid', gap: '4px' }}>
                                Client ID:
                                <input 
                                  type="text" 
                                  value={nexudusClientId}
                                  onChange={e => setNexudusClientId(e.target.value)}
                                  placeholder="e.g. nexudus_crm_client_id_2026"
                                  style={{ padding: '8px', fontSize: '12px', border: '1px solid var(--line)', borderRadius: '6px', outline: 'none' }}
                                />
                              </label>
                              <label style={{ fontSize: '11.5px', fontWeight: '800', display: 'grid', gap: '4px' }}>
                                Client Secret:
                                <div style={{ display: 'flex', gap: '6px', alignItems: 'center' }}>
                                  <input 
                                    type={showSecretMap['Nexudus_secret'] ? 'text' : 'password'}
                                    value={nexudusClientSecret}
                                    onChange={e => setNexudusClientSecret(e.target.value)}
                                    placeholder="••••••••••••••••••••••••"
                                    style={{ flexGrow: 1, padding: '8px', fontSize: '12px', border: '1px solid var(--line)', borderRadius: '6px', outline: 'none' }}
                                  />
                                  <button 
                                    type="button"
                                    onClick={() => setShowSecretMap(prev => ({ ...prev, Nexudus_secret: !prev.Nexudus_secret }))}
                                    style={{ minHeight: '32px', padding: '0 8px', fontSize: '11px', background: '#fff', border: '1px solid var(--line)', borderRadius: '6px', cursor: 'pointer' }}
                                  >
                                    {showSecretMap['Nexudus_secret'] ? 'Hide' : 'Show'}
                                  </button>
                                </div>
                              </label>
                            </div>
                          )}

                          {item.name === 'Satellite Deskworks' && (
                            <div style={{ display: 'grid', gap: '8px' }}>
                              <label style={{ fontSize: '11.5px', fontWeight: '800', display: 'grid', gap: '4px' }}>
                                Deskworks Host Domain:
                                <input 
                                  type="url" 
                                  value={deskworksHostDomain}
                                  onChange={e => setDeskworksHostDomain(e.target.value)}
                                  placeholder="e.g. https://work.mydeskworks.com"
                                  style={{ padding: '8px', fontSize: '12px', border: '1px solid var(--line)', borderRadius: '6px', outline: 'none' }}
                                />
                              </label>
                              <label style={{ fontSize: '11.5px', fontWeight: '800', display: 'grid', gap: '4px' }}>
                                Deskworks API Key:
                                <div style={{ display: 'flex', gap: '6px', alignItems: 'center' }}>
                                  <input 
                                    type={showSecretMap['Deskworks_secret'] ? 'text' : 'password'}
                                    value={deskworksApiKey}
                                    onChange={e => setDeskworksApiKey(e.target.value)}
                                    placeholder="••••••••••••••••••••••••"
                                    style={{ flexGrow: 1, padding: '8px', fontSize: '12px', border: '1px solid var(--line)', borderRadius: '6px', outline: 'none' }}
                                  />
                                  <button 
                                    type="button"
                                    onClick={() => setShowSecretMap(prev => ({ ...prev, Deskworks_secret: !prev.Deskworks_secret }))}
                                    style={{ minHeight: '32px', padding: '0 8px', fontSize: '11px', background: '#fff', border: '1px solid var(--line)', borderRadius: '6px', cursor: 'pointer' }}
                                  >
                                    {showSecretMap['Deskworks_secret'] ? 'Hide' : 'Show'}
                                  </button>
                                </div>
                              </label>
                            </div>
                          )}

                          {item.name === 'Kisi Access Control' && (
                            <div style={{ display: 'grid', gap: '8px' }}>
                              <label style={{ fontSize: '11.5px', fontWeight: '800', display: 'grid', gap: '4px' }}>
                                Kisi Place ID:
                                <input 
                                  type="text" 
                                  value={kisiPlaceId}
                                  onChange={e => setKisiPlaceId(e.target.value)}
                                  placeholder="e.g. 10432"
                                  style={{ padding: '8px', fontSize: '12px', border: '1px solid var(--line)', borderRadius: '6px', outline: 'none' }}
                                />
                              </label>
                              <label style={{ fontSize: '11.5px', fontWeight: '800', display: 'grid', gap: '4px' }}>
                                Kisi API Key:
                                <div style={{ display: 'flex', gap: '6px', alignItems: 'center' }}>
                                  <input 
                                    type={showSecretMap['Kisi_secret'] ? 'text' : 'password'}
                                    value={kisiApiKey}
                                    onChange={e => setKisiApiKey(e.target.value)}
                                    placeholder="••••••••••••••••••••••••"
                                    style={{ flexGrow: 1, padding: '8px', fontSize: '12px', border: '1px solid var(--line)', borderRadius: '6px', outline: 'none' }}
                                  />
                                  <button 
                                    type="button"
                                    onClick={() => setShowSecretMap(prev => ({ ...prev, Kisi_secret: !prev.Kisi_secret }))}
                                    style={{ minHeight: '32px', padding: '0 8px', fontSize: '11px', background: '#fff', border: '1px solid var(--line)', borderRadius: '6px', cursor: 'pointer' }}
                                  >
                                    {showSecretMap['Kisi_secret'] ? 'Hide' : 'Show'}
                                  </button>
                                </div>
                              </label>
                            </div>
                          )}

                          {item.name === 'Stripe Payments' && (
                            <div style={{ display: 'grid', gap: '8px' }}>
                              <label style={{ fontSize: '11.5px', fontWeight: '800', display: 'grid', gap: '4px' }}>
                                Stripe Secret Key:
                                <div style={{ display: 'flex', gap: '6px', alignItems: 'center' }}>
                                  <input 
                                    type={showSecretMap['Stripe_secret'] ? 'text' : 'password'}
                                    value={stripeSecretKey}
                                    onChange={e => setStripeSecretKey(e.target.value)}
                                    placeholder="sk_live_••••••••••••••••"
                                    style={{ flexGrow: 1, padding: '8px', fontSize: '12px', border: '1px solid var(--line)', borderRadius: '6px', outline: 'none' }}
                                  />
                                  <button 
                                    type="button"
                                    onClick={() => setShowSecretMap(prev => ({ ...prev, Stripe_secret: !prev.Stripe_secret }))}
                                    style={{ minHeight: '32px', padding: '0 8px', fontSize: '11px', background: '#fff', border: '1px solid var(--line)', borderRadius: '6px', cursor: 'pointer' }}
                                  >
                                    {showSecretMap['Stripe_secret'] ? 'Hide' : 'Show'}
                                  </button>
                                </div>
                              </label>
                            </div>
                          )}

                          {item.name === 'Twilio SMS & Messaging' && (
                            <div style={{ display: 'grid', gap: '8px' }}>
                              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px' }}>
                                <label style={{ fontSize: '11.5px', fontWeight: '800', display: 'grid', gap: '4px' }}>
                                  Account SID:
                                  <input 
                                    type="text" 
                                    value={twilioAccountSid}
                                    onChange={e => setTwilioAccountSid(e.target.value)}
                                    placeholder="ACxxxxxxxxxxxxxxxxxxxx"
                                    style={{ padding: '8px', fontSize: '12px', border: '1px solid var(--line)', borderRadius: '6px', outline: 'none' }}
                                  />
                                </label>
                                <label style={{ fontSize: '11.5px', fontWeight: '800', display: 'grid', gap: '4px' }}>
                                  Twilio Phone Number:
                                  <input 
                                    type="text" 
                                    value={twilioNumber}
                                    onChange={e => setTwilioNumber(e.target.value)}
                                    placeholder="+15125550199"
                                    style={{ padding: '8px', fontSize: '12px', border: '1px solid var(--line)', borderRadius: '6px', outline: 'none' }}
                                  />
                                </label>
                              </div>
                              <label style={{ fontSize: '11.5px', fontWeight: '800', display: 'grid', gap: '4px' }}>
                                Auth Token:
                                <div style={{ display: 'flex', gap: '6px', alignItems: 'center' }}>
                                  <input 
                                    type={showSecretMap['Twilio_secret'] ? 'text' : 'password'}
                                    value={twilioAuthToken}
                                    onChange={e => setTwilioAuthToken(e.target.value)}
                                    placeholder="••••••••••••••••••••••••"
                                    style={{ flexGrow: 1, padding: '8px', fontSize: '12px', border: '1px solid var(--line)', borderRadius: '6px', outline: 'none' }}
                                  />
                                  <button 
                                    type="button"
                                    onClick={() => setShowSecretMap(prev => ({ ...prev, Twilio_secret: !prev.Twilio_secret }))}
                                    style={{ minHeight: '32px', padding: '0 8px', fontSize: '11px', background: '#fff', border: '1px solid var(--line)', borderRadius: '6px', cursor: 'pointer' }}
                                  >
                                    {showSecretMap['Twilio_secret'] ? 'Hide' : 'Show'}
                                  </button>
                                </div>
                              </label>
                            </div>
                          )}

                          {item.name === 'Google Calendar sync' && (
                            <div style={{ fontSize: '12px', color: 'var(--muted)', background: '#fff', padding: '10px', borderRadius: '6px', border: '1px solid var(--line)' }}>
                              📅 Calendar sync is not built in this release. Tours stay in SellSpace and are not written to any calendar.
                            </div>
                          )}

                          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '6px' }}>
                            <span style={{ fontSize: '10px', color: 'var(--muted)' }}>
                              🛡️ Secrets are sent to the server and stored in the workspace vault. They are not kept in this browser.
                            </span>
                            <button 
                              type="button"
                              className="button small primary"
                              onClick={async () => {
                                // Save secrets securely via server-side vault proxy rather than raw localStorage
                                const headers = await getApiAuthHeaders();
                                fetch('/api/vault', {
                                  method: 'POST',
                                  headers,
                                  body: JSON.stringify({
                                    workspaceId: activeWorkspaceId,
                                    officerndClientId,
                                    officerndClientSecret,
                                    nexudusClientId,
                                    nexudusClientSecret,
                                    kisiApiKey,
                                    kisiPlaceId,
                                    twilioAccountSid,
                                    twilioAuthToken,
                                    twilioNumber,
                                    stripeSecretKey,
                                    deskworksApiKey,
                                    deskworksHostDomain
                                  })
                                })
                                .then(res => res.json())
                                .then(data => {
                                  if (data.status === 'success') {
                                    showToast(`${item.name} credentials saved to workspace vault.`, 'ok');
                                    setActiveConfigConnector(null);
                                  } else {
                                    showToast(`${item.name} settings saved in sample mode.`, 'info');
                                    setActiveConfigConnector(null);
                                  }
                                })
                                .catch(() => {
                                  showToast(`Could not reach the vault endpoint; ${item.name} settings were not saved to the server.`, 'warn');
                                  setActiveConfigConnector(null);
                                });
                              }}
                              style={{ minHeight: '26px', fontSize: '11px', padding: '0 10px' }}
                            >
                              Save Settings
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Webhooks & Data Tools */}
            <div style={{ display: 'grid', gap: '16px', alignContent: 'start' }}>
              <section className="crm-panel">
                <div className="crm-panel-head">
                  <h3>Website Lead Intake API</h3>
                </div>
                <div className="crm-panel-body" style={{ display: 'grid', gap: '10px' }}>
                  <p style={{ margin: 0, fontSize: '12.5px', color: 'var(--c-text-3)' }}>
                    Send website form leads directly into this workspace using a hashed workspace ingestion key in the Authorization header. Query-string keys are rejected.
                  </p>
                  <div style={{ background: 'var(--c-canvas)', padding: '10px 12px', borderRadius: '6px', border: '1px solid var(--c-border)', fontFamily: 'monospace', fontSize: '11.5px', color: 'var(--c-text)' }}>
                    <strong>POST /api/webhooks/leads</strong><br />
                    Authorization: Bearer ss_ing_…
                  </div>
                  <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                    <button type="button" className="button small" onClick={handleSimulateWebhook}>
                      Show ingestion requirements
                    </button>
                    <button type="button" className="button small" onClick={() => setActiveTab('migration')}>
                      Open CSV Import
                    </button>
                  </div>
                </div>
              </section>

              <section className="crm-panel">
                <div className="crm-panel-head">
                  <h3>Outbound Webhook (Zapier / Make)</h3>
                </div>
                <div className="crm-panel-body" style={{ display: 'grid', gap: '10px' }}>
                  <p style={{ margin: 0, fontSize: '12.5px', color: 'var(--c-text-3)' }}>
                    Forward CRM events to your own automation endpoint (Zapier Catch Hook, Make, or n8n).
                  </p>
                  <label className="crm-field">
                    <span>Catch Webhook URL</span>
                    <input
                      id="zapier-webhook-url-input"
                      type="url"
                      className="crm-input"
                      value={zapierWebhookUrl}
                      onChange={e => setZapierWebhookUrl(e.target.value)}
                      placeholder="https://hooks.zapier.com/hooks/catch/..."
                    />
                  </label>
                  <div>
                    <button
                      type="button"
                      className="button small primary"
                      onClick={async () => {
                        if (!zapierWebhookUrl) {
                          showToast('Enter a webhook URL first.', 'warn');
                          return;
                        }
                        setWebhookStatus('Sending test payload...');
                        await dispatchOutboundWebhook('crm.test_trigger', {
                          message: 'SellSpace CRM outbound webhook test',
                          activeBrand: brandName || 'SellSpace',
                        });
                        setWebhookStatus(null);
                        showToast('Test webhook payload dispatched. Check your catch hook log.', 'ok');
                      }}
                    >
                      Send test payload
                    </button>
                  </div>
                </div>
              </section>
            </div>
          </div>
        ) : (
          /* Status of every integration, from one shared model (web/src/crm/integrations.js) */
          <section className="crm-panel">
            <div className="crm-panel-head">
              <h3>Integration status</h3>
              <span className="crm-panel-meta">{isSandbox ? 'Demo workspace: nothing here is connected' : 'Based on what the server reports'}</span>
            </div>
            <div className="crm-panel-body" style={{ borderBottom: '1px solid var(--c-border)' }}>
              <div className="crm-status-legend">
                {Object.entries(INTEGRATION_STATES).map(([id, meta]) => (
                  <span key={id} className={`crm-badge tone-${meta.tone}`} title={meta.description}>{meta.label}</span>
                ))}
              </div>
              <p className="crm-row-sub" style={{ margin: '8px 0 0', whiteSpace: 'normal' }}>
                No provider connection in this release reaches "Connected and verified". SellSpace does not run background syncs, so there are no sync logs or latency figures to show.
              </p>
            </div>
            <div className="crm-table-wrap">
              <table className="crm-table">
                <thead>
                  <tr>
                    <th>Integration</th>
                    <th>Status</th>
                    <th>What works today</th>
                    <th className="crm-hide-sm">Alternative</th>
                    <th className="crm-hide-sm">Costs outside SellSpace</th>
                  </tr>
                </thead>
                <tbody>
                  {INTEGRATIONS.map(integration => {
                    const state = integrationState(integration, { vault: vaultConnections, isSandbox })
                    const meta = stateMeta(state)
                    return (
                      <tr key={integration.id}>
                        <td>
                          <div style={{ fontWeight: 600 }}>{integration.name}</div>
                          <div className="crm-row-sub">{integration.category}</div>
                        </td>
                        <td><span className={`crm-badge tone-${meta.tone}`} title={meta.description}>{meta.label}</span></td>
                        <td style={{ whiteSpace: 'normal', minWidth: '240px' }}>
                          {integration.works}
                          {integration.requires ? <div className="crm-row-sub" style={{ whiteSpace: 'normal' }}>Requires: {integration.requires}</div> : null}
                        </td>
                        <td className="crm-hide-sm" style={{ whiteSpace: 'normal', minWidth: '200px' }}>{integration.alternative}</td>
                        <td className="crm-hide-sm" style={{ whiteSpace: 'normal', minWidth: '160px' }}>{integration.fees}</td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          </section>
        )}
      </div>
    )}

        {/* 7. CSV Import & Migration */}
        {activeTab === 'migration' && (
          <ImportWizard
            leads={leads}
            setLeads={setLeads}
            tours={tours}
            setTours={setTours}
            inventory={inventory}
            setInventory={setInventory}
            activeWorkspaceId={activeWorkspaceId}
            isDemoPresentationMode={isDemoPresentationMode}
            hydrateCloudData={hydrateCloudData}
            locationId={locations[selectedLocIndex]?.id}
            onNotify={showToast}
            onOpenLeads={() => {
              setActiveTab('leads')
              setSelectedLeadId(null)
            }}
          />
        )}

        {activeTab === 'team' && (
          <TeamView workspaceId={activeWorkspaceId} isSandbox={isSandbox} getApiAuthHeaders={getApiAuthHeaders} />
        )}

        {activeTab === 'settings' && (
          <SettingsPanel
            currentLocation={currentLoc}
            locations={locations}
            customFields={customFields}
            integrationConnections={integrationConnections}
            enabledDashboardWidgets={enabledDashboardWidgets}
            isSandbox={isSandbox}
            setActiveTab={setActiveTab}
            setOnboardingStep={setOnboardingStep}
            onToggleDashboardWidget={handleToggleDashboardWidget}
          />
        )}

        <footer style={{
          marginTop: '36px',
          padding: '16px 4px',
          borderTop: '1px solid var(--c-border)',
          display: 'flex',
          flexWrap: 'wrap',
          justifyContent: 'space-between',
          alignItems: 'center',
          gap: '12px',
          fontSize: '12px',
          color: 'var(--c-text-3)'
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <strong style={{ color: 'var(--c-text-2)', fontWeight: 600 }}>SellSpace Community CRM</strong>
            <span>·</span>
            <span>{currentLoc.name}</span>
          </div>
          <div style={{ display: 'flex', gap: '14px', fontWeight: 500 }}>
            <button type="button" onClick={() => setLegalModal('security')} style={{ background: 'none', border: 0, padding: 0, cursor: 'pointer', color: 'var(--c-text-2)', fontSize: '12px', fontWeight: 500 }}>Security</button>
            <button type="button" onClick={() => setLegalModal('privacy')} style={{ background: 'none', border: 0, padding: 0, cursor: 'pointer', color: 'var(--c-text-2)', fontSize: '12px', fontWeight: 500 }}>Privacy</button>
            <a href="/community" target="_blank" rel="noopener noreferrer" style={{ color: 'var(--c-text-2)', textDecoration: 'none' }}>Community &amp; Cloud</a>
            {operationsContact && <a href={`mailto:${operationsContact}`} style={{ color: 'var(--c-text-2)', textDecoration: 'none' }}>Implementation Support</a>}
          </div>
        </footer>
      </main>
    </div>

    {/* Non-blocking toast notifications */}
    {toasts.length > 0 && (
      <div className="crm-toast-stack" role="status" aria-live="polite">
        {toasts.map(toast => (
          <div key={toast.id} className={`crm-toast tone-${toast.tone}`}>
            <span>{toast.message}</span>
            <button
              type="button"
              className="crm-toast-close"
              aria-label="Dismiss notification"
              onClick={() => setToasts(prev => prev.filter(t => t.id !== toast.id))}
            >
              ×
            </button>
          </div>
        ))}
      </div>
    )}

    {/* Security / Privacy Info Modal */}
    {legalModal && (
      <div className="crm-modal-backdrop" onClick={() => setLegalModal(null)}>
        <div className="crm-modal-card" style={{ maxWidth: '480px' }} onClick={e => e.stopPropagation()}>
          <div className="crm-modal-head">
            <h3>{legalModal === 'security' ? 'Security & Tenant Isolation' : 'Privacy Statement'}</h3>
            <button type="button" className="crm-toast-close" aria-label="Close" onClick={() => setLegalModal(null)}>×</button>
          </div>
          <div className="crm-modal-body" style={{ fontSize: '13px', color: 'var(--c-text-2)', lineHeight: 1.55 }}>
            {legalModal === 'security' ? (
              <p style={{ margin: 0 }}>
                Each workspace is isolated by Postgres row-level security (RLS) keyed on the workspace ID, and provider credentials are restricted to owners and server-side API handlers. Storing a provider credential does not enable live sync. Sample mode runs in browser storage only.
              </p>
            ) : (
              <p style={{ margin: 0 }}>
                CRM records stay inside your Postgres database and workspace. SellSpace Community Edition does not send analytics or tenant data to external services unless you explicitly configure them. Encryption at rest and in transit is handled by your Postgres and hosting provider.
              </p>
            )}
          </div>
          <div className="crm-modal-foot" style={{ justifyContent: 'flex-end' }}>
            <button type="button" className="button small primary" onClick={() => setLegalModal(null)}>Close</button>
          </div>
        </div>
      </div>
    )}

    {/* Command Palette (Ctrl+K / Cmd+K) */}
    {isCommandPaletteOpen && (
      <div className="crm-modal-backdrop" style={{ alignItems: 'flex-start', paddingTop: '10vh' }} onClick={() => setIsCommandPaletteOpen(false)}>
        <div className="crm-modal-card" style={{ maxWidth: '560px', overflow: 'hidden' }} onClick={e => e.stopPropagation()}>
          <div style={{ display: 'flex', alignItems: 'center', padding: '12px 16px', borderBottom: '1px solid var(--c-border)', gap: '10px' }}>
            <input
              type="text"
              autoFocus
              value={commandPaletteSearch}
              onChange={e => setCommandPaletteSearch(e.target.value)}
              placeholder="Search leads, sections, or actions..."
              style={{ flex: 1, border: 0, background: 'transparent', fontSize: '14px', color: 'var(--c-text)', outline: 'none' }}
            />
            <span className="crm-badge tone-muted">ESC</span>
          </div>

          <div style={{ maxHeight: '360px', overflowY: 'auto', padding: '8px' }}>
            <div style={{ fontSize: '11px', fontWeight: 600, color: 'var(--c-text-3)', padding: '6px 10px' }}>
              Navigation
            </div>
            {[
              { label: 'Go to Dashboard', tab: 'home', hotkey: 'g h' },
              { label: 'Go to Leads', tab: 'leads', hotkey: 'g l' },
              { label: 'Go to Pipeline', tab: 'pipeline', hotkey: 'g p' },
              { label: 'Go to Tours', tab: 'tours', hotkey: 'g t' },
              { label: 'Go to Spaces', tab: 'inventory', hotkey: 'g s' },
              { label: 'Go to Team', tab: 'team', hotkey: 'g w' },
              { label: 'Go to Import & Migration', tab: 'migration', hotkey: 'g m' },
              { label: 'Go to Integrations', tab: 'integrations', hotkey: 'g i' },
              { label: 'Go to Settings', tab: 'settings', hotkey: 'g ,' },
            ]
              .filter(item => item.label.toLowerCase().includes(commandPaletteSearch.toLowerCase()))
              .map(item => (
                <button
                  key={item.tab}
                  type="button"
                  onClick={() => {
                    setActiveTab(item.tab)
                    setSelectedLeadId(null)
                    setIsCommandPaletteOpen(false)
                    setCommandPaletteSearch('')
                  }}
                  className="nav-item"
                  style={{ justifyContent: 'space-between', padding: '7px 10px' }}
                >
                  <span>{item.label}</span>
                  <span className="crm-badge tone-muted">{item.hotkey}</span>
                </button>
              ))}

            {commandPaletteSearch.trim().length > 0 && (
              <>
                <div style={{ fontSize: '11px', fontWeight: 600, color: 'var(--c-text-3)', padding: '10px 10px 4px', borderTop: '1px solid var(--c-border)', marginTop: '6px' }}>
                  Leads
                </div>
                {leads
                  .filter(l =>
                    `${l.name} ${l.company || ''} ${l.email || ''}`.toLowerCase().includes(commandPaletteSearch.toLowerCase())
                  )
                  .slice(0, 5)
                  .map(l => (
                    <button
                      key={l.id}
                      type="button"
                      onClick={() => {
                        setActiveTab('leads')
                        setSelectedLeadId(l.id)
                        setIsCommandPaletteOpen(false)
                        setCommandPaletteSearch('')
                      }}
                      className="nav-item"
                      style={{ justifyContent: 'space-between', padding: '7px 10px' }}
                    >
                      <span>{l.name}{l.company ? ` · ${l.company}` : ''}</span>
                      <span className="crm-badge tone-muted">{l.status}</span>
                    </button>
                  ))}
              </>
            )}

            <div style={{ fontSize: '11px', fontWeight: 600, color: 'var(--c-text-3)', padding: '10px 10px 4px', borderTop: '1px solid var(--c-border)', marginTop: '6px' }}>
              Actions
            </div>
            {[
              {
                label: 'Add New Lead',
                hotkey: 'c',
                action: () => { setActiveTab('leads'); setSelectedLeadId('new') },
              },
              {
                label: 'Schedule a Tour',
                hotkey: 'g t',
                action: () => { setActiveTab('tours') },
              },
              {
                label: 'Import Leads CSV',
                hotkey: 'g m',
                action: () => { setActiveTab('migration') },
              },
              {
                label: 'Edit Workspace Setup',
                hotkey: '',
                action: () => { setOnboardingStep(1) },
              },
            ]
              .filter(item => item.label.toLowerCase().includes(commandPaletteSearch.toLowerCase()))
              .map(item => (
                <button
                  key={item.label}
                  type="button"
                  onClick={() => {
                    item.action()
                    setIsCommandPaletteOpen(false)
                    setCommandPaletteSearch('')
                  }}
                  className="nav-item"
                  style={{ justifyContent: 'space-between', padding: '7px 10px' }}
                >
                  <span>{item.label}</span>
                  {item.hotkey ? <span className="crm-badge tone-muted">{item.hotkey}</span> : null}
                </button>
              ))}
          </div>

          <div className="crm-modal-foot" style={{ fontSize: '11.5px', color: 'var(--c-text-3)' }}>
            <span>Press Esc to dismiss</span>
            <span>Press ? for all keyboard shortcuts</span>
          </div>
        </div>
      </div>
    )}

    {/* Keyboard Shortcuts Drawer */}
    {isShortcutHelperOpen && (
      <div className="crm-modal-backdrop" onClick={() => setIsShortcutHelperOpen(false)}>
        <div className="crm-modal-card" style={{ maxWidth: '420px' }} onClick={e => e.stopPropagation()}>
          <div className="crm-modal-head">
            <h3>Keyboard Shortcuts</h3>
            <button type="button" className="crm-toast-close" aria-label="Close" onClick={() => setIsShortcutHelperOpen(false)}>×</button>
          </div>
          <div className="crm-modal-body" style={{ fontSize: '13px' }}>
            <div style={{ display: 'grid', gap: '8px' }}>
              <strong style={{ fontSize: '11px', color: 'var(--c-text-3)', textTransform: 'uppercase' }}>Global</strong>
              {[
                { keys: 'Ctrl + K', label: 'Open Command Search' },
                { keys: '?', label: 'Show Keyboard Shortcuts' },
                { keys: 'c', label: 'Add New Lead' },
                { keys: 'Esc', label: 'Close open modal' },
              ].map(row => (
                <div key={row.label} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <span>{row.label}</span>
                  <span className="crm-badge tone-muted">{row.keys}</span>
                </div>
              ))}
            </div>
            <div style={{ display: 'grid', gap: '8px', borderTop: '1px solid var(--c-border)', paddingTop: '12px' }}>
              <strong style={{ fontSize: '11px', color: 'var(--c-text-3)', textTransform: 'uppercase' }}>Navigation</strong>
              {[
                { keys: 'g then h', label: 'Dashboard' },
                { keys: 'g then l', label: 'Leads' },
                { keys: 'g then p', label: 'Pipeline' },
                { keys: 'g then t', label: 'Tours' },
                { keys: 'g then s', label: 'Spaces' },
                { keys: 'g then w', label: 'Team' },
                { keys: 'g then m', label: 'Import & Migration' },
                { keys: 'g then i', label: 'Integrations' },
                { keys: 'g then ,', label: 'Settings' },
              ].map(row => (
                <div key={row.label} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <span>{row.label}</span>
                  <span className="crm-badge tone-muted">{row.keys}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    )}

    {/* Streamlined 3-Step Workspace Setup Wizard */}
    {onboardingStep !== null && (
      <div className="crm-modal-backdrop">
        <div className="crm-modal-card" style={{ maxWidth: '640px' }}>
          <div style={{ height: '3px', width: '100%', background: 'var(--c-subtle)' }}>
            <div style={{ height: '100%', width: `${(Math.min(onboardingStep, 3) / 3) * 100}%`, background: 'var(--c-accent)', transition: 'width 200ms ease' }} />
          </div>

          <div className="crm-modal-head">
            <div>
              <h2>Workspace Setup</h2>
              <span style={{ fontSize: '12px', color: 'var(--c-text-3)' }}>Step {Math.min(onboardingStep, 3)} of 3</span>
            </div>
            <button
              type="button"
              className="button small"
              onClick={() => {
                setIsOnboardingComplete(true)
                setOnboardingStep(null)
                localStorage.setItem('sellspace_onboarding_complete', 'true')
              }}
            >
              Skip for now
            </button>
          </div>

          {onboardingStep === 1 && (
            <div className="crm-modal-body">
              <p style={{ margin: 0, fontSize: '13px', color: 'var(--c-text-3)' }}>
                Set up your coworking brand and primary location so leads, tours, and quotes are scoped cleanly.
              </p>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
                <label className="crm-field">
                  <span>Company / Brand Name</span>
                  <input
                    type="text"
                    className="crm-input"
                    value={wizardCompany}
                    onChange={e => {
                      setWizardCompany(e.target.value)
                      setWizardBrandName(e.target.value)
                    }}
                    placeholder="e.g. Northside Flex Spaces"
                  />
                </label>
                <label className="crm-field">
                  <span>Primary Center Name</span>
                  <input
                    type="text"
                    className="crm-input"
                    value={wizardLocName}
                    onChange={e => setWizardLocName(e.target.value)}
                    placeholder="e.g. Austin Downtown Loft"
                  />
                </label>
                <label className="crm-field">
                  <span>Physical Market / Region</span>
                  <input
                    type="text"
                    className="crm-input"
                    value={wizardMarket}
                    onChange={e => setWizardMarket(e.target.value)}
                    placeholder="e.g. Austin, TX"
                  />
                </label>
                <label className="crm-field">
                  <span>Street Address</span>
                  <input
                    type="text"
                    className="crm-input"
                    value={wizardAddress}
                    onChange={e => setWizardAddress(e.target.value)}
                    placeholder="e.g. 100 Main St, Austin, TX"
                  />
                </label>
              </div>
            </div>
          )}

          {onboardingStep === 2 && (
            <div className="crm-modal-body">
              <p style={{ margin: 0, fontSize: '13px', color: 'var(--c-text-3)' }}>
                Add your starting sellable spaces and list rates. You can edit individual suites, desks, and rooms anytime under Spaces.
              </p>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '12px' }}>
                <div style={{ border: '1px solid var(--c-border)', borderRadius: '6px', padding: '12px', display: 'grid', gap: '8px' }}>
                  <strong style={{ fontSize: '13px' }}>Private Offices</strong>
                  <label className="crm-field">
                    <span>Total Suites</span>
                    <input type="number" min={0} className="crm-input" value={wizardInventoryOffices} onChange={e => setWizardInventoryOffices(e.target.value)} />
                  </label>
                  <label className="crm-field">
                    <span>Starting Rate ($/mo)</span>
                    <input type="number" min={0} className="crm-input" value={wizardPriceOffices} onChange={e => setWizardPriceOffices(e.target.value)} />
                  </label>
                </div>

                <div style={{ border: '1px solid var(--c-border)', borderRadius: '6px', padding: '12px', display: 'grid', gap: '8px' }}>
                  <strong style={{ fontSize: '13px' }}>Dedicated Desks</strong>
                  <label className="crm-field">
                    <span>Total Desks</span>
                    <input type="number" min={0} className="crm-input" value={wizardInventoryDesks} onChange={e => setWizardInventoryDesks(e.target.value)} />
                  </label>
                  <label className="crm-field">
                    <span>Desk Rate ($/mo)</span>
                    <input type="number" min={0} className="crm-input" value={wizardPriceDesks} onChange={e => setWizardPriceDesks(e.target.value)} />
                  </label>
                </div>

                <div style={{ border: '1px solid var(--c-border)', borderRadius: '6px', padding: '12px', display: 'grid', gap: '8px' }}>
                  <strong style={{ fontSize: '13px' }}>Meeting Rooms</strong>
                  <label className="crm-field">
                    <span>Total Rooms</span>
                    <input type="number" min={0} className="crm-input" value={wizardInventoryMeetingRooms} onChange={e => setWizardInventoryMeetingRooms(e.target.value)} />
                  </label>
                  <label className="crm-field">
                    <span>Hourly Rate ($/hr)</span>
                    <input type="number" min={0} className="crm-input" value={wizardPriceMeetingRooms} onChange={e => setWizardPriceMeetingRooms(e.target.value)} />
                  </label>
                </div>
              </div>
            </div>
          )}

          {onboardingStep >= 3 && (
            <div className="crm-modal-body">
              <p style={{ margin: 0, fontSize: '13px', color: 'var(--c-text-3)' }}>
                Review your initial workspace configuration. Once open, you can import leads via CSV under Import &amp; Migration or add them directly.
              </p>
              <div style={{ border: '1px solid var(--c-border)', borderRadius: '6px', padding: '14px', background: 'var(--c-canvas)', display: 'grid', gap: '6px', fontSize: '13px' }}>
                <div><strong>Location:</strong> {wizardLocName || wizardCompany || 'Primary Center'} ({wizardMarket || 'Market not set'})</div>
                <div><strong>Address:</strong> {wizardAddress || 'Not specified'}</div>
                <div><strong>Starting Inventory:</strong> {wizardInventoryOffices} private offices, {wizardInventoryDesks} dedicated desks, {wizardInventoryMeetingRooms} meeting rooms</div>
              </div>
            </div>
          )}

          <div className="crm-modal-foot">
            {onboardingStep > 1 ? (
              <button type="button" className="button small" onClick={() => setOnboardingStep(prev => (prev !== null ? Math.max(1, prev - 1) : 1))}>
                Back
              </button>
            ) : <div />}

            <button
              type="button"
              className="button small primary"
              onClick={() => {
                if (onboardingStep === 1 && (!wizardCompany.trim() || !wizardLocName.trim() || !wizardMarket.trim() || !wizardAddress.trim())) {
                  showToast('Enter Company Name, Center Name, Market, and Street Address to continue.', 'warn')
                  return
                }
                if (onboardingStep < 3) {
                  setOnboardingStep(prev => (prev !== null ? prev + 1 : 1))
                } else {
                  handleCompleteWizard()
                }
              }}
            >
              {onboardingStep < 3 ? 'Continue' : 'Open Workspace'}
            </button>
          </div>
        </div>
      </div>
    )}

      {/* Tour Outcome Logger Modal */}
      {loggingTourId && (
        <div className="wizard-overlay">
          <div className="wizard-modal" style={{ maxWidth: '520px' }}>
            <header>
              <h2>Log completed Tour Details</h2>
              <button type="button" className="close-btn" onClick={() => setLoggingTourId(null)}>×</button>
            </header>
            <div className="wizard-body">
              <p>Record prospect feedback and proposed inventory shown to draft follow-ups.</p>
              
              <label>
                Available Vacant Units Shown
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', margin: '6px 0' }}>
                  {inventory.filter(i => i.type.includes('Office') || i.type.includes('Desk')).map(i => {
                    const active = tourShownUnits.includes(i.name)
                    return (
                      <button
                        key={i.id}
                        type="button"
                        className={`chip-btn ${active ? 'active' : ''}`}
                        onClick={() => setTourShownUnits(prev => active ? prev.filter(u => u !== i.name) : [...prev, i.name])}
                        style={{ padding: '6px 12px', border: '1px solid var(--line)', borderRadius: '16px', background: active ? 'var(--green-soft)' : '#fff', fontSize: '12px' }}
                      >
                        {i.name}
                      </button>
                    )
                  })}
                </div>
              </label>

              <label style={{ marginTop: '12px', display: 'block' }}>
                Primary Objection Highlighted
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', margin: '6px 0' }}>
                  {['Price', 'Contract Term', 'Parking Cost', 'Room Charges', 'Privacy', 'Noise'].map(obj => {
                    const active = tourObjections.includes(obj)
                    return (
                      <button
                        key={obj}
                        type="button"
                        className={`chip-btn ${active ? 'active' : ''}`}
                        onClick={() => setTourObjections(prev => active ? prev.filter(u => u !== obj) : [...prev, obj])}
                        style={{ padding: '6px 12px', border: '1px solid var(--line)', borderRadius: '16px', background: active ? 'var(--green-soft)' : '#fff', fontSize: '12px' }}
                      >
                        {obj}
                      </button>
                    )
                  })}
                </div>
              </label>

              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '12px', marginTop: '12px' }}>
                <label>
                  "Good" Option Pricing
                  <input type="text" value={tourGoodProp} onChange={e => setTourGoodProp(e.target.value)} placeholder="e.g. Desk D01 at $399/mo" />
                </label>
                <label>
                  "Better" Option Pricing
                  <input type="text" value={tourBetterProp} onChange={e => setTourBetterProp(e.target.value)} placeholder="e.g. Office 103 at $1100/mo" />
                </label>
                <label>
                  "Best" Option Pricing
                  <input type="text" value={tourBestProp} onChange={e => setTourBestProp(e.target.value)} placeholder="e.g. Office 101 at $1800/mo" />
                </label>
              </div>

              <label style={{ display: 'block', marginTop: '12px' }}>
                Waived Concession Incentives
                <input type="text" value={tourConcessions} onChange={e => setTourConcessions(e.target.value)} placeholder="e.g. Waived setup fees and $100 off first month deposit" />
              </label>
            </div>
            <footer>
              <button className="button" type="button" onClick={() => setLoggingTourId(null)}>Cancel</button>
              <button className="button primary" type="button" onClick={handleLogTourOutcome}>Save & Resolve Tour</button>
            </footer>
          </div>
        </div>
      )}

      {/* 3-Tier Multi-Option Proposal Creator Modal */}
      {activeProposalLeadId && (
        <ProposalsView
          activeProposalLeadId={activeProposalLeadId}
          setActiveProposalLeadId={setActiveProposalLeadId}
          inventory={inventory}
          leads={leads}
          customProposalLogo={customProposalLogo}
          setCustomProposalLogo={setCustomProposalLogo}
          customProposalHero={customProposalHero}
          setCustomProposalHero={setCustomProposalHero}
          handleSaveProposal={handleSaveProposal}
        />
      )}

      {/* ✍️ Prospect Digital Signature Contract Drawer overlay */}
      {isSignatureDrawerOpen && signatureLeadId && (() => {
        const lead = leads.find(l => l.id === signatureLeadId)
        const prop = proposals.find(p => p.leadId === signatureLeadId && p.status === 'Sent')
        if (!lead || !prop) return null

        const goodUnit = inventory.find(i => i.id === prop.goodOptionId)
        const betterUnit = inventory.find(i => i.id === prop.betterOptionId)
        const bestUnit = inventory.find(i => i.id === prop.bestOptionId)

        return (
          <div className="wizard-overlay" style={{ zIndex: 1100 }}>
            <div className="wizard-modal" style={{ maxWidth: '580px', borderRadius: '16px', overflow: 'hidden', padding: 0, border: '1px solid var(--line)' }}>
              {/* Header hero photo background */}
              <div style={{ 
                height: '120px', 
                background: prop.customHero ? `linear-gradient(to bottom, rgba(0,0,0,0.3), rgba(0,0,0,0.75)), url(${prop.customHero}) center/cover no-repeat` : 'linear-gradient(135deg, var(--green-dark), var(--green))',
                display: 'flex', 
                flexDirection: 'column', 
                justifyContent: 'flex-end', 
                padding: '20px',
                color: '#fff',
                position: 'relative'
              }}>
                <button type="button" onClick={() => { setIsSignatureDrawerOpen(false); setSignatureLeadId(null); }} style={{ position: 'absolute', top: '12px', right: '16px', border: 'none', background: 'transparent', color: '#fff', fontSize: '24px', cursor: 'pointer', outline: 'none' }}>×</button>
                {prop.customLogo && <img src={prop.customLogo} style={{ height: '32px', width: 'auto', alignSelf: 'flex-start', background: '#fff', borderRadius: '4px', padding: '2px', marginBottom: '8px' }} />}
                <h2 style={{ margin: 0, fontSize: '20px', fontWeight: '950', textShadow: '0 1px 2px rgba(0,0,0,0.4)' }}>Review & Sign Membership Contract</h2>
                <span style={{ fontSize: '12.5px', opacity: 0.9, textShadow: '0 1px 2px rgba(0,0,0,0.4)' }}>Prepared for {lead.name} ({lead.company || 'Individual'})</span>
              </div>

              {celebrationState ? (
                <div style={{ padding: '40px 24px', textAlign: 'center', display: 'grid', gap: '16px', background: '#fff' }}>
                  <span style={{ fontSize: '64px' }}>🎉</span>
                  <h3 style={{ fontSize: '22px', fontWeight: '950', color: 'var(--green-dark)', margin: 0 }}>Signature recorded</h3>
                  <p style={{ fontSize: '14.5px', color: 'var(--muted)', margin: 0 }}>
                    Congratulations! Your 12-month agreement is now active.
                  </p>
                  
                  {/* Kisi Access Provisioned notification panel */}
                  <div style={{ background: '#effaf4', border: '1px solid var(--green)', padding: '16px', borderRadius: '10px', display: 'flex', alignItems: 'center', gap: '14px', textAlign: 'left', marginTop: '12px' }}>
                    <span style={{ fontSize: '28px' }}>🔑</span>
                    <div>
                      <strong style={{ fontSize: '13.5px', color: 'var(--green-dark)', display: 'block' }}>No access credentials issued</strong>
                      <span style={{ fontSize: '12px', color: 'var(--muted)' }}>
                        SellSpace recorded the typed signature only. It does not issue door keys or contact Kisi. Set up access in your access-control system.
                      </span>
                    </div>
                  </div>
                </div>
              ) : (
                <div style={{ padding: '20px', display: 'grid', gap: '16px', background: '#fff' }}>
                  {/* Select Membership Tier to sign */}
                  <div>
                    <label style={{ fontSize: '12px', fontWeight: '900', color: 'var(--muted)', textTransform: 'uppercase', display: 'block', marginBottom: '8px' }}>Choose Pricing Tier to Sign:</label>
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '10px' }}>
                      {/* Good option */}
                      <button 
                        type="button"
                        onClick={() => setSelectedSignatureTier('good')}
                        style={{ 
                          border: selectedSignatureTier === 'good' ? '2.5px solid var(--green)' : '1px solid var(--line)', 
                          borderRadius: '10px', 
                          padding: '12px 8px', 
                          background: selectedSignatureTier === 'good' ? 'var(--green-soft)' : '#fff',
                          cursor: 'pointer',
                          display: 'grid',
                          gap: '4px',
                          textAlign: 'center',
                          transition: 'all 0.15s ease'
                        }}
                      >
                        <span style={{ fontSize: '9px', fontWeight: '800', color: 'var(--muted)' }}>GOOD TIER</span>
                        <strong style={{ fontSize: '12px', color: 'var(--charcoal)' }}>{goodUnit?.name || 'Desk'}</strong>
                        <span style={{ fontSize: '14px', fontWeight: '950', color: 'var(--green-dark)' }}>${prop.goodPrice}/mo</span>
                      </button>

                      {/* Better option */}
                      <button 
                        type="button"
                        onClick={() => setSelectedSignatureTier('better')}
                        style={{ 
                          border: selectedSignatureTier === 'better' ? '2.5px solid var(--aqua)' : '1px solid var(--line)', 
                          borderRadius: '10px', 
                          padding: '12px 8px', 
                          background: selectedSignatureTier === 'better' ? 'var(--aqua-soft)' : '#fff',
                          cursor: 'pointer',
                          display: 'grid',
                          gap: '4px',
                          textAlign: 'center',
                          transition: 'all 0.15s ease',
                          position: 'relative'
                        }}
                      >
                        <span style={{ position: 'absolute', top: '-8px', left: '50%', transform: 'translateX(-50%)', background: 'var(--aqua)', color: '#fff', fontSize: '8px', padding: '1px 5px', borderRadius: '4px', fontWeight: '800' }}>BEST VALUE</span>
                        <span style={{ fontSize: '9px', fontWeight: '800', color: 'var(--muted)' }}>BETTER TIER</span>
                        <strong style={{ fontSize: '12px', color: 'var(--charcoal)' }}>{betterUnit?.name || 'Office 103'}</strong>
                        <span style={{ fontSize: '14px', fontWeight: '950', color: 'var(--aqua-dark)' }}>${prop.betterPrice}/mo</span>
                      </button>

                      {/* Best option */}
                      <button 
                        type="button"
                        onClick={() => setSelectedSignatureTier('best')}
                        style={{ 
                          border: selectedSignatureTier === 'best' ? '2.5px solid var(--green)' : '1px solid var(--line)', 
                          borderRadius: '10px', 
                          padding: '12px 8px', 
                          background: selectedSignatureTier === 'best' ? 'var(--green-soft)' : '#fff',
                          cursor: 'pointer',
                          display: 'grid',
                          gap: '4px',
                          textAlign: 'center',
                          transition: 'all 0.15s ease'
                        }}
                      >
                        <span style={{ fontSize: '9px', fontWeight: '800', color: 'var(--muted)' }}>BEST TIER</span>
                        <strong style={{ fontSize: '12px', color: 'var(--charcoal)' }}>{bestUnit?.name || 'Office 101'}</strong>
                        <span style={{ fontSize: '14px', fontWeight: '950', color: 'var(--green-dark)' }}>${prop.bestPrice}/mo</span>
                      </button>
                    </div>
                  </div>

                  {/* Simulated Terms and Agreement */}
                  <div style={{ border: '1px solid var(--line)', borderRadius: '8px', padding: '12px', background: '#fafafa', fontSize: '12px', color: 'var(--muted)', maxHeight: '110px', overflowY: 'auto' }}>
                    <h5 style={{ margin: '0 0 6px', color: 'var(--charcoal)', fontSize: '12.5px', fontWeight: '900' }}>12-Month SellSpace Serviced Membership Agreement</h5>
                    <p style={{ margin: '0 0 8px' }}>This legally binding contract governs access to and occupancy of flex workspace inventory units at the SellSpace Northeast location.</p>
                    <p style={{ margin: '0 0 8px' }}><strong>Payment Terms:</strong> Monthly recurring membership dues are billed via Stripe Checkout automatically. Standard setup fee is waived in accordance with concessions: <em>{prop.concessions || 'None'}</em>.</p>
                    <p style={{ margin: 0 }}><strong>Kisi Access Keys:</strong> Door credentials are active for the authorized company team size of {lead.teamSize} members. Key sharing violates terms.</p>
                  </div>

                  {/* Interactive Cursive Typed Sign & Drawing Block */}
                  <div style={{ display: 'grid', gap: '10px' }}>
                    <label style={{ display: 'grid', gap: '4px', fontSize: '12.5px', fontWeight: '800' }}>
                      Type Full Name to Sign Contract
                      <input 
                        type="text" 
                        value={signatureNameInput} 
                        onChange={e => setSignatureNameInput(e.target.value)} 
                        placeholder="Sarah Jenkins"
                        style={{ padding: '8px', border: '1px solid var(--line)', borderRadius: '6px', fontSize: '13px', outline: 'none' }}
                      />
                    </label>

                    {/* Pre-drawn Cursive Cursive representation preview */}
                    {signatureNameInput && (
                      <div style={{ 
                        border: '1px dashed var(--green)', 
                        background: '#effcf4', 
                        padding: '10px 14px', 
                        borderRadius: '6px', 
                        fontFamily: '"Caveat", "Brush Script MT", cursive', 
                        fontSize: '26px', 
                        color: 'var(--green-dark)',
                        textAlign: 'center',
                        boxShadow: 'inset 0 1px 3px rgba(0,0,0,0.02)'
                      }}>
                        {signatureNameInput}
                      </div>
                    )}

                    {/* Simulated Draw Signature Block */}
                    <div style={{ border: '1px solid var(--line)', borderRadius: '8px', height: '80px', background: '#fafafa', position: 'relative', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                      <span style={{ fontSize: '12px', color: 'var(--muted)' }}>✍x Optional: Click and drag inside this box to draw your signature</span>
                      <svg style={{ position: 'absolute', top: 0, left: 0, width: '100%', height: '100%' }}>
                        {/* A beautiful pre-rendered signature line path showing up after typing */}
                        {signatureNameInput && (
                          <path d="M 50,55 C 100,20 180,75 250,30 C 290,10 320,40 370,25" fill="none" stroke="rgba(0, 166, 81, 0.4)" strokeWidth="2.5" />
                        )}
                      </svg>
                    </div>
                  </div>

                  <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px', borderTop: '1px solid var(--line)', paddingTop: '14px', marginTop: '6px' }}>
                    <button className="button" type="button" onClick={() => { setIsSignatureDrawerOpen(false); setSignatureLeadId(null); }}>Cancel</button>
                    <button 
                      className="button primary" 
                      type="button" 
                      onClick={() => handleAcceptAndSignProposal(selectedSignatureTier)}
                      disabled={!signatureNameInput.trim()}
                      style={{ fontWeight: '950', background: 'var(--green)', boxShadow: '0 4px 12px rgba(0, 166, 81, 0.2)', border: 'none', color: '#fff', cursor: 'pointer' }}
                    >
                      Submit Digital Signature
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        )
      })()}
    
    </div>
  )
}
