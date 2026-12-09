import test from 'node:test'
import assert from 'node:assert/strict'
import { buildImport, parseTable, mapStatus, mapInterest } from '../src/leadImport.js'

test('parses quoted CSV with embedded commas and newlines', () => {
  const csv = 'Name,Company,Notes\n"Wayne, Bruce","Wayne Enterprises","Wants a big\nquiet office"\nClark Kent,Daily Planet,Reporter'
  const { headers, rows } = parseTable(csv, 'x.csv')
  assert.deepEqual(headers, ['Name', 'Company', 'Notes'])
  assert.equal(rows.length, 2)
  assert.equal(rows[0].Name, 'Wayne, Bruce')
  assert.match(rows[0].Notes, /big\nquiet/)
})

test('handles escaped double-quotes', () => {
  const { rows } = parseTable('Name,Note\nBob,"He said ""hi"" today"', 'x.csv')
  assert.equal(rows[0].Note, 'He said "hi" today')
})

test('auto-detects semicolon and tab delimiters', () => {
  assert.equal(parseTable('a;b;c\n1;2;3').format, 'semicolon')
  assert.equal(parseTable('a\tb\tc\n1\t2\t3').format, 'tsv')
})

test('strips BOM', () => {
  const { headers } = parseTable('﻿Name,Email\nA,a@b.com')
  assert.deepEqual(headers, ['Name', 'Email'])
})

test('maps HubSpot-style headers', () => {
  const csv = 'Full Name,Company,Email Address,Phone,Lead Status,Space Interest,Team Size\nClark Kent,Daily Planet,clark@dp.com,212-555-0100,Qualified,Private Office,3'
  const r = buildImport(csv, 'hubspot.csv')
  assert.equal(r.platform, 'HubSpot')
  const lead = r.leads[0]
  assert.equal(lead.name, 'Clark Kent')
  assert.equal(lead.company, 'Daily Planet')
  assert.equal(lead.email, 'clark@dp.com')
  assert.equal(lead.interest, 'Private Office')
  assert.equal(lead.status, 'Qualified')
  assert.equal(lead.teamSize, 3)
  assert.equal(lead._valid, true)
})

test('maps Pipedrive-style headers (organization, desired unit)', () => {
  const csv = 'Person Name,Organization Name,Email,Phone,Desired Unit,Stage\nMonica Geller,Geller Law,monica@gl.com,512-555-1,Dedicated Desk,Tour Scheduled'
  const r = buildImport(csv, 'pipedrive.csv')
  assert.equal(r.platform, 'Pipedrive')
  assert.equal(r.leads[0].company, 'Geller Law')
  assert.equal(r.leads[0].interest, 'Dedicated Desk')
  assert.equal(r.leads[0].status, 'Tour Scheduled')
})

test('combines split first/last name columns', () => {
  const csv = 'First Name,Last Name,Email\nPeter,Parker,peter@bugle.com'
  const r = buildImport(csv, 'salesforce.csv')
  assert.equal(r.leads[0].name, 'Peter Parker')
  assert.equal(r.leads[0].email, 'peter@bugle.com')
})

test('normalizes arbitrary statuses and interests to our model', () => {
  assert.equal(mapStatus('Closed Won'), 'Won - Active Member')
  assert.equal(mapStatus('closed lost'), 'Lost')
  assert.equal(mapStatus('MQL'), 'Qualified')
  assert.equal(mapStatus(''), 'New Inquiry')
  assert.equal(mapInterest('hot desk'), 'Dedicated Desk')
  assert.equal(mapInterest('Executive Suite'), 'Private Office')
  assert.equal(mapInterest('Mailbox / Virtual'), 'Virtual Office')
})

test('flags invalid emails and missing identity', () => {
  const csv = 'Name,Email\nNoEmail Guy,not-an-email\n,'
  const r = buildImport(csv)
  assert.equal(r.leads[0]._valid, false)
  assert.ok(r.leads[0]._issues.some(i => /Invalid email/.test(i)))
  assert.equal(r.invalid, 2)
})

test('flags duplicates against existing + within batch', () => {
  const csv = 'Name,Email\nA,dup@x.com\nB,dup@x.com\nC,new@x.com'
  const r = buildImport(csv, 'x.csv', ['existing@x.com'])
  assert.equal(r.duplicates, 1) // 2nd dup@x.com flagged
  const r2 = buildImport('Name,Email\nA,existing@x.com', 'x.csv', ['existing@x.com'])
  assert.equal(r2.duplicates, 1)
})

test('parses JSON array exports', () => {
  const json = JSON.stringify([{ name: 'Jane', company: 'Acme', email: 'jane@acme.com', interest: 'office' }])
  const r = buildImport(json, 'export.json')
  assert.equal(r.format, 'json')
  assert.equal(r.leads[0].name, 'Jane')
  assert.equal(r.leads[0].interest, 'Private Office')
})

test('reports unmapped headers and missing important fields', () => {
  const r = buildImport('Weird Col,Another\nx,y', 'x.csv')
  assert.ok(r.unmappedHeaders.includes('Weird Col'))
  assert.ok(r.missingImportant.includes('email'))
})
