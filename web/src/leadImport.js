// =============================================================================
// Universal Lead Importer
// -----------------------------------------------------------------------------
// Parses a leads export from ANY CRM or spreadsheet (CSV / TSV / semicolon /
// pipe / Excel-paste / JSON) and maps arbitrary headers onto the Coworking CRM
// Lead schema. Pure, dependency-free, and framework-agnostic so it can be unit
// tested with `node --test` and imported by the React app alike.
//
// Public API:
//   parseTable(text, fileName)      -> { headers, rows, format }
//   autoMapHeaders(headers)         -> { headerToField, firstNameHeader, lastNameHeader }
//   detectPlatform(headers)         -> string
//   normalizeRow(row, headerToField, ctx) -> Lead-shaped object
//   buildImport(text, fileName, existingEmails) -> full import result
// =============================================================================

export const PIPELINE_STAGES = [
  'New Inquiry', 'Qualified', 'Tour Scheduled', 'Tour Confirmed', 'Tour Completed',
  'Agreement/Proposal Sent', 'Negotiation / Objections', 'Retainer/Deposit Pending',
  'Won - Move-In Scheduled', 'Won - Active Member', 'Lost', 'Nurture', 'Churn Rescue / VO Downgrade',
]

// Canonical field -> list of accepted header synonyms (normalized: lowercase, alphanumeric only).
const FIELD_SYNONYMS = {
  name: ['name', 'fullname', 'contact', 'contactname', 'leadname', 'primarycontact', 'person', 'personname', 'attendee', 'membername', 'client', 'clientname', 'prospect', 'prospectname'],
  company: ['company', 'companyname', 'organization', 'organisation', 'organizationname', 'organisationname', 'org', 'account', 'accountname', 'business', 'businessname', 'employer', 'firm'],
  email: ['email', 'emailaddress', 'emails', 'workemail', 'contactemail', 'primaryemail', 'emailid'],
  phone: ['phone', 'phonenumber', 'mobile', 'mobilephone', 'mobilenumber', 'cell', 'cellphone', 'telephone', 'tel', 'contactphone', 'workphone', 'directphone', 'phone1'],
  interest: ['interest', 'spaceinterest', 'product', 'producttype', 'plan', 'plantype', 'desiredunit', 'membershiptype', 'membership', 'roomtype', 'spacetype', 'service', 'productinterest', 'unittype'],
  teamSize: ['teamsize', 'headcount', 'employees', 'employeecount', 'numemployees', 'companysize', 'seats', 'seatcount', 'desks', 'numberofpeople', 'size', 'employeeestimate', 'teamcount'],
  status: ['status', 'leadstatus', 'stage', 'dealstage', 'pipelinestage', 'leadstage', 'opportunitystage', 'lifecyclestage', 'lifecycle'],
  source: ['source', 'leadsource', 'channel', 'origin', 'utmsource', 'referral', 'referralsource', 'campaign', 'originalsource'],
  startDate: ['startdate', 'movein', 'moveindate', 'desireddate', 'closedate', 'expectedclose', 'targetdate', 'requesteddate'],
  summary: ['notes', 'note', 'summary', 'description', 'comments', 'comment', 'remarks', 'details', 'message', 'background', 'about'],
}

const FIRST_NAME_KEYS = ['firstname', 'fname', 'givenname', 'first']
const LAST_NAME_KEYS = ['lastname', 'lname', 'surname', 'familyname', 'last']

function norm(h) {
  return String(h == null ? '' : h).toLowerCase().replace(/[^a-z0-9]/g, '')
}

// ---------------------------------------------------------------------------
// Parsing
// ---------------------------------------------------------------------------

