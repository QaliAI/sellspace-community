import test from 'node:test'
import assert from 'node:assert/strict'
import { csvCell, leadsToCsv, leadExportFilename } from '../src/crm/leadExport.js'

test('csvCell quotes commas, quotes and newlines', () => {
  assert.equal(csvCell('a,b'), '"a,b"')
  assert.equal(csvCell('say "hi"'), '"say ""hi"""')
  assert.equal(csvCell('l1\nl2'), '"l1\nl2"')
  assert.equal(csvCell(null), '')
  assert.equal(csvCell(4), '4')
})

test('csvCell neutralises spreadsheet formulas', () => {
  for (const bad of ['=SUM(A1)', '+1', '-1', '@cmd']) {
    assert.ok(csvCell(bad).startsWith("'"), bad)
  }
})

test('leadsToCsv emits header plus one row per lead, including custom budget', () => {
  const csv = leadsToCsv([
    { name: 'Ada', company: 'Acme, Inc', email: 'a@x.co', status: 'Tour Booked', teamSize: 3, customFields: { budget: 1200 } },
  ])
  const lines = csv.trimEnd().split('\r\n')
  assert.equal(lines.length, 2)
  assert.match(lines[0], /^Name,Company,Email/)
  assert.match(lines[1], /^Ada,"Acme, Inc",a@x\.co/)
  assert.ok(lines[1].includes('1200'))
})

test('leadsToCsv handles an empty list and filename is dated', () => {
  assert.equal(leadsToCsv([]).trimEnd().split('\r\n').length, 1)
  assert.equal(leadExportFilename(new Date('2026-11-20T12:00:00Z')), 'sellspace-leads-2026-11-20.csv')
})
