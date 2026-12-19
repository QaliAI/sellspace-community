import assert from 'node:assert/strict'
import { performance } from 'node:perf_hooks'
import { filterAndSortLeads, buildDashboardSummary } from '../web/src/crm/metrics.js'
import { leadsToCsv } from '../web/src/crm/leadExport.js'

const count = Number(process.argv[2] || 10000)
assert.ok(Number.isInteger(count) && count >= 1 && count <= 100000)
const leads = Array.from({length:count}, (_,i) => ({
  id:'lead-'+i, name:'Sample '+i, email:'record-'+i+'@example.test', company:'Example',
  source:'Web', status:'New Inquiry', interest:'Private Office', history:[{action:'Created',date:'2026-02-01'}],
}))
function measure(label, operation) {
  const start = performance.now()
  const result = operation()
  console.log(label, count, 'leads', Math.round(performance.now()-start), 'ms')
  return result
}
assert.equal(measure('Dashboard',()=>buildDashboardSummary({leads})).counts.leads,count)
assert.equal(measure('Sort',()=>filterAndSortLeads(leads)).length,count)
assert.equal(measure('Search',()=>filterAndSortLeads(leads,{query:leads.at(-1).email})).length,1)
assert.equal(measure('CSV export',()=>leadsToCsv(leads)).trim().split('\r\n').length,count+1)
