import { useState } from 'react'
import { translate } from '../i18n'
import { useApp } from '../store/AppContext'
import { formatEGP } from '../lib/utils'
import type { WorkerExpense } from '../types'

type Filter = 'all' | 'pending' | 'approved' | 'rejected' | 'paid'

function expenseState(item: WorkerExpense, t: (key: string) => string) {
  if (item.paidAt) return { label: t('exPaid'), tone: 'ok' }
  if (item.payrollRunId) return { label: item.status === 'approved' ? t('exPaidPayroll') : t('exRejectedClosed'), tone: item.status === 'approved' ? 'ok' : 'neutral' }
  if (item.status === 'approved') return { label: t('exApprovedPays'), tone: 'info' }
  if (item.status === 'rejected') return { label: t('exRejected'), tone: 'danger' }
  return { label: t('exWaiting'), tone: 'warn' }
}

export function Expenses() {
  const { state, currentUser, capability, addExpense, decideExpense, payExpense, removeExpense, language } = useApp()
  const t = (key: string) => translate(language, key)
  const today = new Date().toISOString().slice(0, 10)
  const isAdmin = capability === 'admin'
  const seesAll = isAdmin || capability === 'supervisor'
  const own = state.workers.find((worker) => worker.userId === currentUser?.id)
  const canAdd = capability !== 'viewer' && (seesAll || !!own)
  const currency = state.settings.currency
  const [form, setForm] = useState({ workerId: '', amount: 0, date: today, note: '' })
  const [filter, setFilter] = useState<Filter>('all')
  const [workerFilter, setWorkerFilter] = useState('')
  const [error, setError] = useState('')

  const workerName = (id: string) => state.workers.find((worker) => worker.id === id)?.name ?? '—'
  const visible = state.expenses
    .filter((item) => seesAll || item.workerId === own?.id)
    .filter((item) => !workerFilter || item.workerId === workerFilter)
    .filter((item) => {
      if (filter === 'all') return true
      if (filter === 'paid') return !!item.paidAt || (!!item.payrollRunId && item.status === 'approved')
      return item.status === filter && !item.paidAt
    })
    .sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt))

  const scope = state.expenses.filter((item) => (seesAll || item.workerId === own?.id) && (!workerFilter || item.workerId === workerFilter))
  const sumOf = (list: WorkerExpense[]) => list.reduce((total, item) => total + item.amount, 0)
  const isPaid = (item: WorkerExpense) => !!item.paidAt || (!!item.payrollRunId && item.status === 'approved')
  const open = scope.filter((item) => !item.paidAt && !item.payrollRunId)
  const waiting = open.filter((item) => item.status === 'pending')
  const approvedOpen = open.filter((item) => item.status === 'approved')
  const paidItems = scope.filter(isPaid)
  const stats = {
    waiting: sumOf(waiting),
    owed: sumOf(approvedOpen),
    paid: sumOf(paidItems),
  }
  const grand = stats.waiting + stats.owed + stats.paid

  // The total follows both filters. Rejected requests are not money owed, so "All" leaves them out.
  const total = visible.filter((item) => filter === 'rejected' || item.status !== 'rejected').reduce((sum, item) => sum + item.amount, 0)

  return (
    <div className="stack">
      <p className="muted">{t('exIntro')}</p>

      <div className="grid-stats">
        <div className="stat-card warn">
          <div className="label">{t('exStatWaiting')}</div>
          <div className="value money">{formatEGP(stats.waiting, currency)}</div>
          <div className="sub">{waiting.length} {t('exRequests')}</div>
        </div>
        <div className="stat-card info">
          <div className="label">{t('exStatApproved')}</div>
          <div className="value money">{formatEGP(stats.owed, currency)}</div>
          <div className="sub">{approvedOpen.length} {t('exRequests')}</div>
        </div>
        <div className="stat-card ok">
          <div className="label">{t('exStatPaid')}</div>
          <div className="value money">{formatEGP(stats.paid, currency)}</div>
          <div className="sub">{paidItems.length} {t('exRequests')}</div>
        </div>
        <div className="stat-card accent">
          <div className="label">{t('exTotalNoRejected')}</div>
          <div className="value money">{formatEGP(grand, currency)}</div>
          <div className="sub">{waiting.length + approvedOpen.length + paidItems.length} {t('exRequests')}</div>
        </div>
      </div>

      <section className="panel panel-pad">
        <h2 style={{ marginTop: 0 }}>{t('exNew')}</h2>
        {canAdd ? (
          <form
            className="toolbar"
            onSubmit={(e) => {
              e.preventDefault()
              const message = addExpense({ workerId: form.workerId || undefined, amount: form.amount, date: form.date, note: form.note })
              setError(message ? t(message) : '')
              if (!message) setForm({ ...form, amount: 0, note: '' })
            }}
          >
            {seesAll && (
              <select className="select" required={!own} value={form.workerId} onChange={(e) => setForm({ ...form, workerId: e.target.value })}>
                <option value="">{own ? t('exMe') : t('colWorker')}</option>
                {state.workers.filter((worker) => worker.active && worker.id !== own?.id).map((worker) => (
                  <option key={worker.id} value={worker.id}>{worker.name}</option>
                ))}
              </select>
            )}
            <input className="field" type="number" min={0.01} step="any" required placeholder={t('exAmountPh')} value={form.amount || ''} onChange={(e) => setForm({ ...form, amount: Number(e.target.value) })} />
            <input className="field" type="date" required max={today} value={form.date} onChange={(e) => setForm({ ...form, date: e.target.value })} />
            <input className="field" required placeholder={t('exNotePh')} style={{ flex: 1, minWidth: 220 }} value={form.note} onChange={(e) => setForm({ ...form, note: e.target.value })} />
            <button className="btn btn-primary" type="submit">{t('exAdd')}</button>
          </form>
        ) : (
          <p className="muted">{capability === 'viewer' ? t('exViewer') : t('exNoLink')}</p>
        )}
        {error && <p className="alert-banner">{error}</p>}
      </section>

      <section className="panel panel-flush">
        <header className="panel-head">
          <h2 style={{ margin: 0 }}>{seesAll ? t('exAll') : t('exMine')}</h2>
          <span className="badge warn">{waiting.length} {t('exWaitingCount')} · <span className="money">{formatEGP(stats.waiting, currency)}</span></span>
          <span className="badge neutral">{t('exTotalNoRejected')}: <span className="money">{formatEGP(grand, currency)}</span></span>
          {seesAll && (
            <select className="select" style={{ marginLeft: 'auto' }} value={workerFilter} onChange={(e) => setWorkerFilter(e.target.value)}>
              <option value="">{t('exAllWorkers')}</option>
              {state.workers.map((worker) => (
                <option key={worker.id} value={worker.id}>{worker.name}</option>
              ))}
            </select>
          )}
          <select className="select" style={seesAll ? undefined : { marginLeft: 'auto' }} value={filter} onChange={(e) => setFilter(e.target.value as Filter)}>
            <option value="all">{t('exFAll')}</option>
            <option value="pending">{t('exFWaiting')}</option>
            <option value="approved">{t('exFApproved')}</option>
            <option value="rejected">{t('exFRejected')}</option>
            <option value="paid">{t('exFPaid')}</option>
          </select>
        </header>
        <div className="table-wrap">
          <table className="data">
            <thead>
              <tr>
                <th>{t('colDate')}</th>
                {seesAll && <th>{t('colWorker')}</th>}
                <th>{t('colAmount')}</th>
                <th>{t('exWhatFor')}</th>
                <th>{t('colStatus')}</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {visible.map((item) => {
                const info = expenseState(item, t)
                const settled = !!item.paidAt || !!item.payrollRunId
                const mine = item.workerId === own?.id
                const canDecide = isAdmin || (seesAll && !mine)
                return (
                  <tr key={item.id} className={`row-${info.tone}`}>
                    <td>{item.date}</td>
                    {seesAll && (
                      <td>
                        <span className="person-cell">
                          <span className="avatar" aria-hidden="true">{workerName(item.workerId).trim().charAt(0).toUpperCase()}</span>
                          <strong>{workerName(item.workerId)}</strong>
                        </span>
                      </td>
                    )}
                    <td><strong className="money">{formatEGP(item.amount, currency)}</strong></td>
                    <td>{item.note}</td>
                    <td>
                      <span className={`badge ${info.tone}`}>{info.label}</span>
                      {item.paidAt && <div className="muted">{new Date(item.paidAt).toLocaleDateString()}</div>}
                    </td>
                    <td>
                      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', justifyContent: 'flex-end' }}>
                        {isAdmin && !settled && item.status !== 'rejected' && (
                          <button type="button" className="btn btn-primary btn-sm" onClick={() => payExpense(item.id)}>
                            {t('exPayNow')}
                          </button>
                        )}
                        {canDecide && !settled && item.status === 'pending' && (
                          <button type="button" className="btn btn-ghost btn-sm" onClick={() => decideExpense(item.id, 'approved')}>
                            {t('approve')}
                          </button>
                        )}
                        {canDecide && !settled && (item.status === 'pending' || (isAdmin && item.status === 'approved')) && (
                          <button type="button" className="btn btn-ghost btn-sm" onClick={() => decideExpense(item.id, 'rejected')}>
                            {t('reject')}
                          </button>
                        )}
                        {isAdmin && !settled && item.status === 'rejected' && (
                          <button type="button" className="btn btn-ghost btn-sm" onClick={() => decideExpense(item.id, 'approved')}>
                            {t('exApproveInstead')}
                          </button>
                        )}
                        {!settled && (isAdmin || (mine && item.status === 'pending')) && (
                          <button
                            type="button"
                            className="btn btn-danger btn-sm"
                            onClick={() => {
                              if (window.confirm(t('exConfirmRemove'))) removeExpense(item.id)
                            }}
                          >
                            {t('remove')}
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                )
              })}
              {!visible.length && (
                <tr>
                  <td colSpan={seesAll ? 6 : 5} className="empty">{t('exNone')}</td>
                </tr>
              )}
            </tbody>
            {visible.length > 0 && (
              <tfoot>
                <tr className="total-row">
                  <td colSpan={seesAll ? 2 : 1}>{filter === 'all' ? t('exTotalNoRejected') : t('exTotal')}</td>
                  <td><span className="money">{formatEGP(total, currency)}</span></td>
                  <td colSpan={3}></td>
                </tr>
              </tfoot>
            )}
          </table>
        </div>
      </section>
    </div>
  )
}
