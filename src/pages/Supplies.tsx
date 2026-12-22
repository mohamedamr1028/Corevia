import { useState } from 'react'
import { format } from 'date-fns'
import { translate } from '../i18n'
import { useApp } from '../store/AppContext'

export function Supplies() {
  const { state, currentUser, capability, decideSupply, requestSupply, removeSupply, language } = useApp()
  const t = (key: string) => translate(language, key)
  const isAdmin = capability === 'admin'
  const isSupervisor = capability === 'supervisor'
  const [assignees, setAssignees] = useState<Record<string, string>>({})
  const [error, setError] = useState('')
  const [form, setForm] = useState({ name: '', quantity: '', note: '' })
  const people = state.workers.filter((worker) => worker.active)
  const requests = [...state.supplyRequests].sort((a, b) => b.reportedAt.localeCompare(a.reportedAt))

  const count = (status: string) => requests.filter((request) => request.status === status).length

  return (
    <div className="stack">
      <div className="grid-stats">
        <div className="stat-card warn">
          <div className="label">{t('avWaiting')}</div>
          <div className="value">{count('pending')}</div>
        </div>
        <div className="stat-card ok">
          <div className="label">{t('avApproved')}</div>
          <div className="value">{count('approved')}</div>
        </div>
        <div className="stat-card">
          <div className="label">{t('avRejected')}</div>
          <div className="value">{count('rejected')}</div>
        </div>
        <div className="stat-card accent">
          <div className="label">{t('spStatTotal')}</div>
          <div className="value">{requests.length}</div>
        </div>
      </div>

      {capability !== 'viewer' && (
        <section className="panel panel-pad">
          <h2 style={{ marginTop: 0 }}>{t('spNew')}</h2>
          <p className="muted">{t('spIntro')}</p>
          <form
            className="toolbar"
            onSubmit={(e) => {
              e.preventDefault()
              const message = requestSupply(form)
              setError(message ? t(message) : '')
              if (!message) setForm({ name: '', quantity: '', note: '' })
            }}
          >
            <input className="field" required placeholder={t('supplyName')} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
            <input className="field" placeholder={t('supplyQty')} value={form.quantity} onChange={(e) => setForm({ ...form, quantity: e.target.value })} />
            <input className="field" placeholder={t('spNote')} style={{ flex: 1, minWidth: 200 }} value={form.note} onChange={(e) => setForm({ ...form, note: e.target.value })} />
            <button className="btn btn-primary" type="submit">{t('spSend')}</button>
          </form>
          {error && <p className="alert-banner">{error}</p>}
        </section>
      )}

      <section className="panel">
        <div className="table-wrap">
          <table className="data">
            <thead>
              <tr>
                <th>{t('spItem')}</th>
                <th>{t('supplyQty')}</th>
                <th>{t('spFrom')}</th>
                <th>{t('spBy')}</th>
                <th>{t('spWhen')}</th>
                <th>{t('colStatus')}</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {requests.map((request) => {
                const reporter = state.users.find((user) => user.id === request.reportedBy)?.name ?? '—'
                const assignee = state.workers.find((worker) => worker.id === request.assigneeId)?.name
                return (
                  <tr key={request.id} className={`row-${request.status === 'approved' ? 'ok' : request.status === 'rejected' ? 'neutral' : 'warn'}`}>
                    <td style={{ fontWeight: 700 }}>
                      {request.name}
                      {request.note && <div className="muted">{request.note}</div>}
                    </td>
                    <td>{request.quantity || '—'}</td>
                    <td>{request.taskTitle || '—'}</td>
                    <td>
                      <span className="person-cell">
                        <span className="avatar" aria-hidden="true">{reporter.trim().charAt(0).toUpperCase()}</span>
                        <span>{reporter}</span>
                      </span>
                    </td>
                    <td>{format(new Date(request.reportedAt), 'dd MMM HH:mm')}</td>
                    <td>
                      <span className={`badge ${request.status === 'approved' ? 'ok' : request.status === 'rejected' ? 'neutral' : 'warn'}`}>
                        {request.status === 'approved' ? `${t('avApproved')}${assignee ? ` · ${assignee}` : ''}` : request.status === 'rejected' ? t('avRejected') : t('avWaiting')}
                      </span>
                    </td>
                    <td>
                      {!isAdmin && request.status === 'pending' && request.reportedBy === currentUser?.id && (
                        <button type="button" className="btn btn-danger btn-sm" onClick={() => removeSupply(request.id)}>{t('avCancel')}</button>
                      )}
                      {(isAdmin || (isSupervisor && request.reportedBy !== currentUser?.id)) && request.status === 'pending' && (
                        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', justifyContent: 'flex-end' }}>
                          <select
                            className="select"
                            value={assignees[request.id] ?? ''}
                            onChange={(e) => setAssignees({ ...assignees, [request.id]: e.target.value })}
                          >
                            <option value="">{t('spAssign')}</option>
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
        {!requests.length && <div className="empty">{t('spNone')}</div>}
      </section>
      {capability === 'viewer' && error && <p className="alert-banner">{error}</p>}
    </div>
  )
}
