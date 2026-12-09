// Maps CRM records between the shapes the UI uses and the database columns in
// web/supabase_schema.sql. Every row sent to the database goes through here so
// that only real columns are written. A single unknown key makes PostgREST
// reject the whole batch, which previously made tours, inventory, automations
// and the change log fail to save without any visible error.
//
// web/tests/persistenceMapping.test.mjs checks these column lists against the
// schema file, and web/tests/rls.db.test.mjs inserts mapped rows into a real
// database when one is configured.

export const TABLE_COLUMNS = {
  inventory: ['id', 'name', 'type', 'capacity', 'price', 'status', 'locationId'],
  leads: [
    'id', 'name', 'company', 'email', 'phone', 'source', 'interest', 'teamSize', 'startDate', 'status',
    'urgencyScore', 'intentScore', 'summary', 'missingInfo', 'history', 'customFields', 'locationId',
  ],
  tours: [
    'id', 'leadId', 'leadName', 'date', 'time', 'type', 'status', 'notes', 'shownUnits', 'objections',
    'goodProp', 'bestProp', 'locationId',
  ],
  tasks: ['id', 'leadId', 'title', 'completed', 'dueDate', 'category', 'locationId'],
  automations: ['id', 'name', 'trigger', 'action', 'active', 'locationId'],
  audit_logs: ['id', 'timestamp', 'action', 'details', 'revertState', 'locationId'],
  occupancy_briefs: ['id', 'locationId', 'date', 'summary', 'priorityScore', 'generatedBy'],
  prospect_signals: [
    'id', 'companyName', 'domain', 'industry', 'location', 'distanceMiles', 'employeeEstimate', 'signalType',
    'signalSource', 'signalDescription', 'confidenceScore', 'coworkingFitScore', 'recommendedProduct',
    'recommendedAction', 'enrichmentStatus', 'rawPayload', 'locationId',
  ],
  occupancy_recommendations: [
    'id', 'locationId', 'recommendationType', 'title', 'description', 'reasoning', 'priority',
    'relatedInventoryId', 'relatedProspectSignalId', 'status',
  ],
  integration_connections: ['id', 'provider', 'status', 'config', 'lastSyncAt'],
  integration_sync_logs: ['id', 'provider', 'status', 'recordsProcessed', 'errorMessage', 'startedAt', 'completedAt'],
}

const ACTION_SEPARATOR = ' | '

function isoDateOrNull(value) {
  const text = String(value ?? '').trim()
  const match = text.match(/^(\d{4})-(\d{2})-(\d{2})/)
  return match ? `${match[1]}-${match[2]}-${match[3]}` : null
}

function intOrNull(value) {
  const number = Number(value)
  return Number.isFinite(number) ? Math.round(number) : null
}

function numberOrNull(value) {
  const number = Number(value)
  return Number.isFinite(number) ? number : null
}

function knownLocation(value, context) {
  if (!value) return null
  const ids = context && context.locationIds
  if (!ids) return String(value)
  return ids.includes(String(value)) ? String(value) : null
}

function pick(table, source) {
  const row = {}
  for (const column of TABLE_COLUMNS[table]) {
    if (source[column] !== undefined) row[column] = source[column]
  }
  return row
}

const toDb = {
  inventory: (unit, context) => ({
    id: unit.id,
    name: unit.name,
    type: unit.type ?? null,
    capacity: intOrNull(unit.capacity),
    price: numberOrNull(unit.monthlyPrice ?? unit.price),
    status: unit.status ?? null,
    locationId: knownLocation(unit.locationId, context),
  }),
  leads: (lead, context) => ({
    id: lead.id,
    name: lead.name,
    company: lead.company ?? null,
    email: lead.email ?? null,
    phone: lead.phone ?? null,
    source: lead.source ?? null,
    interest: lead.interest ?? null,
    teamSize: intOrNull(lead.teamSize),
    startDate: isoDateOrNull(lead.startDate),
    status: lead.status ?? null,
    urgencyScore: intOrNull(lead.urgencyScore),
    intentScore: intOrNull(lead.intentScore),
    summary: lead.summary ?? null,
    missingInfo: Array.isArray(lead.missingInfo) ? lead.missingInfo : [],
    history: Array.isArray(lead.history) ? lead.history : [],
    customFields: lead.customFields && typeof lead.customFields === 'object' ? lead.customFields : null,
    locationId: knownLocation(lead.locationId, context),
  }),
  tours: (tour, context) => {
    const scheduledAt = String(tour.scheduledAt ?? '')
    const proposals = Array.isArray(tour.proposals) ? tour.proposals : []
    return {
      id: tour.id,
      leadId: tour.leadId ?? null,
      leadName: tour.leadName ?? null,
      date: isoDateOrNull(scheduledAt),
      time: scheduledAt.length >= 16 ? scheduledAt.slice(11, 16) : null,
      type: tour.type ?? null,
      status: tour.status ?? null,
      notes: tour.notes ?? null,
      shownUnits: Array.isArray(tour.unitsShown) ? tour.unitsShown : null,
      objections: Array.isArray(tour.objections) ? tour.objections : null,
      goodProp: proposals[0] ?? null,
      bestProp: proposals[1] ?? null,
      locationId: knownLocation(tour.locationId, context),
    }
  },
  tasks: (task, context) => ({
    id: task.id,
    leadId: task.leadId ?? null,
    title: task.title,
    completed: Boolean(task.completed),
    dueDate: isoDateOrNull(task.dueDate),
    category: task.category ?? null,
    locationId: knownLocation(task.locationId, context),
  }),
  automations: (automation, context) => ({
    id: automation.id,
    name: automation.name,
    trigger: automation.trigger ?? null,
    action: Array.isArray(automation.actions) ? automation.actions.join(ACTION_SEPARATOR) : null,
    active: automation.status === 'Active',
    locationId: knownLocation(automation.locationId, context),
  }),
  audit_logs: (log, context) => {
    let revertState = null
    if (log.revertible && log.stateSnapshot) {
      try {
        revertState = JSON.parse(log.stateSnapshot)
      } catch {
        revertState = null
      }
    }
    return {
      id: log.id,
      timestamp: log.timestamp ?? null,
      action: log.action ?? null,
      details: log.details ?? null,
      revertState,
      locationId: knownLocation(log.locationId, context),
    }
  },
  occupancy_briefs: (brief, context) => ({
    ...pick('occupancy_briefs', brief),
    date: isoDateOrNull(brief.date),
    locationId: knownLocation(brief.locationId, context),
  }),
  prospect_signals: (signal, context) => ({
    ...pick('prospect_signals', signal),
    confidenceScore: signal.confidenceScore === null || signal.confidenceScore === undefined ? null : intOrNull(signal.confidenceScore),
    locationId: knownLocation(signal.locationId, context),
  }),
  occupancy_recommendations: (rec, context) => ({
    ...pick('occupancy_recommendations', rec),
    locationId: knownLocation(rec.locationId, context),
  }),
  integration_connections: connection => pick('integration_connections', connection),
  integration_sync_logs: log => pick('integration_sync_logs', log),
}

