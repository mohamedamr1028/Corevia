import { useState, type FormEvent } from 'react'
import { Plus } from 'lucide-react'
import { Modal } from '../components/Modal'
import { useApp } from '../store/AppContext'
import { ROLES, actsAsAdmin, roleName } from '../lib/permissions'
import { formatEGP, roleLabel } from '../lib/utils'
import { translate } from '../i18n'
import { normalizePhone } from '../lib/phone'
import type { User, Worker } from '../types'

const emptyForm = {
  name: '',
  email: '@corevia.energy',
  password: '',
  role: 'worker',
  active: true,
  department: 'Assembly',
  team: 'Line A',
  phone: '',
  monthlySalary: 0,
}

type PersonRow = {
  key: string
  name: string
  user?: User
  worker?: Worker
}

export function Workers() {
  const { state, currentUser, capability, savePerson, removePerson, language } = useApp()
  const t = (key: string) => translate(language, key)
  const isAdmin = capability === 'admin'
  const canEdit = !!currentUser && ['admin', 'supervisor'].includes(capability)
  const [open, setOpen] = useState(false)
  const [editing, setEditing] = useState<PersonRow | null>(null)
  const [error, setError] = useState('')
  const [confirmDelete, setConfirmDelete] = useState(false)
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
  const workFields = !actsAsAdmin(state.customRoles, form.role)

  function openCreate() {
    setEditing(null)
    setConfirmDelete(false)
    setError('')
    setForm(emptyForm)
    setOpen(true)
  }

  function openEdit(person: PersonRow) {
    setEditing(person)
    setConfirmDelete(false)
    setError('')
    setForm({
      name: person.name,
      email: person.user?.email ?? '',
      password: '',
      role: person.user?.role ?? 'worker',
      active: person.user?.active ?? person.worker?.active ?? true,
      department: person.worker?.department ?? 'Assembly',
      team: person.worker?.team ?? 'Line A',
      phone: person.worker?.phone ?? person.user?.phone ?? '',
      monthlySalary: person.worker?.monthlySalary ?? 0,
    })
    setOpen(true)
  }

  function onDelete() {
    if (!editing) return
    const message = removePerson({ userId: editing.user?.id, workerId: editing.worker?.id })
    if (message) {
      setConfirmDelete(false)
      setError(message)
      return
    }
    setConfirmDelete(false)
    setOpen(false)
  }

  function onSubmit(e: FormEvent) {
    e.preventDefault()
    const phone = normalizePhone(form.phone)
    if (phone === null) {
      setError(t('phoneBad'))
      return
    }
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
      phone,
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

      <div className="grid-stats">
        <div className="stat-card">
          <div className="label">People</div>
          <div className="value">{people.length}</div>
        </div>
        <div className="stat-card ok">
          <div className="label">Active</div>
          <div className="value">{people.filter((person) => person.user?.active ?? person.worker?.active ?? false).length}</div>
        </div>
        <div className="stat-card warn">
          <div className="label">Without a WhatsApp number</div>
          <div className="value">{people.filter((person) => person.worker && (person.user?.active ?? person.worker.active) && !person.worker.phone).length}</div>
        </div>
        <div className="stat-card accent">
          <div className="label">Monthly salaries</div>
          <div className="value money">
            {formatEGP(
              people.reduce((sum, person) => sum + ((person.user?.active ?? person.worker?.active) ? person.worker?.monthlySalary ?? 0 : 0), 0),
              state.settings.currency,
            )}
          </div>
        </div>
      </div>

      <section className="panel panel-flush">
        <div className="table-wrap">
          <table className="data sticky-last people-table">
            <thead>
              <tr>
                <th>Name</th>
                <th>Login</th>
                <th>Role</th>
                <th>Department · Team</th>
                <th>{t('phone')}</th>
                <th>Monthly salary</th>
                <th>Status</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {people.map((person) => {
                const active = person.user?.active ?? person.worker?.active ?? false
                const canEditRow = canEdit && (isAdmin || !actsAsAdmin(state.customRoles, person.user?.role))
                return (
                  <tr key={person.key} className={active ? 'row-ok' : 'row-neutral'}>
                    <td>
                      <span className="person-cell">
                        <span className="avatar" aria-hidden="true">{person.name.trim().charAt(0).toUpperCase()}</span>
                        <strong>{person.name}</strong>
                      </span>
                    </td>
                    <td className="cell-wrap">{person.user?.email || '—'}</td>
                    <td>{person.user ? <span className="badge info">{roleName(state.customRoles, person.user.role, language)}</span> : '—'}</td>
                    <td>{person.worker ? `${person.worker.department || '—'} · ${person.worker.team || '—'}` : '—'}</td>
                    <td dir="ltr" style={{ textAlign: 'start' }}>{person.worker?.phone || person.user?.phone || <span className="muted">—</span>}</td>
                    <td><span className="money">{person.worker ? formatEGP(person.worker.monthlySalary ?? 0, state.settings.currency) : '—'}</span></td>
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
                  <td colSpan={8} className="empty">No people yet. Add a person to give them a login and a work record.</td>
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
          {loginFields && (
            <>
              <div>
                <label className="label">Login email</label>
                <input className="field" style={{ width: '100%' }} type="email" required autoComplete="off" name="person-email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
              </div>
              <div>
                <label className="label">Password {editing ? '(leave blank to keep)' : ''}</label>
                <input className="field" style={{ width: '100%' }} type="password" required={!editing} autoComplete="new-password" name="person-password" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} />
              </div>
              <div>
                <label className="label">Role</label>
                <select className="select" style={{ width: '100%' }} value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value })}>
                  {ROLES.map((role) => (
                    <option key={role} value={role}>{roleLabel(role, language)}</option>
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
          {!workFields && (
            <div>
              <label className="label">{t('phone')}</label>
              <input className="field" style={{ width: '100%' }} type="tel" inputMode="tel" dir="ltr" autoComplete="off" placeholder="01012345678" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
              <div className="muted" style={{ fontSize: '0.8rem', marginTop: 4 }}>This number gets the WhatsApp alerts for salary advance, supply and expense requests.</div>
            </div>
          )}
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
              <div>
                <label className="label">{t('phone')}</label>
                <input className="field" style={{ width: '100%' }} type="tel" inputMode="tel" dir="ltr" autoComplete="off" placeholder="01012345678" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
                <div className="muted" style={{ fontSize: '0.8rem', marginTop: 4 }}>{t('phoneHelp')}</div>
              </div>
              <div>
                <label className="label">Monthly salary</label>
                <input className="field" style={{ width: '100%' }} type="number" min={0} value={form.monthlySalary} onChange={(e) => setForm({ ...form, monthlySalary: Number(e.target.value) })} />
              </div>
            </>
          )}
          {error && <p className="full" style={{ color: 'var(--danger, #b42318)', margin: 0 }}>{error}</p>}
          <div className="full" style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
            {isAdmin && editing && editing.user?.id !== currentUser?.id && (
              confirmDelete ? (
                <span style={{ marginInlineEnd: 'auto', display: 'inline-flex', gap: 8, alignItems: 'center' }}>
                  <span style={{ color: 'var(--danger, #b42318)', fontWeight: 600 }}>Delete {editing.name} for good?</span>
                  <button type="button" className="btn btn-danger btn-sm" onClick={onDelete}>Yes, delete</button>
                  <button type="button" className="btn btn-ghost btn-sm" onClick={() => setConfirmDelete(false)}>No</button>
                </span>
              ) : (
                <button type="button" className="btn btn-ghost" style={{ marginInlineEnd: 'auto', color: 'var(--danger, #b42318)' }} onClick={() => setConfirmDelete(true)}>
                  Delete
                </button>
              )
            )}
            <button type="button" className="btn btn-ghost" onClick={() => setOpen(false)}>Cancel</button>
            <button className="btn btn-primary" type="submit">Save</button>
          </div>
        </form>
      </Modal>
    </div>
  )
}
