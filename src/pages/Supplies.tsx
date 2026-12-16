import { useState } from 'react'
import { format } from 'date-fns'
import { translate } from '../i18n'
import { useApp } from '../store/AppContext'

export function Supplies() {
  const { state, capability, decideSupply, language } = useApp()
  const t = (key: string) => translate(language, key)
  const isAdmin = capability === 'admin'
  const [assignees, setAssignees] = useState<Record<string, string>>({})
  const [error, setError] = useState('')
  const people = state.workers.filter((worker) => worker.active)
  const requests = [...state.supplyRequests].sort((a, b) => b.reportedAt.localeCompare(a.reportedAt))

  return (
    <div className="stack">
      <section className="panel">
        <div className="table-wrap">
          <table className="data">
            <thead>
              <tr>
                <th>Missing</th>
                <th>Quantity</th>
                <th>From task</th>
                <th>Reported by</th>
                <th>When</th>
                <th>Status</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {requests.map((request) => {
                const reporter = state.users.find((user) => user.id === request.reportedBy)?.name ?? '—'
                const assignee = state.workers.find((worker) => worker.id === request.assigneeId)?.name
                return (
                  <tr key={request.id}>
                    <td style={{ fontWeight: 700 }}>{request.name}</td>
                    <td>{request.quantity || '—'}</td>
                    <td>{request.taskTitle}</td>
                    <td>{reporter}</td>
                    <td>{format(new Date(request.reportedAt), 'dd MMM HH:mm')}</td>
                    <td>
                      <span className={`badge ${request.status === 'approved' ? 'ok' : request.status === 'rejected' ? 'neutral' : ''}`}>
                        {request.status === 'approved' ? `Approved${assignee ? ` · ${assignee}` : ''}` : request.status === 'rejected' ? 'Rejected' : 'Waiting'}
                      </span>
                    </td>
                    <td>
                      {isAdmin && request.status === 'pending' && (
                        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', justifyContent: 'flex-end' }}>
                          <select
                            className="select"
                            value={assignees[request.id] ?? ''}
                            onChange={(e) => setAssignees({ ...assignees, [request.id]: e.target.value })}
                          >
                            <option value="">Assign to</option>
                            {people.map((worker) => (
                              <option key={worker.id} value={worker.id}>{worker.name}</option>
                            ))}
                          </select>
                          <button
                            type="button"
                            className="btn btn-primary btn-sm"
                            onClick={() => {
                              const message = decideSupply(request.id, 'approved', assignees[request.id])
                              setError(message ?? '')
                            }}
                          >
                            {t('approve')}
                          </button>
                          <button
                            type="button"
                            className="btn btn-ghost btn-sm"
                            onClick={() => {
                              const message = decideSupply(request.id, 'rejected')
                              setError(message ?? '')
                            }}
                          >
                            {t('reject')}
                          </button>
                        </div>
                      )}
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
        {!requests.length && <div className="empty">No missing supplies yet.</div>}
      </section>
      {error && <p className="alert-banner">{error}</p>}
    </div>
  )
}
