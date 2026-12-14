import { useState, type FormEvent } from 'react'
import { format } from 'date-fns'
import { useApp } from '../store/AppContext'
import type { Lead, LeadStatus, ServiceKind } from '../types'

const empty = {
  firstName: '',
  lastName: '',
  phone: '',
  email: '',
  street: '',
  city: '',
  area: '',
  service: 'battery_change' as ServiceKind,
  appointmentAt: '',
  workerId: '',
  note: '',
  photoDataUrl: '' as string | undefined,
}

export function LeadForm({ onDone, lead }: { onDone: (appointmentAt?: string) => void; lead?: Lead }) {
  const { state, createLead, updateLead } = useApp()
  const [form, setForm] = useState(() =>
    lead
      ? {
          firstName: lead.firstName,
          lastName: lead.lastName,
          phone: lead.phone,
          email: lead.email ?? '',
          street: lead.street,
          city: lead.city,
          area: lead.area,
          service: lead.service,
          appointmentAt: format(new Date(lead.appointmentAt), "yyyy-MM-dd'T'HH:mm"),
          workerId: lead.workerId ?? '',
          status: lead.status,
          note: '',
          photoDataUrl: lead.photoDataUrl,
        }
      : { ...empty, status: 'scheduled' as LeadStatus },
  )
  const linkedUsers = new Set(state.workers.map((worker) => worker.userId).filter(Boolean))

  function onSubmit(e: FormEvent) {
    e.preventDefault()
    const payload = {
      ...form,
      email: form.email || undefined,
      workerId: form.workerId || undefined,
      photoDataUrl: form.photoDataUrl,
    }
    if (lead) updateLead(lead.id, { ...payload, status: form.status, note: form.note })
    else createLead({ ...payload, note: form.note })
    onDone(form.appointmentAt)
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
      <div>
        <label className="label">Email</label>
        <input className="field" style={{ width: '100%' }} type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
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
      <div>
        <label className="label">Visit type</label>
        <select className="select" style={{ width: '100%' }} value={form.service} onChange={(e) => setForm({ ...form, service: e.target.value as ServiceKind })}>
          <option value="battery_change">Battery change</option>
          <option value="service">Service visit</option>
          <option value="inspection">Inspection</option>
        </select>
      </div>
      <div>
        <label className="label">Appointment</label>
        <input className="field" style={{ width: '100%' }} type="datetime-local" required value={form.appointmentAt} onChange={(e) => setForm({ ...form, appointmentAt: e.target.value })} />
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
          Attachment
          <input
            type="file"
            accept="image/*"
            hidden
            onChange={(e) => {
              const file = e.target.files?.[0]
              e.target.value = ''
              if (!file) return
              const reader = new FileReader()
              reader.onload = () => setForm({ ...form, photoDataUrl: String(reader.result) })
              reader.readAsDataURL(file)
            }}
          />
        </label>
        {form.photoDataUrl && (
          <div style={{ marginTop: 8 }}>
            <img src={form.photoDataUrl} alt="" style={{ display: 'block', maxWidth: 220, borderRadius: 8 }} />
            <button type="button" className="btn btn-ghost btn-sm" style={{ marginTop: 8 }} onClick={() => setForm({ ...form, photoDataUrl: undefined })}>
              Remove attachment
            </button>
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
    ['Email', lead.email || '—'],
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
      {lead.photoDataUrl && (
        <div>
          <span className="muted">Attachment</span>
          <img src={lead.photoDataUrl} alt="" style={{ display: 'block', marginTop: 8, maxWidth: '100%', borderRadius: 12 }} />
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
