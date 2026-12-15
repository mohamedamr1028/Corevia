import { useState, type FormEvent } from 'react'
import { format } from 'date-fns'
import { useApp } from '../store/AppContext'
import type { Lead, LeadStatus, ServiceKind } from '../types'

function leadPhotos(lead?: Pick<Lead, 'attachments' | 'photoDataUrl'>) {
  if (lead?.attachments?.length) return lead.attachments
  return lead?.photoDataUrl ? [lead.photoDataUrl] : []
}

const halfHours = Array.from({ length: 48 }, (_, index) => {
  const hour = Math.floor(index / 2)
  const minute = index % 2 === 0 ? 0 : 30
  return {
    value: `${String(hour).padStart(2, '0')}:${minute === 0 ? '00' : '30'}`,
    label: format(new Date(2000, 0, 1, hour, minute), 'h:mm a'),
  }
})

function snapHalfHour(date: Date) {
  const next = new Date(date)
  next.setSeconds(0, 0)
  const minutes = date.getMinutes()
  if (minutes === 0 || minutes === 30) return next
  if (minutes < 15) next.setMinutes(0)
  else if (minutes < 45) next.setMinutes(30)
  else next.setHours(next.getHours() + 1, 0, 0, 0)
  return next
}

const empty = {
  firstName: '',
  lastName: '',
  phone: '',
  street: '',
  city: '',
  area: '',
  locationUrl: '',
  service: 'battery_change' as ServiceKind,
  appointmentDate: '',
  appointmentTime: '',
  workerId: '',
  note: '',
  attachments: [] as string[],
}

