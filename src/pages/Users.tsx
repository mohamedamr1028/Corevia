import { useState, type FormEvent } from 'react'
import { Plus } from 'lucide-react'
import { Modal } from '../components/Modal'
import { useApp } from '../store/AppContext'
import { roleLabel } from '../lib/utils'
import type { Role } from '../types'

export function Users() {
  const { state, currentUser, upsertUser } = useApp()
  const isAdmin = currentUser?.role === 'admin'
  const [open, setOpen] = useState(false)
  const [editingId, setEditingId] = useState<string | undefined>()
  const [form, setForm] = useState({
    name: '',
    email: '',
    role: 'worker' as Role,
    password: '',
    active: true,
  })

  function onSubmit(e: FormEvent) {
    e.preventDefault()
    upsertUser({ ...form, id: editingId })
    setOpen(false)
  }

  return (
    <div className="stack">
      <div className="toolbar">
        <p className="muted" style={{ margin: 0 }}>
          Phase 1 roles: Admin, Supervisor, Storekeeper, Worker, Viewer
        </p>
        {isAdmin && (
          <button
            className="btn btn-primary"
            style={{ marginLeft: 'auto' }}
            onClick={() => {
              setEditingId(undefined)
              setForm({ name: '', email: '', role: 'worker', password: '', active: true })
              setOpen(true)
            }}
          >
            <Plus size={16} /> New user
          </button>
        )}
      </div>

      <section className="panel">
        <div className="table-wrap">
          <table className="data">
            <thead>
              <tr>
                <th>Name</th>
                <th>Email</th>
                <th>Role</th>
                <th>Status</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {state.users.map((u) => (
                <tr key={u.id}>
                  <td style={{ fontWeight: 700 }}>{u.name}</td>
                  <td>{u.email}</td>
                  <td>{roleLabel(u.role)}</td>
                  <td>
                    <span className={`badge ${u.active ? 'ok' : 'neutral'}`}>
                      {u.active ? 'Active' : 'Disabled'}
                    </span>
                  </td>
                  <td>
                    {isAdmin && (
                      <button
                        className="btn btn-ghost btn-sm"
                        onClick={() => {
                          setEditingId(u.id)
                          setForm({
                            name: u.name,
                            email: u.email,
                            role: u.role,
                            password: '',
                            active: u.active,
                          })
                          setOpen(true)
                        }}
                      >
                        Edit
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <Modal open={open} title={editingId ? 'Edit user' : 'Create user'} onClose={() => setOpen(false)}>
        <form className="form-grid" onSubmit={onSubmit}>
          <div>
            <label className="label">Name</label>
            <input className="field" style={{ width: '100%' }} required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
          </div>
          <div>
            <label className="label">Email</label>
            <input className="field" style={{ width: '100%' }} type="email" required value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
          </div>
          <div>
            <label className="label">Role</label>
            <select className="select" style={{ width: '100%' }} value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value as Role })}>
              <option value="admin">System Administrator</option>
              <option value="supervisor">Operations Supervisor</option>
              <option value="storekeeper">Warehouse Storekeeper</option>
              <option value="worker">Worker / Technician</option>
              <option value="viewer">Manager / Viewer</option>
            </select>
          </div>
          <div>
            <label className="label">Password {editingId ? '(leave blank to keep)' : ''}</label>
            <input className="field" style={{ width: '100%' }} type="password" required={!editingId} value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} />
          </div>
          <div>
            <label className="label">Status</label>
            <select className="select" style={{ width: '100%' }} value={form.active ? 'yes' : 'no'} onChange={(e) => setForm({ ...form, active: e.target.value === 'yes' })}>
              <option value="yes">Active</option>
              <option value="no">Disabled</option>
            </select>
          </div>
          <div className="full" style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
            <button type="button" className="btn btn-ghost" onClick={() => setOpen(false)}>Cancel</button>
            <button className="btn btn-primary" type="submit">Save user</button>
          </div>
        </form>
      </Modal>
    </div>
  )
}
