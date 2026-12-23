import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react'
import { useApp } from '../store/AppContext'
import { ROLES, SCREENS, pathsFor } from '../lib/permissions'
import type { Role } from '../types'

const SHORT: Record<Role, string> = {
  admin: 'Admin',
  supervisor: 'Supervisor',
  storekeeper: 'Storekeeper',
  worker: 'Worker',
  viewer: 'Viewer',
}

export function Permissions() {
  const { state, currentUser, capability, updateSettings, addRole, removeRole } = useApp()
  const roles = useMemo(
    () => [
      ...ROLES.map((id) => ({ id, name: SHORT[id], custom: false })),
      ...state.customRoles.map((role) => ({ id: role.id, name: role.name, custom: true })),
    ],
    [state.customRoles],
  )
  const [selected, setSelected] = useState('worker')
  const [access, setAccess] = useState<Record<string, string[]>>({})
  const known = useRef(state.customRoles.length)
  useEffect(() => {
    if (state.customRoles.length > known.current) {
      setSelected(state.customRoles[state.customRoles.length - 1].id)
    }
    known.current = state.customRoles.length
  }, [state.customRoles])
  const [note, setNote] = useState('')
  const [name, setName] = useState('')
  const [like, setLike] = useState<Role>('worker')

  useEffect(() => {
    setAccess((current) => {
      const next = { ...current }
      for (const role of roles) {
        if (!next[role.id]) next[role.id] = pathsFor(state.settings, role.id)
      }
      return next
    })
  }, [roles, state.settings])

  if (currentUser?.role !== 'admin' && capability !== 'admin') {
    return <div className="empty">Only an admin can change which screens each role can open.</div>
  }

  const current = roles.find((role) => role.id === selected) ?? roles[1]
  const locked = current.id === 'admin'
  const checked = access[current.id] ?? []

  function toggle(path: string) {
    if (locked) return
    setAccess((map) => {
      const list = map[current.id] ?? []
      const next = list.includes(path) ? list.filter((item) => item !== path) : [...list, path]
      return { ...map, [current.id]: next.length ? next : ['/'] }
    })
    setNote('')
  }

  function save() {
    const screenAccess = { ...(state.settings.screenAccess ?? {}) }
    for (const role of roles) {
      if (role.id === 'admin') continue
      if (access[role.id]) screenAccess[role.id] = access[role.id]
    }
    updateSettings({ screenAccess })
    setNote('Saved.')
  }

  function onAdd(e: FormEvent) {
    e.preventDefault()
    addRole(name, like)
    setName('')
    setNote(`${name.trim()} added. Choose it on the left, pick its screens, then save.`)
  }

  return (
    <div className="stack">
      <section className="card">
        <form className="toolbar" onSubmit={onAdd} style={{ margin: 0 }}>
          <input className="field" placeholder="New role name" required value={name} onChange={(e) => setName(e.target.value)} />
          <select className="select" value={like} onChange={(e) => setLike(e.target.value as Role)}>
            {ROLES.map((role) => (
              <option key={role} value={role}>Can do what {role === 'admin' ? 'an' : 'a'} {SHORT[role].toLowerCase()} can do</option>
            ))}
          </select>
          <button className="btn btn-primary" type="submit">Add role</button>
        </form>
      </section>

      <div className="split">
        <section className="panel panel-pad">
          <h2 style={{ marginTop: 0 }}>Role</h2>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {roles.map((role) => (
              <button
                key={role.id}
                type="button"
                className={`btn ${role.id === current.id ? 'btn-primary' : 'btn-ghost'}`}
                style={{ justifyContent: 'flex-start' }}
                onClick={() => setSelected(role.id)}
              >
                {role.name}
              </button>
            ))}
          </div>
        </section>

        <section className="panel panel-pad">
          <div className="section-title">
            <h2 style={{ margin: 0 }}>{current.name}</h2>
            {current.custom && (
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={() => {
                  const error = removeRole(current.id)
                  if (error) setNote(error)
                  else {
                    setSelected('worker')
                    setNote(`Removed ${current.name}.`)
                  }
                }}
              >
                Remove role
              </button>
            )}
          </div>
          {locked ? (
            <p className="muted">Admin always sees every screen.</p>
          ) : (
            <>
              <p className="muted">Turn a screen on to show it in the menu for this role.</p>
              {state.customRoles.find((role) => role.id === current.id)?.actsAs === 'admin' && (
                <p className="muted">
                  This role can approve, reject and change everything an admin can, except this Permissions screen. Turn off the screens it should not see.
                </p>
              )}
              <div className="toolbar">
                <button type="button" className="btn btn-ghost btn-sm" onClick={() => { setAccess((map) => ({ ...map, [current.id]: SCREENS.map((s) => s.path) })); setNote('') }}>Show all</button>
                <button type="button" className="btn btn-ghost btn-sm" onClick={() => { setAccess((map) => ({ ...map, [current.id]: ['/', '/tasks'] })); setNote('') }}>Tasks only</button>
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(180px, 1fr))', gap: 8 }}>
                {SCREENS.map((screen) => (
                  <label key={screen.path} style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                    <input type="checkbox" checked={checked.includes(screen.path)} onChange={() => toggle(screen.path)} />
                    {screen.label}
                  </label>
                ))}
              </div>
            </>
          )}
          <div className="toolbar" style={{ marginTop: 16 }}>
            <button className="btn btn-primary" type="button" onClick={save}>Save</button>
            {note && <span className="muted">{note}</span>}
          </div>
        </section>
      </div>
    </div>
  )
}
