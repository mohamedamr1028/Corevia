import { useState } from 'react'
import { format } from 'date-fns'
import { Plus } from 'lucide-react'
import { Modal } from '../components/Modal'
import { LeadForm, LeadPreview, serviceLabel } from '../components/LeadForm'
import { canEditVisits } from '../lib/permissions'
import { useApp } from '../store/AppContext'
import type { Lead } from '../types'

export function Leads() {
  const { state, currentUser, capability } = useApp()
  const canCreate = currentUser && ['admin', 'supervisor'].includes(capability)
  const canEdit = !!currentUser && canEditVisits(capability)
  const [open, setOpen] = useState(false)
  const [selected, setSelected] = useState<Lead | null>(null)
  const live = selected ? state.leads.find((lead) => lead.id === selected.id) ?? selected : null

  return (
    <div className="stack">
      <div className="toolbar">
        <p className="muted" style={{ margin: 0 }}>Service leads for a battery change or a visit. Saving one also puts the appointment on the calendar and on the task board.</p>
        {canCreate && (
          <button className="btn btn-primary" onClick={() => setOpen(true)}><Plus size={16} /> New lead</button>
        )}
      </div>
      <section className="panel">
        <div className="table-wrap">
          <table className="data">
            <thead>
              <tr>
                <th>Customer</th>
                <th>Phone</th>
                <th>Address</th>
                <th>Visit</th>
                <th>Appointment</th>
                <th>Team</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {state.leads.map((lead) => (
                <tr key={lead.id} style={{ cursor: 'pointer' }} onClick={() => setSelected(lead)}>
                  <td style={{ fontWeight: 700 }}>{lead.firstName} {lead.lastName}</td>
                  <td>{lead.phone}</td>
                  <td>{lead.street}, {lead.city}</td>
                  <td>{serviceLabel(lead.service)}</td>
                  <td>{format(new Date(lead.appointmentAt), 'EEE d MMM, h:mm a')}</td>
                  <td>{state.workers.find((worker) => worker.id === lead.workerId)?.name ?? 'Unassigned'}</td>
                  <td>{lead.status.replace('_', ' ')}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {!state.leads.length && <div className="empty">No leads yet.</div>}
      </section>

      <Modal open={open} title="New lead" onClose={() => setOpen(false)}>
        <LeadForm onDone={() => setOpen(false)} />
      </Modal>

      <Modal open={!!live} title={live ? `${live.firstName} ${live.lastName}` : 'Lead'} onClose={() => setSelected(null)}>
        {live && canEdit && <LeadForm key={live.id} lead={live} onDone={() => setSelected(null)} />}
        {live && !canEdit && <LeadPreview leadId={live.id} />}
      </Modal>
    </div>
  )
}