// RFC-4180-style delimited parser. Handles quoted fields, embedded delimiters
// and newlines, escaped quotes (""), CRLF, and a configurable delimiter.
function parseDelimited(text, delimiter) {
  const rows = []
  let field = ''
  let record = []
  let inQuotes = false
  for (let i = 0; i < text.length; i++) {
    const c = text[i]
    if (inQuotes) {
      if (c === '"') {
        if (text[i + 1] === '"') { field += '"'; i++ } else { inQuotes = false }
      } else {
        field += c
      }
    } else if (c === '"') {
      inQuotes = true
    } else if (c === delimiter) {
      record.push(field); field = ''
    } else if (c === '\n') {
      record.push(field); rows.push(record); record = []; field = ''
    } else if (c === '\r') {
      // swallow; \n handles the row break (handles lone \r too on next non-\n)
      if (text[i + 1] !== '\n') { record.push(field); rows.push(record); record = []; field = '' }
    } else {
      field += c
    }
  }
  // flush trailing field/record if any content
  if (field.length > 0 || record.length > 0) { record.push(field); rows.push(record) }
  return rows
}

function detectDelimiter(headerLine) {
  const candidates = [',', '\t', ';', '|']
  let best = ','
  let bestCount = -1
  for (const d of candidates) {
    // count occurrences outside quotes
    let count = 0, inQ = false
    for (let i = 0; i < headerLine.length; i++) {
      const c = headerLine[i]
      if (c === '"') inQ = !inQ
      else if (c === d && !inQ) count++
    }
    if (count > bestCount) { bestCount = count; best = d }
  }
  return best
}

/**
 * Parse raw text (CSV/TSV/semicolon/pipe/Excel-paste/JSON) into headers + row objects.
 * @returns {{headers: string[], rows: Array<Record<string,string>>, format: string}}
 */
export function parseTable(text, fileName = '') {
  if (text == null) return { headers: [], rows: [], format: 'empty' }
  // Strip BOM
  let raw = String(text).replace(/^\ufeff/, '').trim()
  if (!raw) return { headers: [], rows: [], format: 'empty' }

  // JSON array of objects?
  const looksJson = raw[0] === '[' || raw[0] === '{' || /\.json$/i.test(fileName)
  if (looksJson) {
    try {
      const parsed = JSON.parse(raw)
      const arr = Array.isArray(parsed) ? parsed : (parsed.leads || parsed.data || parsed.records || [parsed])
      const headerSet = []
      for (const obj of arr) for (const k of Object.keys(obj || {})) if (!headerSet.includes(k)) headerSet.push(k)
      const rows = arr.map(obj => {
        const r = {}
        for (const k of headerSet) r[k] = obj && obj[k] != null ? String(obj[k]) : ''
        return r
      })
      return { headers: headerSet, rows, format: 'json' }
    } catch {
      // fall through to delimited
    }
  }

  const firstLine = raw.split('\n')[0] || ''
  const delimiter = fileName.toLowerCase().endsWith('.tsv') ? '\t' : detectDelimiter(firstLine)
  const matrix = parseDelimited(raw, delimiter)
  if (matrix.length === 0) return { headers: [], rows: [], format: 'empty' }

  const headers = matrix[0].map(h => h.trim())
  const rows = []
  for (let i = 1; i < matrix.length; i++) {
    const cells = matrix[i]
    if (cells.length === 1 && cells[0].trim() === '') continue // blank line
    const obj = {}
    for (let j = 0; j < headers.length; j++) obj[headers[j]] = (cells[j] != null ? cells[j].trim() : '')
    rows.push(obj)
  }
  const fmt = delimiter === '\t' ? 'tsv' : delimiter === ';' ? 'semicolon' : delimiter === '|' ? 'pipe' : 'csv'
  return { headers, rows, format: fmt }
}

// ---------------------------------------------------------------------------
// Mapping
// ---------------------------------------------------------------------------

/**
 * Best-guess mapping of arbitrary headers onto canonical CRM fields.
 * @returns {{headerToField: Record<string,string>, firstNameHeader: string|null, lastNameHeader: string|null}}
 */
