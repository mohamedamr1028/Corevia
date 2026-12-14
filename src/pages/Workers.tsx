import { useState, type FormEvent } from 'react'
import { Plus } from 'lucide-react'
import { Modal } from '../components/Modal'
import { useApp } from '../store/AppContext'
import { ROLES, roleName } from '../lib/permissions'
import { formatEGP, roleLabel } from '../lib/utils'
import type { User, Worker } from '../types'

const emptyForm = {
  name: '',
  email: '',
  password: '',
  role: 'worker',
  active: true,
  phone: '',
  department: 'Assembly',
  team: 'Line A',
  skills: '',
  monthlySalary: 0,
}

type PersonRow = {
  key: string
  name: string
  user?: User
  worker?: Worker
}

export function Workers() {
  const { state, currentUser, capability, savePerson } = useApp()
  const isAdmin = capability === 'admin'
  const canEdit = !!currentUser && ['admin', 'supervisor'].includes(capability)
  const [open, setOpen] = useState(false)
  const [editing, setEditing] = useState<PersonRow | null>(null)
  const [error, setError] = useState('')
  const [form, setForm] = useState(emptyForm)

  const people: PersonRow[] = [
    ...state.users.map((user) => ({
      key: user.id,
      name: user.name,
      user,
      worker: state.workers.find((worker) => worker.userId === user.id),
    })),
    ...state.workers
      .filter((worker) => !worker.userId || !state.users.some((user) => user.id === worker.userId))
      .map((worker) => ({ key: worker.id, name: worker.name, worker })),
  ]

  const loginFields = isAdmin
  const workFields = form.role !== 'admin'

  function openCreate() {
    setEditing(null)
    setError('')
    setForm(emptyForm)
    setOpen(true)
  }

  function openEdit(person: PersonRow) {
    setEditing(person)
    setError('')
    setForm({
      name: person.name,
      email: person.user?.email ?? '',
      password: '',
      role: person.user?.role ?? 'worker',
      active: person.user?.active ?? person.worker?.active ?? true,
      phone: person.worker?.phone ?? '',
      department: person.worker?.department ?? 'Assembly',
      team: person.worker?.team ?? 'Line A',
      skills: person.worker?.skills.join(', ') ?? '',
      monthlySalary: person.worker?.monthlySalary ?? 0,
    })
    setOpen(true)
  }

  function onSubmit(e: FormEvent) {
    e.preventDefault()
    const message = savePerson({
      userId: editing?.user?.id,
      workerId: editing?.worker?.id,
      name: form.name,
      email: form.email,
      password: form.password,
      role: form.role,
      active: form.active,
      department: form.department,
      team: form.team,
      phone: form.phone,
      skills: form.skills.split(',').map((item) => item.trim()).filter(Boolean),
      monthlySalary: form.monthlySalary,
    })
    if (message) {
      setError(message)
      return
    }
    setOpen(false)
  }

  return (
    <div className="stack">
      <div className="toolbar">
        <p className="muted" style={{ margin: 0 }}>
          Add a person once. They can sign in, and you can assign them a task or a visit from the same record.
        </p>
        {isAdmin && (
          <button className="btn btn-primary" style={{ marginLeft: 'auto' }} onClick={openCreate}>
            <Plus size={16} /> Add person
          </button>
        )}
      </div>

      <section className="panel">
        <div className="table-wrap">
          <table className="data">
            <thead>
              <tr>
                <th>Name</th>
                <th>Login</th>
                <th>Role</th>
                <th>Department</th>
                <th>Team</th>
                <th>Phone</th>
                <th>Monthly salary</th>
                <th>Status</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {people.map((person) => {
                const active = person.user?.active ?? person.worker?.active ?? false
                const canEditRow = canEdit && (isAdmin || person.user?.role !== 'admin')
                return (
                  <tr key={person.key}>
                    <td style={{ fontWeight: 700 }}>{person.name}</td>
                    <td>{person.user?.email || '—'}</td>
                    <td>{person.user ? roleName(state.customRoles, person.user.role) : '—'}</td>
                    <td>{person.worker?.department || '—'}</td>
                    <td>{person.worker?.team || '—'}</td>
                    <td>{person.worker?.phone || '—'}</td>
                    <td>{person.worker ? formatEGP(person.worker.monthlySalary ?? 0, state.settings.currency) : '—'}</td>
                    <td>
                      <span className={`badge ${active ? 'ok' : 'neutral'}`}>
                        {active ? 'Active' : 'Inactive'}
                      </span>
                    </td>
                    <td>
                      {canEditRow && (
                        <button className="btn btn-ghost btn-sm" onClick={() => openEdit(person)}>
                          Edit
                        </button>
                      )}
                    </td>
                  </tr>
                )
              })}
              {!people.length && (
                <tr>
                  <td colSpan={9} className="empty">No people yet. Add a person to give them a login and a work record.</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>

      <Modal open={open} title={editing ? 'Edit person' : 'Add person'} onClose={() => setOpen(false)}>
        <form className="form-grid" onSubmit={onSubmit}>
          <div>
            <label className="label">Name</label>
            <input className="field" style={{ width: '100%' }} required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
          </div>
          <div>
            <label className="label">Phone</label>
            <input className="field" style={{ width: '100%' }} value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} disabled={!workFields} />
          </div>
          {loginFields && (
            <>
              <div>
                <label className="label">Login email</label>
                <input className="field" style={{ width: '100%' }} type="email" required value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
              </div>
              <div>
                <label className="label">Password {editing ? '(leave blank to keep)' : ''}</label>
                <input className="field" style={{ width: '100%' }} type="password" required={!editing} value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} />
              </div>
              <div>
                <label className="label">Role</label>
                <select className="select" style={{ width: '100%' }} value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value })}>
                  {ROLES.map((role) => (
                    <option key={role} value={role}>{roleLabel(role)}</option>
                  ))}
                  {state.customRoles.map((role) => (
                    <option key={role.id} value={role.id}>{role.name}</option>
                  ))}
                </select>
              </div>
            </>
          )}
          {!loginFields && (
            <div>
              <label className="label">Login</label>
              <input className="field" style={{ width: '100%' }} value={form.email || 'No login'} disabled />
            </div>
          )}
          <div>
            <label className="label">Status</label>
            <select className="select" style={{ width: '100%' }} value={form.active ? 'yes' : 'no'} onChange={(e) => setForm({ ...form, active: e.target.value === 'yes' })}>
              <option value="yes">Active</option>
              <option value="no">Inactive</option>
            </select>
          </div>
          {workFields && (
            <>
              <div>
                <label className="label">Department</label>
                <input className="field" style={{ width: '100%' }} required value={form.department} onChange={(e) => setForm({ ...form, department: e.target.value })} />
              </div>
              <div>
                <label className="label">Team</label>
                <input className="field" style={{ width: '100%' }} required value={form.team} onChange={(e) => setForm({ ...form, team: e.target.value })} />
              </div>
              <div className="full">
                <label className="label">Skills (comma separated)</label>
                <input className="field" style={{ width: '100%' }} value={form.skills} onChange={(e) => setForm({ ...form, skills: e.target.value })} />
              </div>
              <div>
                <label className="label">Monthly salary</label>
                <input className="field" style={{ width: '100%' }} type="number" min={0} value={form.monthlySalary} onChange={(e) => setForm({ ...form, monthlySalary: Number(e.target.value) })} />
              </div>
            </>
          )}
          {error && <p className="full" style={{ color: 'var(--danger, #b42318)', margin: 0 }}>{error}</p>}
          <div className="full" style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
            <button type="button" className="btn btn-ghost" onClick={() => setOpen(false)}>Cancel</button>
            <button className="btn btn-primary" type="submit">Save</button>
          </div>
        </form>
      </Modal>
    </div>
  )
}