export function LeadForm({ onDone, lead }: { onDone: (appointmentAt?: string) => void; lead?: Lead }) {
  const { state, createLead, updateLead } = useApp()
  const [form, setForm] = useState(() => {
    const appointment = lead ? snapHalfHour(new Date(lead.appointmentAt)) : null
    return lead
      ? {
          firstName: lead.firstName,
          lastName: lead.lastName,
          phone: lead.phone,
          street: lead.street,
          city: lead.city,
          area: lead.area,
          locationUrl: lead.locationUrl ?? '',
          service: lead.service,
          appointmentDate: format(appointment!, 'yyyy-MM-dd'),
          appointmentTime: format(appointment!, 'HH:mm'),
          workerId: lead.workerId ?? '',
          status: lead.status,
          note: '',
          attachments: leadPhotos(lead),
        }
      : { ...empty, status: 'scheduled' as LeadStatus }
  })
  const linkedUsers = new Set(state.workers.map((worker) => worker.userId).filter(Boolean))

  function onSubmit(e: FormEvent) {
    e.preventDefault()
    const payload = {
      ...form,
      workerId: form.workerId || undefined,
      locationUrl: form.locationUrl.trim() || undefined,
      attachments: form.attachments,
      photoDataUrl: form.attachments[0],
    }
    const appointmentAt = `${form.appointmentDate}T${form.appointmentTime}`
    if (lead) updateLead(lead.id, { ...payload, appointmentAt, status: form.status, note: form.note })
    else createLead({ ...payload, appointmentAt, note: form.note })
    onDone(appointmentAt)
  }

  return (
    <form className="form-grid" onSubmit={onSubmit}>
      <div>
        <label className="label">First name</label>
        <input className="field" style={{ width: '100%' }} required value={form.firstName} onChange={(e) => setForm({ ...form, firstName: e.target.value })} />
      </div>
      <div>
        <label className="label">Last name</label>
        <input className="field" style={{ width: '100%' }} required value={form.lastName} onChange={(e) => setForm({ ...form, lastName: e.target.value })} />
      </div>
      <div>
        <label className="label">Phone</label>
        <input className="field" style={{ width: '100%' }} required value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
      </div>
      <div className="full">
        <label className="label">Street</label>
        <input className="field" style={{ width: '100%' }} required value={form.street} onChange={(e) => setForm({ ...form, street: e.target.value })} />
      </div>
      <div>
        <label className="label">City</label>
        <input className="field" style={{ width: '100%' }} required value={form.city} onChange={(e) => setForm({ ...form, city: e.target.value })} />
      </div>
      <div>
        <label className="label">Area</label>
        <input className="field" style={{ width: '100%' }} required value={form.area} onChange={(e) => setForm({ ...form, area: e.target.value })} />
      </div>
      <div className="full">
        <label className="label">Location link</label>
        <input
          className="field"
          style={{ width: '100%' }}
          type="url"
          placeholder="https://maps.google.com/..."
          value={form.locationUrl}
          onChange={(e) => setForm({ ...form, locationUrl: e.target.value })}
        />
      </div>
      <div>
        <label className="label">Visit type</label>
        <select className="select" style={{ width: '100%' }} value={form.service} onChange={(e) => setForm({ ...form, service: e.target.value as ServiceKind })}>
          <option value="battery_change">Battery change</option>
          <option value="service">Service visit</option>
          <option value="inspection">Inspection</option>
        </select>
      </div>
      <div>
        <label className="label">Date</label>
        <input className="field" style={{ width: '100%' }} type="date" required value={form.appointmentDate} onChange={(e) => setForm({ ...form, appointmentDate: e.target.value })} />
      </div>
      <div>
        <label className="label">Time</label>
        <select className="select" style={{ width: '100%' }} required value={form.appointmentTime} onChange={(e) => setForm({ ...form, appointmentTime: e.target.value })}>
          <option value="">Choose a time</option>
          {halfHours.map((slot) => (
            <option key={slot.value} value={slot.value}>{slot.label}</option>
          ))}
        </select>
      </div>
      {lead && (
        <div>
          <label className="label">Status</label>
          <select className="select" style={{ width: '100%' }} value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value as LeadStatus })}>
            <option value="scheduled">Scheduled</option>
            <option value="on_site">On site</option>
            <option value="done">Done</option>
            <option value="cancelled">Cancelled</option>
          </select>
        </div>
      )}
      <div className="full">
        <label className="label">Team member</label>
        <select className="select" style={{ width: '100%' }} value={form.workerId} onChange={(e) => setForm({ ...form, workerId: e.target.value })}>
          <option value="">Unassigned</option>
          {state.workers.filter((worker) => worker.active).map((worker) => (
            <option key={worker.id} value={worker.id}>{worker.name} · {worker.team}</option>
          ))}
          {state.users
            .filter((user) => user.active && user.role !== 'admin' && !linkedUsers.has(user.id))
            .map((user) => (
              <option key={user.id} value={`user:${user.id}`}>{user.name} · login</option>
            ))}
        </select>
      </div>
      <div className="full">
        <label className="label">{lead ? 'Add a note' : 'Note for the team'}</label>
        <textarea className="textarea" value={form.note} onChange={(e) => setForm({ ...form, note: e.target.value })} placeholder="What the client needs, access notes, battery size..." />
      </div>
      {lead && lead.notes.length > 0 && (
        <div className="full">
          <h4 style={{ margin: '0 0 8px' }}>Notes</h4>
          {lead.notes.map((entry) => (
            <div key={entry.id} style={{ marginBottom: 8 }}>
              <div>{entry.text}</div>
              <div className="muted" style={{ fontSize: '0.75rem' }}>
                {state.users.find((user) => user.id === entry.userId)?.name} · {new Date(entry.createdAt).toLocaleString()}
              </div>
            </div>
          ))}
        </div>
      )}
      <div className="full">
        <label className="btn btn-ghost btn-sm">
          Add attachments
          <input
            type="file"
            accept="image/*"
            multiple
            hidden
            onChange={(e) => {
              const files = [...(e.target.files ?? [])]
              e.target.value = ''
              if (!files.length) return
              Promise.all(
                files.map(
                  (file) =>
                    new Promise<string>((resolve) => {
                      const reader = new FileReader()
                      reader.onload = () => resolve(String(reader.result))
                      reader.readAsDataURL(file)
                    }),
                ),
              ).then((urls) => setForm((current) => ({ ...current, attachments: [...current.attachments, ...urls] })))
            }}
          />
        </label>
        {form.attachments.length > 0 && (
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12, marginTop: 8 }}>
            {form.attachments.map((src, index) => (
              <div key={`${index}-${src.slice(0, 32)}`}>
                <img src={src} alt="" style={{ display: 'block', width: 120, height: 90, objectFit: 'cover', borderRadius: 8 }} />
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  style={{ marginTop: 8 }}
                  onClick={() => setForm({ ...form, attachments: form.attachments.filter((_, item) => item !== index) })}
                >
                  Remove
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
      <div className="full" style={{ display: 'flex', justifyContent: 'flex-end' }}>
        <button className="btn btn-primary" type="submit">{lead ? 'Save changes' : 'Save lead'}</button>
      </div>
    </form>
  )
}

export function serviceLabel(service: ServiceKind) {
  if (service === 'battery_change') return 'Battery change'
  if (service === 'service') return 'Service visit'
  return 'Inspection'
}

export function LeadPreview({ leadId }: { leadId: string }) {
  const { state } = useApp()
  const lead = state.leads.find((item) => item.id === leadId)
  if (!lead) return null
  const worker = state.workers.find((item) => item.id === lead.workerId)
  const task = state.tasks.find((item) => item.id === lead.taskId)
  const rows: [string, string][] = [
    ['First name', lead.firstName],
    ['Last name', lead.lastName],
    ['Phone', lead.phone],
    ['Street', lead.street],
    ['City', lead.city],
    ['Area', lead.area],
    ['Visit', serviceLabel(lead.service)],
    ['Appointment', new Date(lead.appointmentAt).toLocaleString()],
    ['Team', worker ? `${worker.name} · ${worker.team}` : 'Unassigned'],
    ['Status', lead.status.replace('_', ' ')],
    ['Linked task', task?.title || '—'],
    ['Added', new Date(lead.createdAt).toLocaleString()],
  ]
  return (
    <div className="stack">
      {rows.map(([label, value]) => (
        <div key={label} style={{ display: 'grid', gridTemplateColumns: '140px 1fr', gap: 8 }}>
          <span className="muted">{label}</span>
          <strong>{value}</strong>
        </div>
      ))}
      {lead.locationUrl && (
        <div style={{ display: 'grid', gridTemplateColumns: '140px 1fr', gap: 8 }}>
          <span className="muted">Location</span>
          <a href={lead.locationUrl} target="_blank" rel="noreferrer">{lead.locationUrl}</a>
        </div>
      )}
      {leadPhotos(lead).length > 0 && (
        <div>
          <span className="muted">Attachments</span>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginTop: 8 }}>
            {leadPhotos(lead).map((src, index) => (
              <img key={index} src={src} alt="" style={{ width: 140, height: 100, objectFit: 'cover', borderRadius: 12 }} />
            ))}
          </div>
        </div>
      )}
      <div>
        <h4 style={{ margin: '0 0 8px' }}>Notes</h4>
        {lead.notes.length === 0 && <div className="muted">No notes yet.</div>}
        {lead.notes.map((entry) => (
          <div key={entry.id} style={{ marginBottom: 8 }}>
            <div>{entry.text}</div>
            <div className="muted" style={{ fontSize: '0.75rem' }}>
              {state.users.find((user) => user.id === entry.userId)?.name} · {new Date(entry.createdAt).toLocaleString()}
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}
