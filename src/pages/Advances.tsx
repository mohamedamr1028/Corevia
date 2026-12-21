import { useState } from 'react'
import { translate } from '../i18n'
import { useApp } from '../store/AppContext'
import { formatEGP } from '../lib/utils'
import type { SalaryAdvance } from '../types'

function advanceState(item: SalaryAdvance, t: (key: string) => string) {
  if (item.payrollRunId) return { label: t('avDeducted'), tone: 'ok' }
  if (item.status === 'pending') return { label: t('avWaiting'), tone: 'warn' }
  if (item.status === 'rejected') return { label: t('avRejected'), tone: 'danger' }
  return { label: t('avApproved'), tone: 'info' }
}

export function Advances() {
  const { state, currentUser, capability, requestAdvance, decideAdvance, removeAdvance, giveAdvance, language } = useApp()
  const t = (key: string) => translate(language, key)
  const today = new Date().toISOString().slice(0, 10)
  const isAdmin = capability === 'admin'
  const seesAll = isAdmin || capability === 'supervisor'
  const own = state.workers.find((worker) => worker.userId === currentUser?.id)
  const currency = state.settings.currency
  const [ask, setAsk] = useState({ amount: 0, note: '' })
  const [give, setGive] = useState({ workerId: '', amount: 0, date: today })
  const [error, setError] = useState('')

  const workerName = (id: string) => state.workers.find((worker) => worker.id === id)?.name ?? '—'
  // Waiting requests first, then the newest.
  const visible = state.advances
    .filter((item) => seesAll || item.workerId === own?.id)
    .sort((a, b) => Number(b.status === 'pending') - Number(a.status === 'pending') || b.createdAt.localeCompare(a.createdAt))

  return (
    <div className="stack">
      {own && capability !== 'viewer' && (
        <section className="panel panel-pad">
          <h2 style={{ marginTop: 0 }}>{t('avNew')}</h2>
          <p className="muted">{t('avIntro')}</p>
          <form
            className="toolbar"
            onSubmit={(e) => {
              e.preventDefault()
              const message = requestAdvance(ask.amount, ask.note)
              setError(message ? t(message) : '')
              if (!message) setAsk({ amount: 0, note: '' })
            }}
          >
            <input className="field" type="number" min={1} step="any" required placeholder={t('colAmount')} value={ask.amount || ''} onChange={(e) => setAsk({ ...ask, amount: Number(e.target.value) })} />
            <input className="field" placeholder={t('avReason')} style={{ flex: 1, minWidth: 220 }} value={ask.note} onChange={(e) => setAsk({ ...ask, note: e.target.value })} />
            <button className="btn btn-primary" type="submit">{t('avSend')}</button>
          </form>
          {error && <p className="alert-banner">{error}</p>}
        </section>
      )}
      {!seesAll && !own && <p className="alert-banner">{t('prNotLinked')}</p>}

      {seesAll && (
        <details className="panel panel-pad">
          <summary style={{ cursor: 'pointer', fontWeight: 700 }}>{t('pyAdvanceTitle')}</summary>
          <form
            className="toolbar"
            style={{ marginTop: 12 }}
            onSubmit={(e) => {
              e.preventDefault()
              giveAdvance(give.workerId, give.amount, give.date, '')
              setGive({ ...give, amount: 0 })
            }}
          >
            <select className="select" required value={give.workerId} onChange={(e) => setGive({ ...give, workerId: e.target.value })}>
              <option value="">{t('colWorker')}</option>
              {state.workers.filter((worker) => worker.active).map((worker) => (
                <option key={worker.id} value={worker.id}>{worker.name}</option>
              ))}
            </select>
            <input className="field" type="number" min={1} required placeholder={t('colAmount')} value={give.amount || ''} onChange={(e) => setGive({ ...give, amount: Number(e.target.value) })} />
            <input className="field" type="date" required value={give.date} onChange={(e) => setGive({ ...give, date: e.target.value })} />
            <button className="btn btn-primary" type="submit">{t('prGiveAdvance')}</button>
          </form>
          <p className="muted">{t('pyAdvanceNote')}</p>
        </details>
      )}

      <section className="panel panel-pad">
        <h2 style={{ marginTop: 0 }}>{seesAll ? t('avAll') : t('avMine')}</h2>
        <div className="table-wrap">
          <table className="data">
            <thead>
              <tr>
                <th>{t('colDate')}</th>
                {seesAll && <th>{t('colWorker')}</th>}
                <th>{t('colAmount')}</th>
                <th>{t('avReason')}</th>
                <th>{t('colStatus')}</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {visible.map((item) => {
                const info = advanceState(item, t)
                return (
                  <tr key={item.id}>
                    <td>{item.date}</td>
                    {seesAll && <td style={{ fontWeight: 700 }}>{workerName(item.workerId)}</td>}
                    <td>{formatEGP(item.amount, currency)}</td>
                    <td>{item.note || '—'}</td>
                    <td><span className={`badge ${info.tone}`}>{info.label}</span></td>
                    <td>
                      {item.status === 'pending' && (
                        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', justifyContent: 'flex-end' }}>
                          {(isAdmin || (seesAll && item.workerId !== own?.id)) && (
                            <>
                              <button type="button" className="btn btn-primary btn-sm" onClick={() => decideAdvance(item.id, 'approved')}>{t('approve')}</button>
                              <button type="button" className="btn btn-ghost btn-sm" onClick={() => decideAdvance(item.id, 'rejected')}>{t('reject')}</button>
                            </>
                          )}
                          {item.workerId === own?.id && (
                            <button type="button" className="btn btn-danger btn-sm" onClick={() => removeAdvance(item.id)}>{t('avCancel')}</button>
                          )}
                        </div>
                      )}
                    </td>
                  </tr>
                )
              })}
              {!visible.length && (
                <tr>
                  <td colSpan={seesAll ? 6 : 5} className="empty">{t('avNone')}</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  )
}
