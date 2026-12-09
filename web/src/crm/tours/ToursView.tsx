import React, { useMemo, useState } from 'react'
import type { Lead, Tour } from '../types'
import { formatShortDate, isOpenLead, relativeDay, toDateOnly, todayIso } from '../metrics'

export interface ToursViewProps {
  leads: Lead[];
  tours: Tour[];
  scheduleSuccess: string | null;
  scheduleLeadId: string;
  setScheduleLeadId: (val: string) => void;
  scheduleDate: string;
  setScheduleDate: (val: string) => void;
  scheduleTime: string;
  setScheduleTime: (val: string) => void;
  scheduleType: string;
  setScheduleType: (val: any) => void;
  handleScheduleTour: (e: React.FormEvent) => void;
  setLoggingTourId: (id: string | null) => void;
  today?: string;
}

const STATUS_TONE: Record<string, string> = {
  Completed: 'tone-ok',
  Confirmed: 'tone-info',
  Scheduled: 'tone-info',
  'No-Show': 'tone-danger',
  Canceled: 'tone-danger',
}

export function ToursView({
  leads,
  tours,
  scheduleSuccess,
  scheduleLeadId,
  setScheduleLeadId,
  scheduleDate,
  setScheduleDate,
  scheduleTime,
  setScheduleTime,
  scheduleType,
  setScheduleType,
  handleScheduleTour,
  setLoggingTourId,
  today = todayIso(),
}: ToursViewProps) {
  const [monthOffset, setMonthOffset] = useState(0)
  const [filter, setFilter] = useState<'upcoming' | 'past' | 'all'>('all')

  const month = useMemo(() => {
    const [year, monthIndex] = today.split('-').map(Number)
    const first = new Date(year, monthIndex - 1 + monthOffset, 1)
    const daysInMonth = new Date(first.getFullYear(), first.getMonth() + 1, 0).getDate()
    return {
      year: first.getFullYear(),
      index: first.getMonth(),
      leadingBlanks: first.getDay(),
      daysInMonth,
      label: first.toLocaleDateString('en-US', { month: 'long', year: 'numeric' }),
    }
  }, [today, monthOffset])

  const toursByDay = useMemo(() => {
    const map = new Map<string, Tour[]>()
    for (const tour of tours) {
      const date = toDateOnly(tour.scheduledAt)
      if (!date) continue
      if (!map.has(date)) map.set(date, [])
      map.get(date)!.push(tour)
    }
    return map
  }, [tours])

  const registry = useMemo(() => {
    const sorted = [...tours].sort((a, b) => String(b.scheduledAt).localeCompare(String(a.scheduledAt)))
    if (filter === 'all') return sorted
    return sorted.filter(tour => {
      const active = tour.status === 'Scheduled' || tour.status === 'Confirmed'
      return filter === 'upcoming' ? active : !active
    })
  }, [tours, filter])

  const dayIso = (day: number) => `${month.year}-${String(month.index + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`

  return (
    <div className="crm-grid cols-2">
      <div className="crm-stack">
        <section className="crm-panel">
          <div className="crm-panel-head">
            <h2 style={{ margin: 0, fontSize: '13px', fontWeight: 600 }}>Schedule a Tour</h2>
          </div>
          <div className="crm-panel-body">
            {scheduleSuccess && (
              <div className="crm-badge tone-ok" role="status" style={{ height: 'auto', padding: '6px 8px', marginBottom: '10px', whiteSpace: 'normal' }}>
                {scheduleSuccess}
              </div>
            )}
            <form onSubmit={handleScheduleTour} className="crm-form-grid">
              <label className="crm-field" style={{ gridColumn: '1 / -1' }}>
                Select Lead
                <select className="crm-select" value={scheduleLeadId} onChange={e => setScheduleLeadId(e.target.value)}>
                  <option value="">Choose a lead</option>
                  {leads.filter(isOpenLead).map(l => (
                    <option key={l.id} value={l.id}>{l.name} ({l.company}) - {l.interest}</option>
                  ))}
                </select>
              </label>
              <label className="crm-field">
                Tour Date
                <input className="crm-input" type="date" value={scheduleDate} onChange={e => setScheduleDate(e.target.value)} />
              </label>
              <label className="crm-field">
                Tour Time
                <input className="crm-input" type="time" value={scheduleTime} onChange={e => setScheduleTime(e.target.value)} />
              </label>
              <label className="crm-field" style={{ gridColumn: '1 / -1' }}>
                Tour Type
                <select className="crm-select" value={scheduleType} onChange={e => setScheduleType(e.target.value as 'In-Person' | 'Virtual' | 'Phone')}>
                  <option value="In-Person">In-Person Tour</option>
                  <option value="Virtual">Virtual Video Tour</option>
                  <option value="Phone">Phone Consultation</option>
                </select>
              </label>
              <div style={{ gridColumn: '1 / -1' }}>
                <button className="button primary" type="submit">Schedule Tour Appointment</button>
                <p className="crm-row-sub" style={{ margin: '6px 0 0' }}>
                  Saves the tour in SellSpace and moves the lead to Tour Scheduled. No calendar invite is sent; calendar sync is not available in this release.
                </p>
              </div>
            </form>
          </div>
        </section>

        <section className="crm-panel">
          <div className="crm-panel-head">
            <h2 style={{ margin: 0, fontSize: '13px', fontWeight: 600 }}>Month view: {month.label}</h2>
            <div className="crm-actions">
              <button type="button" className="button small" onClick={() => setMonthOffset(offset => offset - 1)} aria-label="Previous month">Prev</button>
              <button type="button" className="button small" onClick={() => setMonthOffset(0)} disabled={monthOffset === 0}>Today</button>
              <button type="button" className="button small" onClick={() => setMonthOffset(offset => offset + 1)} aria-label="Next month">Next</button>
            </div>
          </div>
          <div className="crm-panel-body">
            <div className="crm-calendar">
              {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map(d => <div key={d} className="crm-calendar-dow">{d}</div>)}
              {Array.from({ length: month.leadingBlanks }).map((_, index) => <div key={`blank-${index}`} className="crm-calendar-day" aria-hidden="true" />)}
              {Array.from({ length: month.daysInMonth }).map((_, index) => {
                const day = index + 1
                const iso = dayIso(day)
                const dayTours = toursByDay.get(iso) || []
                return (
                  <div key={iso} className={`crm-calendar-day${iso === today ? ' is-today' : ''}`}>
                    <span>{day}</span>
                    {dayTours.map(t => (
                      <span key={t.id} className="crm-calendar-event" title={`${t.leadName} · ${String(t.scheduledAt).slice(11, 16)} · ${t.status}`}>
                        {t.leadName}
                      </span>
                    ))}
                  </div>
                )
              })}
            </div>
          </div>
        </section>
      </div>

      <section className="crm-panel">
        <div className="crm-panel-head">
          <h2 style={{ margin: 0, fontSize: '13px', fontWeight: 600 }}>Tours Registry</h2>
          <select className="crm-select" value={filter} onChange={e => setFilter(e.target.value as 'upcoming' | 'past' | 'all')} aria-label="Filter tours" style={{ height: '28px' }}>
            <option value="all">All tours</option>
            <option value="upcoming">Scheduled</option>
            <option value="past">Completed and closed</option>
          </select>
        </div>
        <div className="crm-panel-body flush">
          {tours.length === 0 ? (
            <div className="crm-empty">
              <strong>No tours yet</strong>
              Schedule a tour for an open lead and it will appear here.
            </div>
          ) : registry.length === 0 ? (
            <div className="crm-empty">No tours match this filter.</div>
          ) : (
            <div className="crm-rows">
              {registry.map(tour => {
                const active = tour.status === 'Confirmed' || tour.status === 'Scheduled'
                const date = toDateOnly(tour.scheduledAt)
                const pastDue = active && Boolean(date && date < today)
                return (
                  <div key={tour.id} className="crm-row" style={{ alignItems: 'flex-start' }}>
                    <div className="crm-row-main">
                      <div className="crm-row-title">
                        <span className={`crm-badge ${STATUS_TONE[tour.status] || ''}`}>{tour.status}</span>
                        <strong style={{ fontWeight: 600 }}>{tour.leadName}</strong>
                      </div>
                      <div className="crm-row-sub">{tour.company}</div>
                      <div className="crm-row-sub" style={pastDue ? { color: 'var(--c-danger)' } : undefined}>
                        {formatShortDate(tour.scheduledAt)} {String(tour.scheduledAt).slice(11, 16)} · {tour.type} · {relativeDay(tour.scheduledAt, today)}
                        {pastDue ? ' · outcome not logged' : ''}
                      </div>
                      {tour.status === 'Completed' && (
                        <div className="crm-row-sub" style={{ marginTop: '4px', whiteSpace: 'normal' }}>
                          Shown: {tour.unitsShown?.join(', ') || 'Not recorded'} · Objections: {tour.objections?.join(', ') || 'None'} · Proposed: {tour.proposals?.join(' | ') || 'Not recorded'}
                        </div>
                      )}
                    </div>
                    {active && (
                      <button type="button" className="button small" onClick={() => setLoggingTourId(tour.id)} style={{ flexShrink: 0 }}>Log Tour Outcome</button>
                    )}
                  </div>
                )
              })}
            </div>
          )}
        </div>
      </section>
    </div>
  )
}
