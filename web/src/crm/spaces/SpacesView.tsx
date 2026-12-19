import { useMemo, useState, type ChangeEvent, type FormEvent } from 'react'
import type { InventoryUnit } from '../types'

export interface SpacesViewProps {
  inventory: InventoryUnit[]
  occupancyPercent: number
  onAddUnit: (unit: Omit<InventoryUnit, 'id'>) => void
  onChangeUnitStatus: (unitId: string, status: InventoryUnit['status']) => void
  onImportCsv: (event: ChangeEvent<HTMLInputElement>) => void
}

const SPACE_TYPES: InventoryUnit['type'][] = [
  'Private Office',
  'Dedicated Desk',
  'Meeting Room',
  'Event Space',
  'Virtual Office',
]

const STATUS_OPTIONS: InventoryUnit['status'][] = [
  'Available',
  'Reserved',
  'Occupied',
  'Maintenance',
]

function statusTone(status: InventoryUnit['status']): string {
  switch (status) {
    case 'Available':
      return 'tone-ok'
    case 'Occupied':
      return 'tone-info'
    case 'Reserved':
      return 'tone-warn'
    case 'Maintenance':
      return 'tone-danger'
    default:
      return 'tone-muted'
  }
}

export function SpacesView({
  inventory,
  occupancyPercent,
  onAddUnit,
  onChangeUnitStatus,
  onImportCsv,
}: SpacesViewProps) {
  const [typeFilter, setTypeFilter] = useState<string>('All')
  const [statusFilter, setStatusFilter] = useState<string>('All')
  const [search, setSearch] = useState('')
  const [showAddForm, setShowAddForm] = useState(false)

  const [name, setName] = useState('')
  const [type, setType] = useState<InventoryUnit['type']>('Private Office')
  const [capacity, setCapacity] = useState('4')
  const [monthlyPrice, setMonthlyPrice] = useState('')
  const [status, setStatus] = useState<InventoryUnit['status']>('Available')

  const stats = useMemo(() => {
    const totalUnits = inventory.length
    const availableUnits = inventory.filter(u => u.status === 'Available')
    const occupiedSeats = inventory
      .filter(u => u.status === 'Occupied')
      .reduce((sum, u) => sum + (Number(u.capacity) || 0), 0)
    const vacantMonthlyValue = availableUnits
      .filter(u => u.type === 'Private Office' || u.type === 'Dedicated Desk' || u.type === 'Virtual Office')
      .reduce((sum, u) => sum + (Number(u.monthlyPrice) || 0), 0)
    return {
      totalUnits,
      availableCount: availableUnits.length,
      occupiedSeats,
      vacantMonthlyValue,
    }
  }, [inventory])

  const filteredUnits = useMemo(() => {
    const q = search.trim().toLowerCase()
    return inventory.filter(unit => {
      if (typeFilter !== 'All' && unit.type !== typeFilter) return false
      if (statusFilter !== 'All' && unit.status !== statusFilter) return false
      if (q && !unit.name.toLowerCase().includes(q) && !unit.type.toLowerCase().includes(q)) return false
      return true
    })
  }, [inventory, typeFilter, statusFilter, search])

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault()
    const trimmed = name.trim()
    if (!trimmed) return
    onAddUnit({
      name: trimmed,
      type,
      capacity: Math.max(1, Number(capacity) || 1),
      monthlyPrice: Math.max(0, Number(monthlyPrice) || 0),
      status,
    })
    setName('')
    setMonthlyPrice('')
    setCapacity(type === 'Dedicated Desk' || type === 'Virtual Office' ? '1' : '4')
    setShowAddForm(false)
  }

  return (
    <div style={{ display: 'grid', gap: '16px' }}>
      <div className="crm-page-head">
        <div>
          <h2>Workspace Spaces</h2>
          <p>Sellable offices, desks, meeting rooms, and event spaces tied to tour matching and quotes.</p>
        </div>
        <div className="crm-actions">
          <label className="button small" style={{ cursor: 'pointer', margin: 0 }}>
            Import CSV
            <input type="file" accept=".csv,.tsv,.txt" onChange={onImportCsv} style={{ display: 'none' }} />
          </label>
          <button
            type="button"
            className="button small primary"
            onClick={() => setShowAddForm(prev => !prev)}
          >
            {showAddForm ? 'Cancel' : '+ Add space'}
          </button>
        </div>
      </div>

      {/* Real Inventory Metrics */}
      <div className="crm-kpis" style={{ gridTemplateColumns: 'repeat(4, minmax(0, 1fr))' }}>
        <div className="crm-kpi">
          <span className="crm-kpi-label">Total spaces</span>
          <strong className="crm-kpi-value tnum">{stats.totalUnits}</strong>
          <span className="crm-kpi-note">Recorded in this workspace</span>
        </div>
        <div className="crm-kpi">
          <span className="crm-kpi-label">Available now</span>
          <strong className="crm-kpi-value tnum">{stats.availableCount}</strong>
          <span className="crm-kpi-note">
            {stats.vacantMonthlyValue > 0 ? `$${stats.vacantMonthlyValue.toLocaleString()}/mo open inventory` : 'No open monthly inventory'}
          </span>
        </div>
        <div className="crm-kpi">
          <span className="crm-kpi-label">Occupied capacity</span>
          <strong className="crm-kpi-value tnum">{stats.occupiedSeats}</strong>
          <span className="crm-kpi-note">Seats across occupied units</span>
        </div>
        <div className="crm-kpi">
          <span className="crm-kpi-label">Office &amp; desk occupancy</span>
          <strong className="crm-kpi-value tnum">{stats.totalUnits > 0 ? `${occupancyPercent}%` : '—'}</strong>
          <span className="crm-kpi-note">Private offices and dedicated desks</span>
        </div>
      </div>

      {/* Inline Add Space Form */}
      {showAddForm && (
        <section className="crm-panel">
          <div className="crm-panel-head">
            <h3>Add sellable space</h3>
          </div>
          <form onSubmit={handleSubmit} className="crm-panel-body" style={{ display: 'grid', gap: '12px' }}>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))', gap: '12px' }}>
              <label className="crm-field">
                <span>Space name</span>
                <input
                  type="text"
                  className="crm-input"
                  required
                  value={name}
                  onChange={e => setName(e.target.value)}
                  placeholder="e.g. Private Office 204"
                />
              </label>
              <label className="crm-field">
                <span>Category</span>
                <select
                  className="crm-select"
                  value={type}
                  onChange={e => setType(e.target.value as InventoryUnit['type'])}
                >
                  {SPACE_TYPES.map(option => (
                    <option key={option} value={option}>{option}</option>
                  ))}
                </select>
              </label>
              <label className="crm-field">
                <span>Capacity (seats)</span>
                <input
                  type="number"
                  min={1}
                  className="crm-input"
                  value={capacity}
                  onChange={e => setCapacity(e.target.value)}
                />
              </label>
              <label className="crm-field">
                <span>{type === 'Meeting Room' || type === 'Event Space' ? 'Rate ($/hr)' : 'Monthly rate ($/mo)'}</span>
                <input
                  type="number"
                  min={0} step="0.01" required
                  className="crm-input"
                  value={monthlyPrice}
                  onChange={e => setMonthlyPrice(e.target.value)}
                />
              </label>
              <label className="crm-field">
                <span>Status</span>
                <select
                  className="crm-select"
                  value={status}
                  onChange={e => setStatus(e.target.value as InventoryUnit['status'])}
                >
                  {STATUS_OPTIONS.map(option => (
                    <option key={option} value={option}>{option}</option>
                  ))}
                </select>
              </label>
            </div>
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px' }}>
              <button type="button" className="button small" onClick={() => setShowAddForm(false)}>
                Cancel
              </button>
              <button type="submit" className="button small primary">
                Save space
              </button>
            </div>
          </form>
        </section>
      )}

      {/* Filter Bar */}
      <div className="crm-toolbar" style={{ padding: 0, border: 0 }}>
        <div className="crm-filter-pills">
          {['All', ...SPACE_TYPES].map(category => (
            <button
              key={category}
              type="button"
              className={`crm-filter-pill${typeFilter === category ? ' is-active' : ''}`}
              onClick={() => setTypeFilter(category)}
            >
              {category}
            </button>
          ))}
        </div>
        <div style={{ display: 'flex', gap: '8px', marginLeft: 'auto', flexWrap: 'wrap' }}>
          <input
            type="search"
            className="crm-input"
            aria-label="Search spaces"
            placeholder="Filter by space name..."
            value={search}
            onChange={e => setSearch(e.target.value)}
          />
          <select
            className="crm-select"
            aria-label="Filter by status"
            value={statusFilter}
            onChange={e => setStatusFilter(e.target.value)}
          >
            <option value="All">All statuses</option>
            {STATUS_OPTIONS.map(option => (
              <option key={option} value={option}>{option}</option>
            ))}
          </select>
        </div>
      </div>

      {/* Inventory Grid */}
      {filteredUnits.length === 0 ? (
        <div className="crm-panel crm-empty">
          <strong>{inventory.length === 0 ? 'No spaces added yet' : 'No spaces match this filter'}</strong>
          {inventory.length === 0
            ? 'Add your offices, dedicated desks, and meeting rooms so staff can match tours and build quotes.'
            : 'Clear your search or choose another category.'}
        </div>
      ) : (
        <div className="crm-space-grid">
          {filteredUnits.map(unit => {
            const rateUnit = unit.type === 'Meeting Room' || unit.type === 'Event Space' ? '/hr' : '/mo'
            return (
              <article key={unit.id} className="crm-space-card">
                <div className="crm-space-head">
                  <div style={{ minWidth: 0 }}>
                    <strong style={{ fontSize: '14px', color: 'var(--c-text)', display: 'block' }}>{unit.name}</strong>
                    <span style={{ fontSize: '12px', color: 'var(--c-text-3)' }}>
                      {unit.type} · {unit.capacity} {unit.capacity === 1 ? 'seat' : 'seats'}
                    </span>
                  </div>
                  <span className={`crm-badge ${statusTone(unit.status)}`}>{unit.status}</span>
                </div>

                <div className="crm-space-meta">
                  <strong className="tnum" style={{ fontSize: '14px', color: 'var(--c-text)' }}>
                    ${Number(unit.monthlyPrice || 0).toLocaleString()}{rateUnit}
                  </strong>
                  <select
                    className="crm-select"
                    aria-label={`Status for ${unit.name}`}
                    value={unit.status}
                    onChange={e => onChangeUnitStatus(unit.id, e.target.value as InventoryUnit['status'])}
                    style={{ height: '26px', minHeight: '26px', fontSize: '12px', padding: '0 6px' }}
                  >
                    {STATUS_OPTIONS.map(option => (
                      <option key={option} value={option}>{option}</option>
                    ))}
                  </select>
                </div>
              </article>
            )
          })}
        </div>
      )}
    </div>
  )
}
