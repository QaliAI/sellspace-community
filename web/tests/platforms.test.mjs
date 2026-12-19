/* global process, URL */
import test from 'node:test'
import assert from 'node:assert/strict'
import resources from '../../server/resources.js'
import calendar from '../../server/tourCalendar.js'

test('OfficeRnD reads all pages and returns no price or embedded people', async t => {
  const values = [{access_token:'example'}, {results:[{_id:1,name:'Unit A',member:'private',price:800}],cursorNext:'abc'}, {results:[{_id:2,name:'Unit B'}]}]
  const fetch = t.mock.method(globalThis,'fetch',async () => ({ok:true,json:async () => values.shift()}))
  const received = await resources.retrieve('officernd',['id','secret'],'example')
  assert.equal(received.resources.length,2)
  assert.equal('member' in received.resources[0],false)
  assert.equal('price' in received.resources[0],false)
  assert.equal(new URL(fetch.mock.calls[2].arguments[0]).searchParams.get('$cursorNext'),'abc')
  await assert.rejects(resources.retrieve('officernd',['id','secret'],'bad/org'))
})
test('Nexudus reads record count and Kisi only checks a selected place',async t => {
  const values = [{Records:[{Id:1,Name:'Room',Allocation:8}],TotalItems:1},[{id:2,name:'North'}]]
  t.mock.method(globalThis,'fetch',async () => ({ok:true,json:async () => values.shift()}))
  assert.equal((await resources.retrieve('nexudus',['token'])).resources[0].capacity,8)
  assert.equal((await resources.retrieve('kisi',['token','2'])).place,'North')
})
test('Deskworks requires the exact pinned feed host and disallows redirects',async t => {
  const original = process.env.DESKWORKS_INVENTORY_URL
  try {
    process.env.DESKWORKS_INVENTORY_URL = 'https://example.satellitedeskworks.com/example'
    const fetch = t.mock.method(globalThis,'fetch',async () => ({ok:true,json:async () => [{id:1,name:'Desk'}]}))
    await assert.rejects(resources.retrieve('deskworks',['token','different.satellitedeskworks.com']))
    assert.equal((await resources.retrieve('deskworks',['token','example.satellitedeskworks.com'])).resources[0].name,'Desk')
    assert.equal(fetch.mock.calls.length,1)
    assert.equal(fetch.mock.calls[0].arguments[1].redirect,'error')
  } finally {
    if (original === undefined) delete process.env.DESKWORKS_INVENTORY_URL
    else process.env.DESKWORKS_INVENTORY_URL = original
  }
})
test('tour feeds preserve stable event IDs, update revisions and exclude customer details',() => {
  const row = {workspace_id:'ws',id:'tour',leadName:'Private',status:'Scheduled',date:'2027-02-03',time:'11:15',revision:1}
  const initial=calendar.calendarText([row])
  assert.match(initial,/DTSTART:20270203T111500\r\n/)
  assert.doesNotMatch(initial,/Private/)
  const updated=calendar.calendarText([{...row,status:'Canceled',revision:2}])
  assert.equal(initial.match(/UID:.+/)[0],updated.match(/UID:.+/)[0])
  assert.match(updated,/STATUS:CANCELLED/)
  assert.match(updated,/SEQUENCE:2/)
})