export function autoMapHeaders(headers) {
  const headerToField = {}
  const usedFields = new Set()
  let firstNameHeader = null
  let lastNameHeader = null

  // First/last name detection (for CRMs that split the name).
  for (const h of headers) {
    const n = norm(h)
    if (!firstNameHeader && FIRST_NAME_KEYS.includes(n)) firstNameHeader = h
    if (!lastNameHeader && LAST_NAME_KEYS.includes(n)) lastNameHeader = h
  }

  const scoreField = (n) => {
    // exact synonym wins; otherwise a contains-match is a weaker signal.
    for (const [field, syns] of Object.entries(FIELD_SYNONYMS)) {
      if (syns.includes(n)) return { field, strong: true }
    }
    for (const [field, syns] of Object.entries(FIELD_SYNONYMS)) {
      if (syns.some(s => n.includes(s) || s.includes(n))) return { field, strong: false }
    }
    return null
  }

  // Pass 1: strong (exact) matches. Pass 2: weak (contains) matches.
  for (const strongPass of [true, false]) {
    for (const h of headers) {
      if (headerToField[h]) continue
      // First/Last name columns are composed into `name` separately — don't let
      // them get grabbed as the generic name field (they'd capture only half).
      if (h === firstNameHeader || h === lastNameHeader) continue
      const n = norm(h)
      const m = scoreField(n)
      if (m && m.strong === strongPass && !usedFields.has(m.field)) {
        headerToField[h] = m.field
        usedFields.add(m.field)
      }
    }
  }

  // If no single "name" column but we have first/last, reserve the field.
  if (!usedFields.has('name') && (firstNameHeader || lastNameHeader)) {
    usedFields.add('name')
  }

  return { headerToField, firstNameHeader, lastNameHeader }
}

export function detectPlatform(headers) {
  const h = headers.map(norm)
  const has = (s) => h.includes(norm(s))
  if (has('pulse id') || has('item name')) return 'Monday.com'
  if (has('desired unit') || has('organization name') || has('org name')) return 'Pipedrive'
  if (has('opportunity name') || has('account name')) return 'Salesforce'
  if (has('company name') || has('deal name') || (has('email address') && has('lead status'))) return 'HubSpot'
  if (has('record id') || has('zoho')) return 'Zoho CRM'
  return 'Generic CSV'
}

// ---------------------------------------------------------------------------
// Value normalization
// ---------------------------------------------------------------------------

export function mapStatus(raw) {
  const s = String(raw || '').trim()
  if (!s) return 'New Inquiry'
  // exact pipeline stage already?
  const exact = PIPELINE_STAGES.find(st => st.toLowerCase() === s.toLowerCase())
  if (exact) return exact
  const n = s.toLowerCase()
  if (/(closed.?won|won|customer|active|current member|signed|member)/.test(n)) return 'Won - Active Member'
  if (/(closed.?lost|lost|dead|disqualif|unqualif|rejected|not interested)/.test(n)) return 'Lost'
  if (/(negotiat|objection)/.test(n)) return 'Negotiation / Objections'
  if (/(proposal|quote|agreement|contract sent)/.test(n)) return 'Agreement/Proposal Sent'
  if (/(tour|toured|visit|met|demo)/.test(n)) return 'Tour Completed'
  if (/(scheduled|booked|appointment)/.test(n)) return 'Tour Scheduled'
  if (/(qualif|mql|sql|hot|warm)/.test(n)) return 'Qualified'
  if (/(nurtur|cold|future|long.?term|follow.?up)/.test(n)) return 'Nurture'
  if (/(new|open|inquir|enquir|lead|contacted)/.test(n)) return 'New Inquiry'
  return 'New Inquiry'
}

export function mapInterest(raw) {
  const s = String(raw || '').trim()
  if (!s) return 'Dedicated Desk'
  const n = s.toLowerCase()
  if (/(private|suite|office)/.test(n)) return 'Private Office'
  if (/(virtual|mail|address)/.test(n)) return 'Virtual Office'
  if (/(meeting|conference|board ?room|room)/.test(n)) return 'Meeting Room'
  if (/(dedicated|desk|coworking|flex|hot ?desk|seat)/.test(n)) return 'Dedicated Desk'
  return s // preserve unknown custom interest verbatim
}

