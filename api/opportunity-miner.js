function readRequestBody(request) {
  return new Promise((resolve, reject) => {
    let body = ''
    request.on('data', (chunk) => { body += chunk })
    request.on('end', () => resolve(body))
    request.on('error', reject)
  })
}

// Lightweight parsing of simple CSV rows
function parseCsvContent(csvText) {
  const lines = csvText.split('\n')
  const headers = lines[0].split(',').map(h => h.trim().replace(/["']/g, ''))
  const results = []

  for (let i = 1; i < lines.length; i++) {
    const line = lines[i].trim()
    if (!line) continue

    // Basic comma splitter (ignoring nested commas for lightweight, zero-dependency reliability)
    const values = line.split(',').map(v => v.trim().replace(/["']/g, ''))
    const row = {}
    headers.forEach((header, idx) => {
      row[header] = values[idx] || ''
    })
    results.push(row)
  }
  return results
}

// First-party fit score algorithm
function calculateFitScoreV2(item, locationMiles = 5.0) {
  let score = 30 // base score
  const explanations = []

  // 1. Proximity
  if (locationMiles <= 2.0) {
    score += 25
    explanations.push("Proximity: +25 pts (within 2 miles)")
  } else if (locationMiles <= 5.0) {
    score += 15
    explanations.push("Proximity: +15 pts (within 5 miles)")
  } else if (locationMiles <= 10.0) {
    score += 5
    explanations.push("Proximity: +5 pts (within 10 miles)")
  } else {
    explanations.push("Proximity: +0 pts (outside 10 miles)")
  }

  // 2. High-fit professional services industry fit
  const professionalServices = [
    'legal', 'law', 'accounting', 'finance', 'consulting', 'insurance', 'recruiting', 
    'marketing', 'agency', 'startups', 'tech', 'software', 'healthcare admin'
  ]
  const ind = (item.industry || '').toLowerCase()
  let industryMatched = false
  for (const p of professionalServices) {
    if (ind.includes(p)) {
      score += 25
      explanations.push(`Industry Fit: +25 pts (Professional Service - ${item.industry})`)
      industryMatched = true
      break
    }
  }
  if (!industryMatched) {
    explanations.push("Industry Fit: +5 pts (Generic commercial segment)")
    score += 5
  }

  // 3. Team size office capacity alignment
  const size = parseInt(item.employeeEstimate || '1')
  if (size >= 4 && size <= 10) {
    score += 20
    explanations.push("Team Capacity: +20 pts (perfect private office capacity)")
  } else if (size >= 2 && size < 4) {
    score += 15
    explanations.push("Team Capacity: +15 pts (dedicated desk / micro suite capacity)")
  } else if (size > 10 && size <= 25) {
    score += 10
    explanations.push("Team Capacity: +10 pts (flex executive team scale)")
  } else {
    score += 5
    explanations.push("Team Capacity: +5 pts (virtual address / hot desk scale)")
  }

  // 4. Data completeness (reliability factor)
  let completeness = 0
  if (item.domain) completeness += 5
  if (item.email) completeness += 5
  if (item.phone) completeness += 5
  if (completeness > 0) {
    score += completeness
    explanations.push(`Data Completeness: +${completeness} pts (direct contacts mapped)`)
  }

  // 5. Source weight
  const src = (item.source || '').toLowerCase()
  if (src.includes('sos') || src.includes('filing')) {
    score += 10
    explanations.push("Source Recency: +10 pts (Secretary of State registry filer)")
  } else if (src.includes('chamber')) {
    score += 5
    explanations.push("Source Weight: +5 pts (Chamber of Commerce directory)")
  }

  return {
    score: Math.min(score, 100),
    explanations
  }
}

module.exports = async function handler(request, response) {
  const method = request.method

  if (method !== 'POST') {
    response.setHeader('Allow', 'POST')
    response.status(405).json({ error: `Method ${method} not allowed` })
    return
  }

  try {
    const rawBody = await readRequestBody(request)
    const data = JSON.parse(rawBody || '{}')
    const action = data.action || ''

    console.log(`Local Opportunity Miner API hit with action: ${action}`)

    // --- ACTION 1: CSV NORMALIZE & DEDUPLICATE ---
    if (action === 'csv_normalize') {
      const csvText = data.csvText || ''
      if (!csvText) {
        response.status(400).json({ error: 'Bad Request', message: 'No CSV content provided.' })
        return
      }

      const rawRows = parseCsvContent(csvText)
      const normalized = []
      const dedupedLogs = []
      
      // Tracking sets for in-memory deduplication
      const domainsSet = new Set()
      const compCitySet = new Set()
      const emailsSet = new Set()
      const phonesSet = new Set()

      rawRows.forEach((row, index) => {
        const comp = row.companyName || row.Company || 'Unknown Corp'
        const dom = row.domain || row.Domain || ''
        const email = row.email || row.Email || ''
        const phone = row.phone || row.Phone || ''
        const city = row.city || row.City || 'Austin'
        const industry = row.industry || row.Industry || 'Professional Services'
        const employeeEstimate = parseInt(row.employeeEstimate || row.EmployeeEstimate || '4')
        const source = row.source || row.Source || 'CSV Manual Import'
        const address = row.address || row.Address || ''
        const notes = row.notes || row.Notes || ''

        // Multi-coefficient Deduplication check
        let isDuplicate = false
        let reason = ''

        if (dom && domainsSet.has(dom.toLowerCase())) {
          isDuplicate = true
          reason = `Duplicate Domain: ${dom}`
        } else if (email && emailsSet.has(email.toLowerCase())) {
          isDuplicate = true
          reason = `Duplicate Contact Email: ${email}`
        } else if (phone && phonesSet.has(phone)) {
          isDuplicate = true
          reason = `Duplicate Phone Number: ${phone}`
        } else {
          const compCityKey = `${comp.toLowerCase().replace(/[^a-z0-9]/g, '')}_${city.toLowerCase()}`
          if (compCitySet.has(compCityKey)) {
            isDuplicate = true
            reason = `Duplicate Corporate Name & City: ${comp} in ${city}`
          }
        }

        if (isDuplicate) {
          dedupedLogs.push(`Row #${index + 1} Ignored. Reason: ${reason}`)
          return
        }

        // Add to dedupe indexes
        if (dom) domainsSet.add(dom.toLowerCase())
        if (email) emailsSet.add(email.toLowerCase())
        if (phone) phonesSet.add(phone)
        const compCityKey = `${comp.toLowerCase().replace(/[^a-z0-9]/g, '')}_${city.toLowerCase()}`
        compCitySet.add(compCityKey)

        // Calculate Coworking Fit Score v2
        const distanceMiles = parseFloat(row.distanceMiles || '3.2')
        const fitCalc = calculateFitScoreV2({
          companyName: comp,
          domain: dom,
          email,
          phone,
          industry,
          employeeEstimate,
          source
        }, distanceMiles)

        normalized.push({
          id: `sig-miner-csv-${Date.now()}-${index}`,
          companyName: comp,
          domain: dom,
          industry,
          location: address ? `${address}, ${city}` : `${distanceMiles} miles from center`,
          distanceMiles,
          employeeEstimate,
          signalType: 'manual upload',
          signalSource: source,
          signalDescription: notes || `Discovered via CSV importer. Estimated workspace scale: ${employeeEstimate} seats.`,
          confidenceScore: null,
          coworkingFitScore: fitCalc.score,
          recommendedProduct: employeeEstimate >= 4 ? 'private office' : employeeEstimate >= 2 ? 'dedicated desk' : 'virtual office',
          recommendedAction: `Schedule outreach to ${comp} promoting flexible ${employeeEstimate >= 4 ? 'Private Suites' : 'Hot Desk packages'}.`,
          enrichmentStatus: 'Pending',
          rawPayload: {
            ...row,
            scoringExplanations: fitCalc.explanations
          },
          createdAt: new Date().toISOString(),
          status: 'Active'
        })
      })

      response.status(200).json({
        status: 'success',
        recordsProcessed: normalized.length,
        dedupeCount: dedupedLogs.length,
        normalizedSignals: normalized,
        logs: dedupedLogs
      })
      return
    }

    else if (action === 'rss_fetch' || action === 'sos_filings' || action === 'enrich') {
      response.status(501).json({
        status: 'not_configured',
        simulated: false,
        persisted: false,
        signals: [],
        message: 'This prospecting source is not connected. No companies, filings, or enrichment data were created.',
      })
      return
    }

    response.status(400).json({ error: 'Bad Request', message: `Action "${action}" is not recognized.` })
  } catch (err) {
    console.error('Opportunity Miner Runtime error:', err)
    response.status(500).json({
      error: 'Server Error',
      message: 'Failed to process Local Opportunity Miner transaction.',
      details: err.message
    })
  }
}
