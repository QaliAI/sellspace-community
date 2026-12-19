import { parseTable } from '../../leadImport'
import type { InventoryUnit } from '../types'

const types: InventoryUnit['type'][] = ['Dedicated Desk', 'Hot Desk', 'Private Office', 'Meeting Room', 'Event Space', 'Virtual Office']
const statuses: InventoryUnit['status'][] = ['Available', 'Occupied', 'Reserved', 'Maintenance']

export function parseInventory(text: string, filename: string): InventoryUnit[] {
  const { headers, rows } = parseTable(text, filename)
  const column = (...names: string[]) => {
    const matches = headers.filter(key => names.includes(key.toLowerCase().replace(/[^a-z0-9]/g, '')))
    if (matches.length !== 1) throw new Error('Use exactly one ' + names[0] + ' column.')
    return matches[0]
  }
  const nameKey = column('name', 'unitname', 'title', 'office', 'space')
  const typeKey = column('type', 'spacetype', 'unittype', 'category')
  const capacityKey = column('capacity', 'seats', 'capacityseats', 'size')
  const statusKey = column('status', 'state', 'availability')
  const priceKey = column('price', 'monthlyprice', 'rate', 'cost')
  return rows.map((row, index) => {
    const name = row[nameKey]?.trim()
    const type = types.find(item => item.toLowerCase() === row[typeKey]?.trim().toLowerCase())
    const status = statuses.find(item => item.toLowerCase() === row[statusKey]?.trim().toLowerCase())
    const capacity = Number(row[capacityKey])
    const raw = (row[priceKey] || '').trim()
    const monthlyPrice = Number(raw.replace(/[$,]/g, ''))
    const line = 'Row ' + (index + 2) + ': '
    if (!name || !type || !status) throw new Error(line + 'check the space name, type and availability status.')
    if (!Number.isSafeInteger(capacity) || capacity < 1) throw new Error(line + 'enter a positive whole capacity.')
    if (!/^\$?(?:\d+|\d{1,3}(?:,\d{3})+)(?:\.\d{1,2})?$/.test(raw) || !Number.isSafeInteger(Math.round(monthlyPrice * 100))) {
      throw new Error(line + 'enter a price such as 1200.50 or 0.')
    }
    return { id: 'inv-' + crypto.randomUUID(), name, type, status, capacity, monthlyPrice }
  })
}