// Rows for an upsert. Records without an id are skipped, and the workspace id
// is always the caller's, never one carried on the record.
export function toDbRows(table, items, workspaceId, context = {}) {
  const mapper = toDb[table]
  if (!mapper) throw new Error(`No database mapping for table "${table}"`)
  return (Array.isArray(items) ? items : [])
    .filter(item => item && item.id)
    .map(item => ({ ...mapper(item, context), workspace_id: workspaceId }))
}

export function inventoryFromDb(row) {
  return {
    id: row.id,
    name: row.name,
    type: row.type || 'Private Office',
    capacity: Number(row.capacity) || 0,
    status: row.status || 'Available',
    monthlyPrice: Number(row.price) || 0,
    ...(row.locationId ? { locationId: row.locationId } : {}),
  }
}

export function leadFromDb(row) {
  return {
    id: row.id,
    name: row.name || '',
    company: row.company || '',
    email: row.email || '',
    phone: row.phone || '',
    source: row.source || '',
    interest: row.interest || '',
    teamSize: Number(row.teamSize) || 1,
    startDate: row.startDate || '',
    status: row.status || 'New Inquiry',
    urgencyScore: Number(row.urgencyScore) || 0,
    intentScore: Number(row.intentScore) || 0,
    summary: row.summary || '',
    missingInfo: Array.isArray(row.missingInfo) ? row.missingInfo : [],
    history: Array.isArray(row.history) ? row.history : [],
    ...(row.customFields && typeof row.customFields === 'object' ? { customFields: row.customFields } : {}),
    ...(row.locationId ? { locationId: row.locationId } : {}),
    ...(row.created_at ? { created_at: row.created_at } : {}),
  }
}

export function tourFromDb(row, leads = []) {
  const lead = leads.find(item => item.id === row.leadId)
  const proposals = [row.goodProp, row.bestProp].filter(Boolean)
  return {
    id: row.id,
    leadId: row.leadId || '',
    leadName: row.leadName || (lead ? lead.name : ''),
    company: lead ? lead.company || '' : '',
    scheduledAt: row.date ? `${row.date}T${row.time || '00:00'}` : '',
    status: row.status || 'Scheduled',
    type: row.type || 'In-Person',
    ...(Array.isArray(row.objections) ? { objections: row.objections } : {}),
    ...(Array.isArray(row.shownUnits) ? { unitsShown: row.shownUnits } : {}),
    ...(proposals.length ? { proposals } : {}),
  }
}

export function taskFromDb(row) {
  return {
    id: row.id,
    leadId: row.leadId || '',
    title: row.title || '',
    completed: Boolean(row.completed),
    dueDate: row.dueDate || '',
    category: row.category || 'Call',
    ...(row.locationId ? { locationId: row.locationId } : {}),
  }
}

export function automationFromDb(row) {
  return {
    id: row.id,
    name: row.name || '',
    trigger: row.trigger || '',
    actions: row.action ? String(row.action).split(ACTION_SEPARATOR) : [],
    status: row.active === false ? 'Paused' : 'Active',
    runsCount: 0,
  }
}

export function auditLogFromDb(row) {
  return {
    id: row.id,
    timestamp: row.timestamp || '',
    action: row.action || '',
    details: row.details || '',
    revertible: Boolean(row.revertState),
    ...(row.revertState ? { stateSnapshot: JSON.stringify(row.revertState) } : {}),
  }
}
