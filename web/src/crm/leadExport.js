// Lead CSV export. Pure functions so they can be unit tested without a browser.
// Cells that a spreadsheet could execute as a formula are neutralised with a
// leading apostrophe, mirroring the import-side protection in leadImport.js.

export const LEAD_EXPORT_COLUMNS = [
  ['Name', lead => lead.name],
  ['Company', lead => lead.company],
  ['Email', lead => lead.email],
  ['Phone', lead => lead.phone],
  ['Stage', lead => lead.status],
  ['Source', lead => lead.source],
  ['Product interest', lead => lead.interest],
  ['Team size', lead => lead.teamSize],
  ['Desired start date', lead => lead.startDate],
  ['Intent score', lead => lead.intentScore],
  ['Urgency score', lead => lead.urgencyScore],
  ['Budget', lead => lead.customFields?.budget],
  ['Summary', lead => lead.summary],
]

export function csvCell(value) {
  let text = value === undefined || value === null ? '' : String(value)
  if (/^[=+\-@\t\r]/.test(text)) text = `'${text}`
  return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text
}

export function leadsToCsv(leads) {
  const header = LEAD_EXPORT_COLUMNS.map(([label]) => csvCell(label)).join(',')
  const rows = (leads || []).map(lead =>
    LEAD_EXPORT_COLUMNS.map(([, read]) => csvCell(read(lead))).join(','),
  )
  return `${[header, ...rows].join('\r\n')}\r\n`
}

export function leadExportFilename(date = new Date()) {
  return `sellspace-leads-${date.toISOString().slice(0, 10)}.csv`
}
