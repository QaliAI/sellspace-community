import React, { useState, useMemo, useRef } from 'react'
import { buildImport, type ImportResult } from '../../leadImport'
import { generateImportIntelligence } from '../../importIntelligence'
import { NORMALIZED_FIELDS_OPTIONS } from '../constants'
import { getApiAuthHeaders, isSandboxWorkspace } from '../helpers'
import { runClientSideIngest, runClientSideStagePreview } from '../importHelpers'
import type { Lead, Tour, InventoryUnit } from '../types'

interface ImportWizardProps {
  leads: Lead[];
  setLeads: React.Dispatch<React.SetStateAction<Lead[]>>;
  tours: Tour[];
  setTours: React.Dispatch<React.SetStateAction<Tour[]>>;
  inventory: InventoryUnit[];
  setInventory: React.Dispatch<React.SetStateAction<InventoryUnit[]>>;
  activeWorkspaceId: string;
  isDemoPresentationMode: boolean;
  hydrateCloudData: () => Promise<void>;
  locationId?: string;
  onNotify?: (message: string, tone?: 'info' | 'ok' | 'warn' | 'danger') => void;
  onOpenLeads?: () => void;
}

export function ImportWizard({
  leads,
  setLeads,
  tours,
  setTours,
  inventory,
  setInventory,
  activeWorkspaceId,
  isDemoPresentationMode,
  hydrateCloudData,
  locationId,
  onNotify,
  onOpenLeads
}: ImportWizardProps) {
  const notify = (message: string, tone: 'info' | 'ok' | 'warn' | 'danger' = 'info') => {
    if (onNotify) onNotify(message, tone)
  }
  const [migrationLogs, setMigrationLogs] = useState<string[]>([])
  const [migrationBackups, setMigrationBackups] = useState<Array<{ id: string; timestamp: string; leads: Lead[]; tours: Tour[]; inventory: InventoryUnit[]; batchId?: string }>>([])
  const [migrationSourcePlatform, setMigrationSourcePlatform] = useState<string>('HubSpot')
  const [migrationColumnsMapped, setMigrationColumnsMapped] = useState<Record<string, string>>({
    'Company': 'company',
    'Full Name': 'name',
    'Email Address': 'email',
    'Phone': 'phone',
    'Lead Status': 'status',
    'Space Interest': 'interest'
  })
  const [migrationFileName, setMigrationFileName] = useState<string>('')
  const [migrationRawData, setMigrationRawData] = useState<any[]>([])
  const [migrationImport, setMigrationImport] = useState<ImportResult | null>(null)
  const migrationFileInputRef = useRef<HTMLInputElement | null>(null)
  const [activeWizardTab, setActiveWizardTab] = useState<'intelligence' | 'mapping' | 'preview' | 'final'>('intelligence')
  const [migrationMappingStatuses, setMigrationMappingStatuses] = useState<Record<string, 'suggested' | 'approved' | 'ignored' | 'needs_review'>>({})
  const [migrationStagedPreview, setMigrationStagedPreview] = useState<any | null>(null)
  const [isGeneratingStagedPreview, setIsGeneratingStagedPreview] = useState<boolean>(false)
  const [migrationIngestSummary, setMigrationIngestSummary] = useState<{ totalProcessed: number; insertedCount: number; mergedCount: number } | null>(null)
  const [isIngesting, setIsIngesting] = useState<boolean>(false)

  const importIntelligence = useMemo(() => {
    if (!migrationImport || !migrationRawData) return null
    return generateImportIntelligence(migrationImport.headers, migrationRawData)
  }, [migrationImport, migrationRawData])

  const handleMigrationFile = async (file: File) => {
    try {
      const text = await file.text()
      const existingEmails = leads.map(l => l.email).filter(Boolean)
      const result = buildImport(text, file.name, existingEmails)
      if (result.total === 0) {
        notify('No rows found. Make sure the file has a header row and at least one data row.', 'warn')
        return
      }

      const isSandbox = isSandboxWorkspace(activeWorkspaceId, isDemoPresentationMode)
      const t = new Date().toLocaleTimeString()

      if (!isSandbox) {
        setMigrationLogs(prev => [
          ...prev,
          `[${t}] Initiating secure file upload to CRM storage nodes...`
        ])

        try {
          const headers = await getApiAuthHeaders()
          const res = await fetch('/api/leads/upload', {
            method: 'POST',
            headers,
            body: JSON.stringify({
              workspaceId: activeWorkspaceId,
              fileName: file.name,
              fileContent: text
            })
          })

          if (!res.ok) {
            const errData = await res.json().catch(() => ({}))
            throw new Error(errData.message || errData.error || `Server responded with status ${res.status}`)
          }

          const data = await res.json()
          result.batchId = data.batchId

          setMigrationLogs(prev => [
            ...prev,
            `[${t}] Ingesting file: ${file.name} (${result.format.toUpperCase()})`,
            `[${t}] Secure server upload completed. Batch ID: ${data.batchId}`,
            `[${t}] Format detected: ${result.platform}. ${result.headers.length} columns, ${result.total} rows.`,
            `[${t}] Auto-mapped: ${Object.entries(result.headerToField).map(([h, f]) => `"${h}"→${f}`).join(', ') || 'none'}.`,
            ...(result.firstNameHeader || result.lastNameHeader ? [`[${t}] Composed full name from split first/last name columns.`] : []),
            ...(result.unmappedHeaders.length ? [`[${t}] Unmapped columns (ignored): ${result.unmappedHeaders.join(', ')}.`] : []),
            ...(result.missingImportant.length ? [`[${t}] Could not match: ${result.missingImportant.join(', ')}. Adjust the mapping below before importing.`] : []),
            `[${t}] ${result.valid} valid, ${result.invalid} need attention, ${result.duplicates} duplicate(s) detected.`,
          ])

        } catch (err: any) {
          console.error('Secure spreadsheet upload failed:', err)
          setMigrationLogs(prev => [
            ...prev,
            `[${t}] Server upload failed: ${err.message}`,
            `[${t}] Continuing with the preview in this browser only.`
          ])
        }
      } else {
        setMigrationLogs(prev => [
          ...prev,
          `[${t}] Ingesting file (sandbox): ${file.name} (${result.format.toUpperCase()})`,
          `[${t}] Format detected: ${result.platform}. ${result.headers.length} columns, ${result.total} rows.`,
          `[${t}] Auto-mapped: ${Object.entries(result.headerToField).map(([h, f]) => `"${h}"→${f}`).join(', ') || 'none'}.`,
          ...(result.firstNameHeader || result.lastNameHeader ? [`[${t}] Composed full name from split first/last name columns.`] : []),
          ...(result.unmappedHeaders.length ? [`[${t}] Unmapped columns (ignored): ${result.unmappedHeaders.join(', ')}.`] : []),
          ...(result.missingImportant.length ? [`[${t}] Could not match: ${result.missingImportant.join(', ')}. Adjust the mapping below before importing.`] : []),
          `[${t}] ${result.valid} valid, ${result.invalid} need attention, ${result.duplicates} duplicate(s) detected.`,
        ])
      }

      const intel = generateImportIntelligence(result.headers, result.rows)
      const initialMappings: Record<string, string> = {}
      const initialStatuses: Record<string, 'suggested' | 'approved' | 'ignored' | 'needs_review'> = {}
      intel.mappings.forEach(m => {
        initialMappings[m.sourceHeader] = m.normalizedField
        initialStatuses[m.sourceHeader] = m.status as any
      })

      setMigrationImport(result)
      setMigrationRawData(result.rows)
      setMigrationColumnsMapped(initialMappings)
      setMigrationMappingStatuses(initialStatuses)
      setMigrationSourcePlatform(result.platform)
      setMigrationFileName(file.name)
      setMigrationStagedPreview(null)
      setActiveWizardTab('mapping')

    } catch (err: any) {
      notify(`Could not read that file: ${err.message}`, 'danger')
    }
  }

  const generatePreview = async () => {
    if (!migrationImport || !migrationRawData) return
    setIsGeneratingStagedPreview(true)
    const existingEmails = leads.map(l => l.email).filter(Boolean) as string[]
    const objectType = importIntelligence?.objectType || 'Contacts'
    
    // Construct mappings payload
    const mappings: Record<string, string> = {}
    Object.keys(migrationColumnsMapped).forEach(key => {
      const status = migrationMappingStatuses[key]
      if (status === 'ignored') {
        mappings[key] = 'ignore'
      } else if (status === 'needs_review') {
        mappings[key] = 'needs_review'
      } else {
        mappings[key] = migrationColumnsMapped[key]
      }
    })

    try {
      const isSandbox = isSandboxWorkspace(activeWorkspaceId, isDemoPresentationMode)
      let stagedPreviewData: any = null

      if (!isSandbox) {
        try {
          const headers = await getApiAuthHeaders()
          const res = await fetch('/api/leads/stage-preview', {
            method: 'POST',
            headers,
            body: JSON.stringify({
              workspaceId: activeWorkspaceId,
              batchId: migrationImport.batchId || 'local-draft',
              objectType,
              mappings,
              rows: migrationRawData,
              existingEmails
            })
          })

          if (res.ok) {
            const data = await res.json()
            stagedPreviewData = data.stagedPreview
          } else {
            console.warn('API stage-preview returned error, using fallback')
          }
        } catch (apiErr) {
          console.warn('API fetch failed, falling back to local simulation:', apiErr)
        }
      }

      if (!stagedPreviewData) {
        // Run client-side staging fallback
        stagedPreviewData = runClientSideStagePreview(
          activeWorkspaceId || 'sandbox',
          migrationImport.batchId || 'local-draft',
          objectType,
          mappings,
          migrationRawData,
          existingEmails
        )
      }

      setMigrationStagedPreview(stagedPreviewData)
      setMigrationLogs(prev => [
        ...prev,
        `[${new Date().toLocaleTimeString()}] Preview ready.`,
        `[${new Date().toLocaleTimeString()}] Summary: ${stagedPreviewData.summary.readyCount} ready, ${stagedPreviewData.summary.needsReviewCount} review, ${stagedPreviewData.summary.skipCount} skip.`
      ])
      setActiveWizardTab('preview')
    } catch (err: any) {
      console.error('Failed to generate staged preview:', err)
      notify(`Error generating staged preview: ${err.message}`, 'danger')
    } finally {
      setIsGeneratingStagedPreview(false)
    }
  }

  const handleFinalImport = async () => {
    if (!migrationImport || !migrationRawData) return
    
    // Construct active mappings (incorporating approved/ignored/needs_review overrides)
    const mappings: Record<string, string> = {}
    Object.keys(migrationColumnsMapped).forEach(key => {
      const status = migrationMappingStatuses[key]
      if (status === 'ignored') {
        mappings[key] = 'ignore'
      } else if (status === 'needs_review') {
        mappings[key] = 'needs_review'
      } else {
        mappings[key] = migrationColumnsMapped[key]
      }
    })

    const objectType = importIntelligence?.objectType || 'Contacts'
    const isSandbox = isSandboxWorkspace(activeWorkspaceId, isDemoPresentationMode)
    const importLocationId = locationId || (isSandbox ? 'loc-sellspace-ne' : '')

    if (!isSandbox && !importLocationId) {
      const message = 'Select or add a location before importing into this workspace.'
      setMigrationLogs(prev => [
        ...prev,
        `[${new Date().toLocaleTimeString()}] Import blocked: ${message}`
      ])
      notify(message, 'warn')
      return
    }

    setIsIngesting(true)

    // Capture DB snapshot snapshot before modifying lists
    const snapshotId = `bk-${Date.now()}`
    const snapshotTime = new Date().toLocaleTimeString()
    const newSnapshot = {
      id: snapshotId,
      timestamp: snapshotTime,
      leads: [...leads],
      tours: [...tours],
      inventory: [...inventory],
      batchId: migrationImport?.batchId || 'local-draft'
    }
    setMigrationBackups(prev => [newSnapshot, ...prev])

    try {
      let resultSummary: { totalProcessed: number; insertedCount: number; mergedCount: number } | null = null

      if (!isSandbox) {
        try {
          const headers = await getApiAuthHeaders()
          const res = await fetch('/api/leads/ingest', {
            method: 'POST',
            headers,
            body: JSON.stringify({
              workspaceId: activeWorkspaceId,
              batchId: migrationImport?.batchId || 'local-draft',
              objectType,
              mappings,
              rows: migrationRawData,
              defaultLocationId: importLocationId
            })
          })

          if (res.ok) {
            const data = await res.json()
            resultSummary = data.summary
            // Refetch database data to update CRM Portal views!
            await hydrateCloudData()
          } else {
            const errData = await res.json().catch(() => ({}))
            throw new Error(errData.message || errData.error || `Server responded with status ${res.status}`)
          }
        } catch (apiErr) {
          console.warn('API fetch final ingest failed:', apiErr)
          throw apiErr
        }
      }

      if (!resultSummary && isSandbox) {
        // Local simulation fallback
        const localResult = runClientSideIngest(
          objectType,
          mappings,
          migrationRawData,
          leads,
          importLocationId
        )
        setLeads(localResult.updatedLeadsList)
        localStorage.setItem('crm_leads', JSON.stringify(localResult.updatedLeadsList))
        resultSummary = localResult.summary
      }

      setMigrationIngestSummary(resultSummary)
      setMigrationLogs(prev => [
        ...prev,
        `[${new Date().toLocaleTimeString()}] Import finished.`,
        `[${new Date().toLocaleTimeString()}] ${resultSummary?.insertedCount} added, ${resultSummary?.mergedCount} merged into existing records.`
      ])
      setActiveWizardTab('final')
    } catch (err: any) {
      console.error('Failed to complete final ingest:', err)
      notify(`Error during final import: ${err.message}`, 'danger')
    } finally {
      setIsIngesting(false)
    }
  }

  const getMappingReadiness = () => {
    const objectType = importIntelligence?.objectType || 'Contacts'
    
    // Construct active mappings (incorporating approved/ignored/needs_review overrides)
    const mappings: Record<string, string> = {}
    Object.keys(migrationColumnsMapped).forEach(key => {
      const status = migrationMappingStatuses[key]
      if (status === 'ignored') {
        mappings[key] = 'ignore'
      } else if (status === 'needs_review') {
        mappings[key] = 'needs_review'
      } else {
        mappings[key] = migrationColumnsMapped[key]
      }
    })

    const mappedFields = new Set(Object.values(mappings))
    let status: 'Ready to preview' | 'Needs review' | 'Not enough mapped data' = 'Ready to preview'
    const warnings: string[] = []

    if (objectType === 'Contacts') {
      const hasEmail = mappedFields.has('email')
      const hasFullName = mappedFields.has('full_name')
      const hasFirstLast = mappedFields.has('first_name') && mappedFields.has('last_name')
      
      if (!hasEmail && !hasFullName && !hasFirstLast) {
        status = 'Not enough mapped data'
        warnings.push("Missing core Contact identifier: map at least 'email', 'full_name', or split first/last names.")
      } else {
        if (!hasEmail) {
          status = 'Needs review'
          warnings.push("Missing email address mapping (highly recommended for contacts).")
        }
        if (!mappedFields.has('company_name')) {
          warnings.push("Missing company name mapping (recommended).")
        }
        if (!mappedFields.has('owner')) {
          warnings.push("Missing owner mapping (recommended for routing).")
        }
      }
    } else if (objectType === 'Companies') {
      if (!mappedFields.has('company_name')) {
        status = 'Not enough mapped data'
        warnings.push("Missing core Company identifier: map 'company_name'.")
      }
    } else if (objectType === 'Deals') {
      const hasOppName = mappedFields.has('opportunity_name')
      const hasCompName = mappedFields.has('company_name')
      
      if (!hasOppName && !hasCompName) {
        status = 'Not enough mapped data'
        warnings.push("Missing Deal identifier: map 'opportunity_name' or 'company_name'.")
      } else {
        if (!mappedFields.has('stage')) {
          status = 'Needs review'
          warnings.push("Missing pipeline stage mapping.")
        }
        if (!mappedFields.has('contact_email')) {
          warnings.push("Missing contact email association mapping.")
        }
      }
    } else if (objectType === 'Members' || objectType === 'Memberships') {
      const hasEmail = mappedFields.has('member_email')
      const hasName = mappedFields.has('member_name')
      
      if (!hasEmail && !hasName) {
        status = 'Not enough mapped data'
        warnings.push("Missing member identifier: map 'member_email' or 'member_name'.")
      } else {
        if (!mappedFields.has('membership_status')) {
          status = 'Needs review'
          warnings.push("Missing membership status mapping.")
        }
        if (!mappedFields.has('plan_name')) {
          warnings.push("Missing plan name mapping.")
        }
      }
    }

    return { status, warnings }
  }

  return (
    <div style={{ display: 'grid', gridTemplateColumns: '1.1fr 0.9fr', gap: '24px' }}>
      {/* Left side: Upload & Mapping control panel */}
      <div className="crm-panel" style={{ padding: '20px', background: '#fff' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderBottom: '1px solid var(--c-border)', paddingBottom: '12px', marginBottom: '20px' }}>
          <div>
            <span className="crm-badge tone-accent" style={{ marginBottom: '6px' }}>CSV &amp; Migration</span>
            <h2 style={{ margin: '4px 0 0', fontSize: '18px', fontWeight: '600', color: 'var(--c-text)' }}>CSV Import &amp; Migration</h2>
          </div>
        </div>

        {migrationFileName === '' ? (
          <div
            onClick={() => migrationFileInputRef.current?.click()}
            onDragOver={(e) => { e.preventDefault() }}
            onDrop={(e) => {
              e.preventDefault()
              const file = e.dataTransfer.files?.[0]
              if (file) void handleMigrationFile(file)
            }}
            style={{
              border: '1.5px dashed var(--c-border-strong)',
              borderRadius: '8px',
              padding: '36px 20px',
              background: 'var(--c-canvas)',
              textAlign: 'center',
              cursor: 'pointer',
              display: 'grid',
              gap: '10px',
            }}
          >
            <input
              ref={migrationFileInputRef}
              type="file"
              accept=".csv,.tsv,.txt,.json,text/csv,text/tab-separated-values,application/json"
              style={{ display: 'none' }}
              onClick={(e) => e.stopPropagation()}
              onChange={(e) => {
                const file = e.target.files?.[0]
                if (file) void handleMigrationFile(file)
                e.target.value = ''
              }}
            />
            <strong style={{ fontSize: '14.5px', color: 'var(--c-text)' }}>Drag &amp; drop your CRM export here, or click to browse</strong>
            <p style={{ fontSize: '12.5px', color: 'var(--c-text-3)', maxWidth: '440px', margin: '0 auto', lineHeight: '1.45' }}>
              Supports HubSpot, Pipedrive, OfficeRnD, Nexudus, Salesforce, Monday, or any CSV, TSV, or JSON spreadsheet. Headers are matched automatically and can be adjusted before import.
            </p>
            <div style={{ marginTop: '6px' }}>
              <button
                type="button"
                className="button small"
                onClick={(e) => {
                  e.stopPropagation()
                  const csv = 'Full Name,Company,Email Address,Phone,Lead Status,Space Interest,Team Size\n' +
                    'Amina Diallo,Harborline Design,amina@harborlinedesign.com,612-555-0100,Won - Active Member,Private Office,10\n' +
                    'Jonas Berg,Northloop Advisory,jonas@northloopadvisory.com,612-555-0142,Qualified,Private Office,3\n' +
                    'Priya Patel,Brightleaf Studios,priya@brightleafstudios.com,612-555-0188,New Inquiry,Dedicated Desk,2'
                  const result = buildImport(csv, 'sample_coworking_leads.csv')
                  const intel = generateImportIntelligence(result.headers, result.rows)
                  const initialMappings: Record<string, string> = {}
                  const initialStatuses: Record<string, 'suggested' | 'approved' | 'ignored' | 'needs_review'> = {}
                  intel.mappings.forEach(m => {
                     initialMappings[m.sourceHeader] = m.normalizedField
                     initialStatuses[m.sourceHeader] = m.status as any
                  })

                  setMigrationFileName('sample_coworking_leads.csv')
                  setMigrationSourcePlatform(result.platform)
                  setMigrationColumnsMapped(initialMappings)
                  setMigrationMappingStatuses(initialStatuses)
                  setMigrationRawData(result.rows)
                  setMigrationImport(result)
                  setMigrationStagedPreview(null)
                  setActiveWizardTab('mapping')
                  setMigrationLogs(prev => [
                    ...prev,
                    `[${new Date().toLocaleTimeString()}] Loaded sample file sample_coworking_leads.csv.`,
                    `[${new Date().toLocaleTimeString()}] Detected format: ${result.platform}.`,
                    `[${new Date().toLocaleTimeString()}] Columns mapped.`
                  ])
                }}
              >
                Load sample CSV
              </button>
            </div>
          </div>
        ) : (
          <div style={{ display: 'grid', gap: '20px' }}>
            {/* Step Progress Stepper Bar */}
            <div style={{ display: 'flex', borderBottom: '1px solid var(--c-border)', paddingBottom: '12px', gap: '8px', flexWrap: 'wrap' }}>
              {[
                { id: 'intelligence', label: '1. File Summary', disabled: false },
                { id: 'mapping', label: '2. Column Mappings', disabled: false },
                { id: 'preview', label: '3. Staged Preview', disabled: !migrationStagedPreview },
                { id: 'final', label: '4. Import Result', disabled: !migrationIngestSummary }
              ].map(step => {
                const isActive = activeWizardTab === step.id
                const isCompleted = 
                  (step.id === 'intelligence' && activeWizardTab !== 'intelligence') || 
                  (step.id === 'mapping' && (activeWizardTab === 'preview' || activeWizardTab === 'final')) ||
                  (step.id === 'preview' && activeWizardTab === 'final')
                return (
                  <button
                    key={step.id}
                    type="button"
                    disabled={step.disabled}
                    onClick={() => {
                      if (step.disabled) return
                      if (step.id === 'preview' && !migrationStagedPreview) {
                        notify('Run "Generate Staged Import Preview" in Column Mappings first.', 'warn')
                        return
                      }
                      setActiveWizardTab(step.id as any)
                    }}
                    className={`crm-filter-pill${isActive ? ' is-active' : ''}`}
                    style={{
                      opacity: step.disabled ? 0.5 : 1,
                      cursor: step.disabled ? 'not-allowed' : 'pointer',
                    }}
                  >
                    {isCompleted ? '✓ ' : ''}{step.label}
                  </button>
                )
              })}
            </div>

            {/* STEP 2: Import Intelligence */}
            {activeWizardTab === 'intelligence' && (
              <div style={{ display: 'grid', gap: '16px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', background: 'var(--green-soft)', padding: '12px 16px', borderRadius: '10px', border: '1px solid rgba(0,166,81,0.2)' }}>
                  <div>
                    <strong style={{ fontSize: '13px', color: 'var(--green-dark)' }}>File: {migrationFileName}</strong>
                    <span style={{ display: 'block', fontSize: '11px', color: 'var(--muted)' }}>Format Detected: <strong>{migrationSourcePlatform}</strong></span>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setMigrationFileName('')
                      setMigrationRawData([])
                      setMigrationImport(null)
                      setMigrationStagedPreview(null)
                      setMigrationLogs(prev => [...prev, `[${new Date().toLocaleTimeString()}] Upload cleared.`])
                    }}
                    style={{ border: 'none', background: 'transparent', color: '#ff4d4d', fontSize: '12px', fontWeight: '800', cursor: 'pointer' }}
                  >
                    Remove File ×
                  </button>
                </div>

                {importIntelligence && (
                  <div style={{ display: 'grid', gap: '16px' }}>
                    <p style={{ margin: 0, fontSize: '13px', color: 'var(--muted)', lineHeight: '1.5' }}>
                      SellSpace matched the file's header signatures and row structure. We detected a <strong>{importIntelligence.sourceSystem}</strong> export containing <strong>{importIntelligence.objectType}</strong> details.
                    </p>

                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
                      <div style={{ padding: '12px', background: '#fafafa', border: '1px solid var(--line)', borderRadius: '8px' }}>
                        <span style={{ display: 'block', fontSize: '10px', color: 'var(--muted)', fontWeight: '700', textTransform: 'uppercase' }}>Source Match Confidence</span>
                        <strong style={{ fontSize: '15px', color: 'var(--charcoal)', display: 'block', margin: '4px 0' }}>
                          {(importIntelligence.confidence * 100).toFixed(0)}% Match
                        </strong>
                        <span style={{ fontSize: '11px', color: 'var(--muted)' }}>Based on CRM custom key matching</span>
                      </div>
                      <div style={{ padding: '12px', background: '#fafafa', border: '1px solid var(--line)', borderRadius: '8px' }}>
                        <span style={{ display: 'block', fontSize: '10px', color: 'var(--muted)', fontWeight: '700', textTransform: 'uppercase' }}>Detected Rows Count</span>
                        <strong style={{ fontSize: '15px', color: 'var(--charcoal)', display: 'block', margin: '4px 0' }}>
                          {migrationRawData.length} records
                        </strong>
                        <span style={{ fontSize: '11px', color: 'var(--muted)' }}>Ready for column alignment review</span>
                      </div>
                    </div>

                    <div style={{ padding: '12px', background: 'rgba(53, 213, 182, 0.04)', border: '1px solid rgba(53, 213, 182, 0.15)', borderRadius: '8px', display: 'flex', flexDirection: 'column', gap: '4px' }}>
                      <strong style={{ fontSize: '13px', color: 'var(--green-dark)' }}>What we found</strong>
                      <ul style={{ margin: '4px 0 0', paddingLeft: '16px', fontSize: '12px', color: 'var(--charcoal)', lineHeight: '1.5' }}>
                        {importIntelligence.reasons.map((r, idx) => <li key={idx}>{r}</li>)}
                      </ul>
                    </div>

                    <div style={{ display: 'flex', justifyContent: 'flex-end', borderTop: '1px solid var(--line)', paddingTop: '16px', marginTop: '12px' }}>
                      <button
                        type="button"
                        onClick={() => setActiveWizardTab('mapping')}
                        className="button primary"
                        style={{ padding: '8px 16px', fontWeight: '800', background: 'var(--green)', color: '#fff', border: 'none', borderRadius: '6px', cursor: 'pointer' }}
                      >
                        Configure &amp; Review Mappings →
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* STEP 3: Review & Approve Mappings */}
            {activeWizardTab === 'mapping' && (
              <div style={{ display: 'grid', gap: '16px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <h3 style={{ margin: 0, fontSize: '15px', fontWeight: '900', color: 'var(--charcoal)' }}>Match your columns to SellSpace fields</h3>
                  <button
                    type="button"
                    onClick={() => {
                      const newStatuses = { ...migrationMappingStatuses }
                      Object.keys(migrationColumnsMapped).forEach(key => {
                        newStatuses[key] = 'approved'
                      })
                      setMigrationMappingStatuses(newStatuses)
                      setMigrationLogs(prev => [...prev, `[${new Date().toLocaleTimeString()}] Accepted all suggested column mappings.`])
                    }}
                    style={{ padding: '6px 12px', fontSize: '11.5px', fontWeight: '800', color: 'var(--green-dark)', background: 'var(--green-soft)', border: '1px solid rgba(0,166,81,0.2)', borderRadius: '16px', cursor: 'pointer' }}
                  >
                    Accept suggested mappings
                  </button>
                </div>

                {/* Mapping Readiness Check banner */}
                {(() => {
                  const { status, warnings } = getMappingReadiness()
                  const isReady = status === 'Ready to preview'
                  const isReview = status === 'Needs review'
                  const bg = isReady ? 'var(--green-soft)' : isReview ? 'rgba(230,126,34,0.08)' : 'rgba(239,68,68,0.08)'
                  const border = isReady ? '1px solid rgba(0,166,81,0.2)' : isReview ? '1px solid rgba(230,126,34,0.25)' : '1px solid rgba(239,68,68,0.25)'
                  const color = isReady ? 'var(--green-dark)' : isReview ? '#c2410c' : '#b91c1c'
                  return (
                    <div style={{ background: bg, border, padding: '12px 14px', borderRadius: '10px', display: 'flex', flexDirection: 'column', gap: '4px' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '6px', color, fontWeight: '800', fontSize: '13px' }}>
                        <span>{status}</span>
                      </div>
                      {warnings.map((w, idx) => (
                        <span key={idx} style={{ fontSize: '11.5px', color: 'var(--muted)', display: 'block' }}>• {w}</span>
                      ))}
                    </div>
                  )
                })()}

                {/* Mapping Table */}
                <div style={{ border: '1px solid var(--line)', borderRadius: '10px', overflow: 'hidden' }}>
                  <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '12px', textAlign: 'left' }}>
                    <thead>
                      <tr style={{ background: '#fafafa', borderBottom: '1px solid var(--line)', fontWeight: '800', color: 'var(--muted)' }}>
                        <th style={{ padding: '10px 12px' }}>Column in your file</th>
                        <th style={{ padding: '10px 12px' }}>Mapped CRM Field</th>
                        <th style={{ padding: '10px 12px' }}>Confidence</th>
                        <th style={{ padding: '10px 12px', textAlign: 'right' }}>Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      {importIntelligence?.mappings.map((m, idx) => {
                        const currentField = migrationColumnsMapped[m.sourceHeader] || ''
                        const currentStatus = migrationMappingStatuses[m.sourceHeader] || 'suggested'
                        
                        const statusStyles = {
                          approved: { bg: 'var(--green-soft)', color: 'var(--green-dark)', text: 'Approved' },
                          suggested: { bg: 'rgba(230,126,34,0.08)', color: '#c2410c', text: 'Suggested' },
                          ignored: { bg: 'var(--soft)', color: 'var(--muted)', text: 'Ignored' },
                          needs_review: { bg: 'rgba(239,68,68,0.08)', color: '#b91c1c', text: 'Needs Review' }
                        }[currentStatus]

                        return (
                          <tr key={idx} style={{ borderBottom: '1px solid var(--line)', verticalAlign: 'middle' }}>
                            <td style={{ padding: '12px' }}>
                              <strong style={{ fontFamily: 'monospace', color: 'var(--charcoal)', fontSize: '12.5px', display: 'block' }}>{m.sourceHeader}</strong>
                              {m.sampleValues && m.sampleValues.length > 0 && (
                                <span style={{ fontSize: '10.5px', color: 'var(--muted)', display: 'block', marginTop: '2px' }}>
                                  Samples: {m.sampleValues.join(', ')}
                                </span>
                              )}
                            </td>
                            <td style={{ padding: '12px' }}>
                              <select
                                value={currentStatus === 'ignored' ? 'ignore' : currentStatus === 'needs_review' ? 'needs_review' : currentField}
                                onChange={(e) => {
                                  const val = e.target.value
                                  if (val === 'ignore') {
                                    setMigrationMappingStatuses(prev => ({ ...prev, [m.sourceHeader]: 'ignored' }))
                                  } else if (val === 'needs_review') {
                                    setMigrationMappingStatuses(prev => ({ ...prev, [m.sourceHeader]: 'needs_review' }))
                                  } else {
                                    setMigrationColumnsMapped(prev => ({ ...prev, [m.sourceHeader]: val }))
                                    setMigrationMappingStatuses(prev => ({ ...prev, [m.sourceHeader]: 'approved' }))
                                  }
                                  setMigrationLogs(prev => [...prev, `[${new Date().toLocaleTimeString()}] Column "${m.sourceHeader}" mapping adjusted to "${val}".`])
                                }}
                                style={{ padding: '5px 8px', border: '1.5px solid var(--line)', borderRadius: '6px', fontSize: '12px', width: '100%', outline: 'none' }}
                              >
                                {NORMALIZED_FIELDS_OPTIONS}
                              </select>
                            </td>
                            <td style={{ padding: '12px' }}>
                              <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                                <span style={{ fontSize: '11px', background: statusStyles.bg, color: statusStyles.color, padding: '2px 6px', borderRadius: '4px', fontWeight: '800' }}>
                                  {statusStyles.text}
                                </span>
                                <span style={{ fontSize: '10.5px', color: 'var(--muted)' }} title={m.reason}>
                                  {(m.confidence * 100).toFixed(0)}%
                                </span>
                              </div>
                            </td>
                            <td style={{ padding: '12px', textAlign: 'right' }}>
                              <div style={{ display: 'flex', gap: '6px', justifyContent: 'flex-end' }}>
                                {currentStatus !== 'approved' && (
                                  <button
                                    type="button"
                                    title="Approve Mapping"
                                    onClick={() => {
                                      setMigrationMappingStatuses(prev => ({ ...prev, [m.sourceHeader]: 'approved' }))
                                    }}
                                    style={{ border: '1px solid rgba(0,166,81,0.2)', background: 'var(--green-soft)', color: 'var(--green-dark)', borderRadius: '4px', width: '24px', height: '24px', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', fontWeight: 'bold' }}
                                  >
                                    ✓
                                  </button>
                                )}
                                {currentStatus !== 'ignored' && (
                                  <button
                                    type="button"
                                    title="Ignore Column"
                                    onClick={() => {
                                      setMigrationMappingStatuses(prev => ({ ...prev, [m.sourceHeader]: 'ignored' }))
                                    }}
                                    style={{ border: '1px solid var(--line)', background: '#fff', color: 'var(--muted)', borderRadius: '4px', width: '24px', height: '24px', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', fontWeight: 'bold' }}
                                  >
                                    Ø
                                  </button>
                                )}
                                {currentStatus !== 'needs_review' && (
                                  <button
                                    type="button"
                                    title="Flag Needs Review"
                                    onClick={() => {
                                      setMigrationMappingStatuses(prev => ({ ...prev, [m.sourceHeader]: 'needs_review' }))
                                    }}
                                    style={{ border: '1px solid rgba(239,68,68,0.2)', background: 'rgba(239,68,68,0.04)', color: '#b91c1c', borderRadius: '4px', width: '24px', height: '24px', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', fontWeight: 'bold' }}
                                  >
                                    ?
                                  </button>
                                )}
                              </div>
                            </td>
                          </tr>
                        )
                      })}
                    </tbody>
                  </table>
                </div>

                {/* Generate Preview Action row */}
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderTop: '1px solid var(--line)', paddingTop: '16px', marginTop: '8px' }}>
                  <button
                    type="button"
                    onClick={() => setActiveWizardTab('intelligence')}
                    style={{ padding: '8px 14px', border: '1px solid var(--line)', background: '#fff', borderRadius: '6px', cursor: 'pointer', fontSize: '12.5px', fontWeight: '700', color: 'var(--charcoal)' }}
                  >
                    ← Back to Intelligence
                  </button>
                  <button
                    type="button"
                    disabled={isGeneratingStagedPreview || getMappingReadiness().status === 'Not enough mapped data'}
                    onClick={generatePreview}
                    className="button primary"
                    style={{
                      padding: '8px 20px',
                      fontWeight: '800',
                      background: 'var(--green)',
                      color: '#fff',
                      border: 'none',
                      borderRadius: '6px',
                      cursor: isGeneratingStagedPreview || getMappingReadiness().status === 'Not enough mapped data' ? 'not-allowed' : 'pointer',
                      opacity: isGeneratingStagedPreview || getMappingReadiness().status === 'Not enough mapped data' ? 0.6 : 1,
                      boxShadow: '0 4px 12px rgba(0, 166, 81, 0.15)'
                    }}
                  >
                    {isGeneratingStagedPreview ? 'Building preview…' : 'Preview import'}
                  </button>
                </div>
              </div>
            )}

            {/* STEP 4: Normalized Staged Preview */}
            {activeWizardTab === 'preview' && migrationStagedPreview && (
              <div style={{ display: 'grid', gap: '16px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <h3 style={{ margin: 0, fontSize: '15px', fontWeight: '900', color: 'var(--charcoal)' }}>Staged Records Validation Preview</h3>
                  <span style={{ fontSize: '11px', background: 'var(--green-soft)', color: 'var(--green-dark)', padding: '3px 8px', borderRadius: '12px', fontWeight: '800' }}>
                    OBJECT TYPE: {migrationStagedPreview.objectType}
                  </span>
                </div>

                {/* Staging Summary Widgets */}
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '10px' }}>
                  <div style={{ padding: '10px', background: 'rgba(16, 185, 129, 0.05)', border: '1px solid rgba(16, 185, 129, 0.15)', borderRadius: '8px', textAlign: 'center' }}>
                    <span style={{ display: 'block', fontSize: '10px', color: 'var(--muted)', fontWeight: '700', textTransform: 'uppercase' }}>Ready to Import</span>
                    <strong style={{ fontSize: '18px', color: 'var(--green-dark)' }}>{migrationStagedPreview.summary.readyCount}</strong>
                    <span style={{ display: 'block', fontSize: '10px', color: 'var(--muted)', marginTop: '2px' }}>Rows meet requirements</span>
                  </div>
                  <div style={{ padding: '10px', background: 'rgba(245, 158, 11, 0.05)', border: '1px solid rgba(245, 158, 11, 0.15)', borderRadius: '8px', textAlign: 'center' }}>
                    <span style={{ display: 'block', fontSize: '10px', color: 'var(--muted)', fontWeight: '700', textTransform: 'uppercase' }}>Needs Review</span>
                    <strong style={{ fontSize: '18px', color: '#d97706' }}>{migrationStagedPreview.summary.needsReviewCount}</strong>
                    <span style={{ display: 'block', fontSize: '10px', color: 'var(--muted)', marginTop: '2px' }}>Contain warnings</span>
                  </div>
                  <div style={{ padding: '10px', background: 'rgba(239, 68, 68, 0.05)', border: '1px solid rgba(239, 68, 68, 0.15)', borderRadius: '8px', textAlign: 'center' }}>
                    <span style={{ display: 'block', fontSize: '10px', color: 'var(--muted)', fontWeight: '700', textTransform: 'uppercase' }}>Skip / Blocked</span>
                    <strong style={{ fontSize: '18px', color: '#dc2626' }}>{migrationStagedPreview.summary.skipCount}</strong>
                    <span style={{ display: 'block', fontSize: '10px', color: 'var(--muted)', marginTop: '2px' }}>Critical fields missing</span>
                  </div>
                </div>

                {/* Mini checklist details */}
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px', background: '#fafafa', padding: '10px', borderRadius: '8px', border: '1px solid var(--line)', fontSize: '11px', color: 'var(--muted)' }}>
                  <div>Duplicate Email Warnings: <strong>{migrationStagedPreview.summary.duplicateWarningCount}</strong></div>
                  <div>Missing Required Fields: <strong>{migrationStagedPreview.summary.missingRequiredCount}</strong></div>
                </div>

                {/* Staged Rows Table */}
                <div style={{ border: '1px solid var(--line)', borderRadius: '10px', overflow: 'hidden' }}>
                  <div style={{ overflowX: 'auto', maxHeight: '300px' }}>
                    <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '11.5px', textAlign: 'left' }}>
                      <thead>
                        <tr style={{ background: '#fafafa', borderBottom: '1px solid var(--line)', fontWeight: '800', color: 'var(--muted)', position: 'sticky', top: 0 }}>
                          <th style={{ padding: '8px 10px' }}>Row</th>
                          <th style={{ padding: '8px 10px' }}>Eligibility</th>
                          <th style={{ padding: '8px 10px' }}>Normalized Record details</th>
                          <th style={{ padding: '8px 10px' }}>Validation Warnings</th>
                        </tr>
                      </thead>
                      <tbody>
                        {migrationStagedPreview.rowsPreview.map((row: any, idx: number) => {
                          const isReady = row.eligibility === 'ready'
                          const isReview = row.eligibility === 'needs_review'
                          const eligibilityBg = isReady ? 'var(--green-soft)' : isReview ? 'rgba(245,158,11,0.08)' : 'rgba(239,68,68,0.08)'
                          const eligibilityColor = isReady ? 'var(--green-dark)' : isReview ? '#d97706' : '#dc2626'

                          return (
                            <tr key={idx} style={{ borderBottom: '1px solid var(--line)', verticalAlign: 'top' }}>
                              <td style={{ padding: '10px 8px', fontWeight: 'bold' }}>#{row.sourceRowIndex}</td>
                              <td style={{ padding: '10px 8px' }}>
                                <span style={{ fontSize: '10px', background: eligibilityBg, color: eligibilityColor, padding: '2px 6px', borderRadius: '4px', fontWeight: '850', textTransform: 'uppercase' }}>
                                  {row.eligibility}
                                </span>
                              </td>
                              <td style={{ padding: '10px 8px', display: 'grid', gap: '2px' }}>
                                {Object.entries(row.normalizedFields).map(([f, val]) => (
                                  <div key={f}>
                                    <span style={{ color: 'var(--muted)', fontSize: '10.5px' }}>{f}: </span>
                                    <strong>{String(val)}</strong>
                                  </div>
                                ))}
                              </td>
                              <td style={{ padding: '10px 8px' }}>
                                {row.warnings && row.warnings.length > 0 ? (
                                  <ul style={{ margin: 0, paddingLeft: '12px', color: '#dc2626', fontSize: '10.5px' }}>
                                    {row.warnings.map((w: string, wIdx: number) => <li key={wIdx}>{w}</li>)}
                                  </ul>
                                ) : (
                                  <span style={{ color: 'var(--green-dark)' }}>✓ Validated clean</span>
                                )}
                              </td>
                            </tr>
                          )
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>

                {/* Staged Preview actions */}
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderTop: '1px solid var(--line)', paddingTop: '16px', marginTop: '8px' }}>
                  <button
                    type="button"
                    onClick={() => setActiveWizardTab('mapping')}
                    style={{ padding: '8px 14px', border: '1px solid var(--line)', background: '#fff', borderRadius: '6px', cursor: 'pointer', fontSize: '12.5px', fontWeight: '700', color: 'var(--charcoal)' }}
                  >
                    ← Adjust Column Mappings
                  </button>
                  <button
                    type="button"
                    disabled={isIngesting || !migrationStagedPreview || (migrationStagedPreview.summary.readyCount === 0 && migrationStagedPreview.summary.needsReviewCount === 0)}
                    onClick={handleFinalImport}
                    className="button primary"
                    style={{
                      padding: '8px 20px',
                      fontWeight: '800',
                      background: isIngesting ? 'var(--muted)' : 'var(--green-dark)',
                      color: '#fff',
                      border: 'none',
                      borderRadius: '6px',
                      cursor: isIngesting ? 'not-allowed' : 'pointer',
                      opacity: (isIngesting || !migrationStagedPreview || (migrationStagedPreview.summary.readyCount === 0 && migrationStagedPreview.summary.needsReviewCount === 0)) ? 0.6 : 1,
                      display: 'flex',
                      alignItems: 'center',
                      gap: '6px'
                    }}
                  >
                    {isIngesting ? (
                      <>
                        <span className="spinner" style={{ display: 'inline-block', width: '12px', height: '12px', border: '2px solid #fff', borderTop: '2px solid transparent', borderRadius: '50%', animation: 'spin 1s linear infinite', marginRight: '6px' }} />
                        Ingesting...
                      </>
                    ) : (
                      <>Final CRM Import</>
                    )}
                  </button>
                </div>
              </div>
            )}

            {/* STEP 5: Final Ingest Success Panel */}
            {activeWizardTab === 'final' && migrationIngestSummary && (
              <div style={{ display: 'grid', gap: '20px', animation: 'fadeIn 300ms ease' }}>
                <div style={{ background: 'var(--c-ok-soft)', border: '1px solid var(--c-accent-border)', padding: '20px', borderRadius: '8px', textAlign: 'center', display: 'flex', flexDirection: 'column', gap: '6px', alignItems: 'center' }}>
                  <h3 style={{ margin: 0, fontSize: '16px', fontWeight: '600', color: 'var(--c-ok)' }}>Import Complete</h3>
                  <p style={{ margin: 0, fontSize: '13px', color: 'var(--c-text-2)', maxWidth: '400px', lineHeight: '1.5' }}>
                    Records processed, added, and merged by this import batch.
                  </p>
                </div>

                {/* Summary Metrics Cards */}
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '12px' }}>
                  <div style={{ padding: '16px', background: '#fff', border: '1px solid var(--line)', borderRadius: '10px', textAlign: 'center' }}>
                    <span style={{ display: 'block', fontSize: '10.5px', color: 'var(--muted)', fontWeight: '700', textTransform: 'uppercase' }}>Processed</span>
                    <strong style={{ fontSize: '20px', color: 'var(--charcoal)', display: 'block', marginTop: '4px' }}>
                      {migrationIngestSummary.totalProcessed}
                    </strong>
                  </div>
                  <div style={{ padding: '16px', background: '#fff', border: '1px solid var(--line)', borderRadius: '10px', textAlign: 'center' }}>
                    <span style={{ display: 'block', fontSize: '10.5px', color: 'var(--muted)', fontWeight: '700', textTransform: 'uppercase' }}>New Records</span>
                    <strong style={{ fontSize: '20px', color: 'var(--green-dark)', display: 'block', marginTop: '4px' }}>
                      {migrationIngestSummary.insertedCount}
                    </strong>
                  </div>
                  <div style={{ padding: '16px', background: '#fff', border: '1px solid var(--line)', borderRadius: '10px', textAlign: 'center' }}>
                    <span style={{ display: 'block', fontSize: '10.5px', color: 'var(--muted)', fontWeight: '700', textTransform: 'uppercase' }}>Merged (Smart)</span>
                    <strong style={{ fontSize: '20px', color: '#d97706', display: 'block', marginTop: '4px' }}>
                      {migrationIngestSummary.mergedCount}
                    </strong>
                  </div>
                </div>

                {/* Action buttons to reset or navigate back to leads list */}
                <div style={{ display: 'flex', justifyContent: 'space-between', borderTop: '1px solid var(--line)', paddingTop: '16px', marginTop: '8px' }}>
                  <button
                    type="button"
                    onClick={() => {
                      // Reset migration state
                      setMigrationFileName('')
                      setMigrationRawData([])
                      setMigrationImport(null)
                      setMigrationStagedPreview(null)
                      setMigrationIngestSummary(null)
                      setActiveWizardTab('intelligence')
                    }}
                    style={{ padding: '8px 16px', border: '1px solid var(--line)', background: '#fff', borderRadius: '6px', cursor: 'pointer', fontSize: '13px', fontWeight: '700', color: 'var(--charcoal)' }}
                  >
                    Import Another File
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      if (onOpenLeads) {
                        onOpenLeads()
                        return
                      }
                      notify('Import complete. Open Leads from the sidebar to review your records.', 'ok')
                    }}
                    className="button small primary"
                  >
                    Open Leads
                  </button>
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Right side: Monospace Logs & Rollback snapshots */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
        
        {importIntelligence && (() => {
          const fieldLabel = (field: string) => ({ statusOrStage: 'status', dateOrActivity: 'date', productOrPlan: 'plan' } as Record<string, string>)[field] ?? field
          const fields = Object.entries(importIntelligence.keyFields)
          const found = fields.filter(([, ok]) => ok).map(([field]) => fieldLabel(field))
          const missing = fields.filter(([, ok]) => !ok).map(([field]) => fieldLabel(field))
          const plans = importIntelligence.productClassification
          const planCounts = ([
            ['private office', plans.privateOffice],
            ['coworking', plans.coworkingMembership],
            ['virtual office', plans.virtualOffice],
            ['meeting room', plans.meetingRoom],
            ['event', plans.eventSpace],
            ['team suite', plans.teamSuite],
          ] as Array<[string, number]>).filter(([, count]) => count > 0)
          const knownSource = importIntelligence.sourceSystem !== 'Unknown'
          return (
            <section className="crm-panel" aria-label="Before you import">
              <div className="crm-panel-head">
                <h3>Before you import</h3>
                <span className="crm-panel-meta">Checked in your browser</span>
              </div>
              <div className="crm-panel-body crm-import-check">
                {knownSource && <p>This looks like a {importIntelligence.sourceSystem} export of {importIntelligence.objectType.toLowerCase()}.</p>}
                <dl>
                  <dt>Columns found</dt>
                  <dd>{found.length ? found.join(', ') : 'None of the usual CRM columns'}</dd>
                  {missing.length > 0 && (<><dt>Not in the file</dt><dd>{missing.join(', ')}</dd></>)}
                  {planCounts.length > 0 && (<><dt>Plan interest</dt><dd>{planCounts.map(([label, count]) => `${count} ${label}`).join(', ')}{plans.unknown > 0 ? `, ${plans.unknown} not recognised` : ''}</dd></>)}
                </dl>
                {importIntelligence.hygiene.warnings && importIntelligence.hygiene.warnings.length > 0 && (
                  <ul className="crm-import-warnings">
                    {importIntelligence.hygiene.warnings.map((warning, idx) => <li key={idx}>{warning}</li>)}
                  </ul>
                )}
                {importIntelligence.recommendations.length > 0 && (
                  <ol className="crm-import-steps">
                    {importIntelligence.recommendations.map((rec, idx) => (
                      <li key={idx}>
                        <strong>{rec.title}</strong>
                        <span>{rec.reason} {rec.suggestedNextStep}</span>
                      </li>
                    ))}
                  </ol>
                )}
              </div>
            </section>
          )
        })()}

        <section className="crm-panel" aria-label="Import activity">
          <div className="crm-panel-head">
            <h3>Import activity</h3>
            <span className="crm-panel-meta">This session</span>
          </div>
          {migrationLogs.length === 0 ? (
            <div className="crm-empty">Nothing imported yet. Steps you take here are listed as you go.</div>
          ) : (
            <ol className="crm-import-activity">
              {[...migrationLogs].reverse().map((log, idx) => (
                <li key={migrationLogs.length - idx}>{log}</li>
              ))}
            </ol>
          )}
        </section>

        <section className="crm-panel" aria-label="Undo an import">
          <div className="crm-panel-head">
            <h3>Undo an import</h3>
            <span className="crm-panel-meta">{migrationBackups.length} {migrationBackups.length === 1 ? 'import' : 'imports'}</span>
          </div>
          {migrationBackups.length === 0 ? (
            <div className="crm-empty">Each import you run is listed here, so you can put your records back the way they were.</div>
          ) : (
            <div className="crm-panel-body" style={{ maxHeight: '240px', overflowY: 'auto', display: 'grid', gap: '8px' }}>
              {migrationBackups.map(bk => (
                <div
                  key={bk.id}
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    gap: '12px',
                    padding: '8px 10px',
                    border: '1px solid var(--c-border)',
                    borderRadius: 'var(--c-radius)'
                  }}
                >
                  <div>
                    <strong style={{ display: 'block' }}>Import at {bk.timestamp}</strong>
                    <span style={{ fontSize: '12px', color: 'var(--c-text-3)' }}>Before it: {bk.leads.length} leads, {bk.tours.length} tours</span>
                  </div>
                  <button
                    type="button"
                    onClick={async () => {
                      if (confirm('Undo this import? Leads, tours and spaces go back to how they were before it.')) {
                        const isSandbox = isSandboxWorkspace(activeWorkspaceId, isDemoPresentationMode)
                        if (!isSandbox) {
                          const serverRollbackTime = new Date().toLocaleTimeString()

                          if (!bk.batchId || bk.batchId === 'local-draft') {
                            const message = 'This import cannot be undone: it has no server import record.'
                            console.warn(message)
                            setMigrationLogs(prev => [...prev, `[${serverRollbackTime}] ${message}`])
                            notify(message, 'warn')
                            return
                          }

                          try {
                            const headers = await getApiAuthHeaders()
                            const res = await fetch('/api/leads/rollback', {
                              method: 'POST',
                              headers,
                              body: JSON.stringify({
                                workspaceId: activeWorkspaceId,
                                batchId: bk.batchId
                              })
                            })

                            if (!res.ok) {
                              const errData = await res.json().catch(() => ({}))
                              const message = errData.message || errData.error || `Rollback failed with status ${res.status}`
                              console.warn('Database rollback API returned error:', message)
                              setMigrationLogs(prev => [...prev, `[${serverRollbackTime}] Rollback failed: ${message}`])
                              notify(`Rollback failed: ${message}`, 'danger')
                              return
                            }

                            await hydrateCloudData()
                            setMigrationLogs(prev => [
                              ...prev,
                              `[${serverRollbackTime}] Import undone on the server.`,
                              `[${serverRollbackTime}] Records reloaded.`
                            ])
                            notify('Import undone.', 'ok')
                          } catch (err) {
                            const message = err instanceof Error ? err.message : 'Rollback request failed.'
                            console.error('Error contacting rollback API:', err)
                            setMigrationLogs(prev => [...prev, `[${serverRollbackTime}] Rollback failed: ${message}`])
                            notify(`Rollback failed: ${message}`, 'danger')
                          }
                          return
                        }

                        setLeads(bk.leads)
                        setTours(bk.tours)
                        setInventory(bk.inventory)
                        
                        const rollbackTime = new Date().toLocaleTimeString()
                        setMigrationLogs(prev => [
                          ...prev,
                          `[${rollbackTime}] Restoring the records from before that import.`,
                          `[${rollbackTime}] Restored ${bk.leads.length} leads and ${bk.tours.length} tours.`
                        ])
                        
                        notify('Import undone.', 'ok')
                      }
                    }}
                    className="button small"
                  >
                    Undo import
                  </button>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  )
}
