import { useState, type FormEvent } from 'react'
import { Plus } from 'lucide-react'
import { Modal } from '../components/Modal'
import { useApp } from '../store/AppContext'

export function Workers() {
  const { state, currentUser, upsertWorker } = useApp()
  const canEdit = currentUser && ['admin', 'supervisor'].includes(currentUser.role)
  const [open, setOpen] = useState(false)
  const [editingId, setEditingId] = useState<string | undefined>()
  const [form, setForm] = useState({
    name: '',
    department: 'Assembly',
    team: 'Line A',
    active: true,
    userId: '',
    phone: '',
    skills: '',
  })

  function openCreate() {
    setEditingId(undefined)
    setForm({
      name: '',
      department: 'Assembly',
      team: 'Line A',
      active: true,
      userId: '',
      phone: '',
      skills: '',
    })
    setOpen(true)
  }

  function onSubmit(e: FormEvent) {
    e.preventDefault()
    upsertWorker({
      id: editingId,
      name: form.name,
      department: form.department,
      team: form.team,
      active: form.active,
      userId: form.userId || undefined,
      phone: form.phone,
      skills: form.skills
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean),
    })
    setOpen(false)
  }

  return (
    <div className="stack">
      <div className="toolbar">
        <div className="muted">{state.workers.length} worker records</div>
        {canEdit && (
          <button className="btn btn-primary" style={{ marginLeft: 'auto' }} onClick={openCreate}>
            <Plus size={16} /> Add worker
          </button>
        )}
      </div>

      <section className="panel">
        <div className="table-wrap">
          <table className="data">
            <thead>
              <tr>
                <th>Name</th>
                <th>Department</th>
                <th>Team</th>
                <th>Phone</th>
                <th>Linked login</th>
                <th>Skills</th>
                <th>Status</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {state.workers.map((w) => {
                const linked = state.users.find((u) => u.id === w.userId)
                return (
                  <tr key={w.id}>
                    <td style={{ fontWeight: 700 }}>{w.name}</td>
                    <td>{w.department}</td>
                    <td>{w.team}</td>
                    <td>{w.phone || '—'}</td>
                    <td>{linked?.email || '—'}</td>
                    <td>
                      <div className="chips">
                        {w.skills.map((s) => (
                          <span className="chip" key={s}>
                            {s}
                          </span>
                        ))}
                      </div>
                    </td>
                    <td>
                      <span className={`badge ${w.active ? 'ok' : 'neutral'}`}>
                        {w.active ? 'Active' : 'Inactive'}
                      </span>
                    </td>
                    <td>
                      {canEdit && (
                        <button
                          className="btn btn-ghost btn-sm"
                          onClick={() => {
                            setEditingId(w.id)
                            setForm({
                              name: w.name,
                              department: w.department,
                              team: w.team,
                              active: w.active,
                              userId: w.userId || '',
                              phone: w.phone || '',
                              skills: w.skills.join(', '),
                            })
                            setOpen(true)
                          }}
                        >
                          Edit
                        </button>
                      )}
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      </section>

      <Modal open={open} title={editingId ? 'Edit worker' : 'Add worker'} onClose={() => setOpen(false)}>
        <form className="form-grid" onSubmit={onSubmit}>
          <div>
            <label className="label">Name</label>
            <input className="field" style={{ width: '100%' }} required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
          </div>
          <div>
            <label className="label">Phone</label>
            <input className="field" style={{ width: '100%' }} value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
          </div>
          <div>
            <label className="label">Department</label>
            <input className="field" style={{ width: '100%' }} required value={form.department} onChange={(e) => setForm({ ...form, department: e.target.value })} />
          </div>
          <div>
            <label className="label">Team</label>
            <input className="field" style={{ width: '100%' }} required value={form.team} onChange={(e) => setForm({ ...form, team: e.target.value })} />
          </div>
          <div>
            <label className="label">Linked login</label>
            <select className="select" style={{ width: '100%' }} value={form.userId} onChange={(e) => setForm({ ...form, userId: e.target.value })}>
              <option value="">None</option>
              {state.users.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.name} ({u.role})
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="label">Active</label>
            <select className="select" style={{ width: '100%' }} value={form.active ? 'yes' : 'no'} onChange={(e) => setForm({ ...form, active: e.target.value === 'yes' })}>
              <option value="yes">Active</option>
              <option value="no">Inactive</option>
            </select>
          </div>
          <div className="full">
            <label className="label">Skills (comma separated)</label>
            <input className="field" style={{ width: '100%' }} value={form.skills} onChange={(e) => setForm({ ...form, skills: e.target.value })} />
          </div>
          <div className="full" style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
            <button type="button" className="btn btn-ghost" onClick={() => setOpen(false)}>Cancel</button>
            <button className="btn btn-primary" type="submit">Save</button>
          </div>
        </form>
      </Modal>
    </div>
  )
}
