import { useState } from 'react'
import { format } from 'date-fns'
import { useApp } from '../store/AppContext'

export function Audit() {
  const { state } = useApp()
  const [module, setModule] = useState('all')
  const modules = Array.from(new Set(state.audit.map((a) => a.module)))
  const rows = state.audit.filter((a) => module === 'all' || a.module === module)

  return (
    <div className="stack">
      <div className="toolbar">
        <select className="select" value={module} onChange={(e) => setModule(e.target.value)}>
          <option value="all">All modules</option>
          {modules.map((m) => (
            <option key={m} value={m}>
              {m}
            </option>
          ))}
        </select>
      </div>
      <section className="panel">
        <div className="table-wrap">
          <table className="data">
            <thead>
              <tr>
                <th>When</th>
                <th>User</th>
                <th>Action</th>
                <th>Module</th>
                <th>Details</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((entry) => (
                <tr key={entry.id}>
                  <td>{format(new Date(entry.createdAt), 'dd MMM yyyy HH:mm')}</td>
                  <td>{state.users.find((u) => u.id === entry.userId)?.name ?? '—'}</td>
                  <td>
                    <span className="badge info">{entry.action}</span>
                  </td>
                  <td>{entry.module}</td>
                  <td style={{ whiteSpace: 'normal', maxWidth: 420 }}>{entry.details}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  )
}
