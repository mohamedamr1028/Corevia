import { useMemo, useState } from 'react'
import { addMonths, format, startOfMonth, startOfWeek, addDays, isSameMonth, isSameDay } from 'date-fns'
import { Plus } from 'lucide-react'
import { Modal } from '../components/Modal'
import { LeadForm, LeadPreview, serviceLabel } from '../components/LeadForm'
import { canEditVisits } from '../lib/permissions'
import { useApp } from '../store/AppContext'

export function CalendarPage() {
  const { state, currentUser, capability } = useApp()
  const canCreate = currentUser && ['admin', 'supervisor'].includes(capability)
  const canEdit = !!currentUser && canEditVisits(capability)
  const [cursor, setCursor] = useState(() => startOfMonth(new Date()))
  const [selectedDay, setSelectedDay] = useState<Date | null>(null)
  const [open, setOpen] = useState(false)
  const [leadId, setLeadId] = useState<string | null>(null)
  const hours = Array.from({ length: 15 }, (_, index) => index + 6)

  const days = useMemo(() => {
    const start = startOfWeek(cursor, { weekStartsOn: 0 })
    return Array.from({ length: 42 }, (_, index) => addDays(start, index))
  }, [cursor])

  const dayLeads = selectedDay
    ? state.leads.filter((item) => isSameDay(new Date(item.appointmentAt), selectedDay) && item.status !== 'cancelled')
    : []
  const live = leadId ? state.leads.find((item) => item.id === leadId) ?? null : null

  function openLead(id: string) {
    setLeadId(id)
  }

  function closeLead(appointmentAt?: string) {
    if (appointmentAt && selectedDay) setSelectedDay(new Date(appointmentAt))
    setLeadId(null)
  }

  return (
    <div className="stack">
      {!selectedDay && (
        <>
          <div className="toolbar">
            <button className="btn btn-ghost btn-sm" onClick={() => setCursor(addMonths(cursor, -1))}>‹</button>
            <h2 style={{ margin: 0 }}>{format(cursor, 'MMMM yyyy')}</h2>
            <button className="btn btn-ghost btn-sm" onClick={() => setCursor(addMonths(cursor, 1))}>›</button>
            <button className="btn btn-ghost btn-sm" onClick={() => { const now = new Date(); setCursor(startOfMonth(now)); setSelectedDay(now) }}>Today</button>
            <span className="muted">{state.leads.length} appointments</span>
            {canCreate && <button className="btn btn-primary" style={{ marginLeft: 'auto' }} onClick={() => setOpen(true)}><Plus size={16} /> New lead</button>}
          </div>
          <section className="panel" style={{ padding: 8 }}>
            <div className="calendar-board" style={{ display: 'grid', gridTemplateColumns: 'repeat(7, minmax(0, 1fr))', gap: 4 }}>
              {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((label) => (
                <div key={label} className="muted" style={{ fontSize: '0.75rem', padding: 6 }}>{label}</div>
              ))}
              {days.map((day) => {
                const items = state.leads.filter((item) => isSameDay(new Date(item.appointmentAt), day) && item.status !== 'cancelled')
                return (
                  <button
                    key={day.toISOString()}
                    type="button"
                    onClick={() => setSelectedDay(day)}
                    style={{
                      minHeight: 92,
                      textAlign: 'left',
                      border: '1px solid var(--line)',
                      borderRadius: 10,
                      background: isSameMonth(day, cursor) ? 'white' : 'transparent',
                      opacity: isSameMonth(day, cursor) ? 1 : 0.45,
                      padding: 6,
                      cursor: 'pointer',
                    }}
                  >
                    <div style={{ fontSize: '0.78rem', fontWeight: 700 }}>{format(day, 'd')}</div>
                    {items.slice(0, 3).map((item) => (
                      <div
                        key={item.id}
                        role="button"
                        onClick={(event) => {
                          event.stopPropagation()
                          openLead(item.id)
                        }}
                        style={{ fontSize: '0.68rem', marginTop: 3, background: 'var(--brand-soft)', borderRadius: 6, padding: '2px 4px', overflow: 'hidden', whiteSpace: 'nowrap' }}
                      >
                        {format(new Date(item.appointmentAt), 'h:mm a')} {item.firstName}
                      </div>
                    ))}
                  </button>
                )
              })}
            </div>
          </section>
        </>
      )}

      {selectedDay && (
        <section className="panel">
          <div className="toolbar" style={{ padding: '12px 16px' }}>
            <button className="btn btn-ghost btn-sm" onClick={() => setSelectedDay(null)}>‹ Month</button>
            <h2 style={{ margin: 0 }}>{format(selectedDay, 'EEEE d MMMM')}</h2>
            <button className="btn btn-ghost btn-sm" onClick={() => setSelectedDay(addDays(selectedDay, -1))}>‹</button>
            <button className="btn btn-ghost btn-sm" onClick={() => setSelectedDay(addDays(selectedDay, 1))}>›</button>
            <button className="btn btn-ghost btn-sm" onClick={() => { const now = new Date(); setCursor(startOfMonth(now)); setSelectedDay(now) }}>Today</button>
            <span className="muted">{dayLeads.length} visits</span>
          </div>
          <div>
            {hours.map((hour) => {
              const items = dayLeads.filter((item) => new Date(item.appointmentAt).getHours() === hour)
              return (
                <div key={hour} style={{ display: 'grid', gridTemplateColumns: '72px 1fr', minHeight: 56, borderTop: '1px solid var(--line)' }}>
                  <div className="muted" style={{ fontSize: '0.75rem', padding: '8px 10px' }}>
                    {format(new Date(2000, 0, 1, hour), 'h a')}
                  </div>
                  <div style={{ padding: 6, display: 'flex', flexDirection: 'column', gap: 4 }}>
                    {items.map((item) => (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => openLead(item.id)}
                        style={{
                          textAlign: 'left',
                          border: 'none',
                          borderLeft: '4px solid var(--brand)',
                          background: 'var(--brand-soft)',
                          borderRadius: 8,
                          padding: '6px 10px',
                          cursor: 'pointer',
                        }}
                      >
                        <strong>{item.firstName} {item.lastName}</strong>
                        <div className="muted" style={{ fontSize: '0.78rem' }}>
                          {format(new Date(item.appointmentAt), 'h:mm a')} · {serviceLabel(item.service)} · {state.workers.find((worker) => worker.id === item.workerId)?.name ?? 'Unassigned'}
                        </div>
                      </button>
                    ))}
                  </div>
                </div>
              )
            })}
          </div>
        </section>
      )}

      <Modal open={open} title="New lead" onClose={() => setOpen(false)}>
        <LeadForm onDone={() => setOpen(false)} />
      </Modal>
      <Modal open={!!live} title={live ? `${live.firstName} ${live.lastName}` : ''} onClose={() => setLeadId(null)}>
        {live && canEdit && <LeadForm key={live.id} lead={live} onDone={closeLead} />}
        {live && !canEdit && <LeadPreview leadId={live.id} />}
      </Modal>
    </div>
  )
}