function parseTeamSize(raw) {
  const m = String(raw || '').match(/\d+/)
  const v = m ? parseInt(m[0], 10) : 1
  return Number.isFinite(v) && v > 0 ? v : 1
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

/**
 * Normalize one raw row into a full Lead-shaped object.
 * @returns {object} lead with `_issues: string[]` and `_valid: boolean`
 */
export function normalizeRow(row, headerToField, ctx = {}) {
  const get = (field) => {
    for (const [header, f] of Object.entries(headerToField)) {
      if (f === field && row[header] != null && String(row[header]).trim() !== '') return String(row[header]).trim()
    }
    return ''
  }

  let name = get('name')
  if (!name) {
    const fn = ctx.firstNameHeader ? (row[ctx.firstNameHeader] || '').trim() : ''
    const ln = ctx.lastNameHeader ? (row[ctx.lastNameHeader] || '').trim() : ''
    name = `${fn} ${ln}`.trim()
  }

  const email = get('email').toLowerCase()
  const company = get('company') || 'Individual'
  const phone = get('phone') || 'N/A'
  const interest = mapInterest(get('interest'))
  const status = mapStatus(get('status'))
  const source = get('source') || `Imported (${ctx.platform || 'CSV'})`
  const summary = get('summary') || `Imported from ${ctx.platform || 'file'} on ${new Date().toISOString().split('T')[0]}.`
  const teamSize = parseTeamSize(get('teamSize'))
  const startDate = get('startDate') || ''

  const issues = []
  if (!name && !email) issues.push('Missing both name and email')
  if (email && !EMAIL_RE.test(email)) issues.push(`Invalid email: ${email}`)

  return {
    id: `lead-imp-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    name: name || '(no name)',
    company, email, phone, source, interest, teamSize,
    startDate: startDate || new Date().toISOString().split('T')[0],
    status,
    urgencyScore: 60,
    intentScore: 55,
    summary,
    missingInfo: [],
    history: [{ date: new Date().toISOString().split('T')[0], action: 'CRM Import', note: `Imported & field-mapped from ${ctx.platform || 'uploaded file'}.` }],
    _issues: issues,
    _valid: issues.length === 0,
  }
}

// ---------------------------------------------------------------------------
// Orchestrator
// ---------------------------------------------------------------------------

/**
 * Full pipeline: parse -> auto-map -> normalize -> validate -> dedupe.
 * @param {string} text raw file contents
 * @param {string} fileName original filename (for format hints)
 * @param {string[]} existingEmails emails already in the CRM (for dedupe flags)
 */
export function buildImport(text, fileName = '', existingEmails = []) {
  const { headers, rows, format } = parseTable(text, fileName)
  const platform = detectPlatform(headers)
  const { headerToField, firstNameHeader, lastNameHeader } = autoMapHeaders(headers)

  const existing = new Set(existingEmails.map(e => String(e || '').toLowerCase()))
  const seen = new Set()
  const ctx = { platform, firstNameHeader, lastNameHeader }

  const leads = []
  let valid = 0, invalid = 0, duplicates = 0
  for (const row of rows) {
    const lead = normalizeRow(row, headerToField, ctx)
    if (lead.email) {
      if (existing.has(lead.email) || seen.has(lead.email)) { lead._duplicate = true; duplicates++ }
      seen.add(lead.email)
    }
    if (lead._valid) valid++; else invalid++
    leads.push(lead)
  }

  const mappedFields = new Set(Object.values(headerToField))
  if (firstNameHeader || lastNameHeader) mappedFields.add('name')
  const unmapped = headers.filter(h => !headerToField[h] && h !== firstNameHeader && h !== lastNameHeader)
  const missingImportant = ['name', 'email', 'company'].filter(f => !mappedFields.has(f))

  return {
    format, platform, headers, rows, headerToField, firstNameHeader, lastNameHeader,
    total: rows.length, valid, invalid, duplicates,
    unmappedHeaders: unmapped,
    missingImportant,
    leads,
    preview: leads.slice(0, 8),
  }
}
