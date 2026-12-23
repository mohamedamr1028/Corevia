import { useState } from 'react'
import { translate } from '../i18n'
import { useApp } from '../store/AppContext'
import { onPayroll } from '../lib/permissions'
import { formatEGP } from '../lib/utils'

export function Bonuses() {
  const { state, capability, addPayAdjustment, removePayAdjustment, language } = useApp()
  const t = (key: string) => translate(language, key)
  const today = new Date().toISOString().slice(0, 10)
  const currency = state.settings.currency
  const [form, setForm] = useState({ workerId: '', kind: 'bonus' as 'bonus' | 'penalty', amount: 0, date: today, reason: '' })

  if (capability !== 'admin') return <div className="empty">{t('bpOnlyAdmin')}</div>

  const workerName = (id: string) => state.workers.find((worker) => worker.id === id)?.name ?? '—'
  const entries = [...state.payAdjustments].sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt))

  return (
    <div className="stack">
      <section className="panel panel-pad">
        <h2 style={{ marginTop: 0 }}>{t('bpNew')}</h2>
        <p className="muted">{t('bpIntro')}</p>
        <form
          className="toolbar"
          onSubmit={(e) => {
            e.preventDefault()
            addPayAdjustment(form)
            setForm({ ...form, amount: 0, reason: '' })
          }}
        >
          <select className="select" required value={form.workerId} onChange={(e) => setForm({ ...form, workerId: e.target.value })}>
            <option value="">{t('colWorker')}</option>
            {state.workers.filter((worker) => worker.active && onPayroll(state.customRoles, state.users, worker)).map((worker) => (
              <option key={worker.id} value={worker.id}>{worker.name}</option>
            ))}
          </select>
          <select className="select" value={form.kind} onChange={(e) => setForm({ ...form, kind: e.target.value as 'bonus' | 'penalty' })}>
            <option value="bonus">{t('bpBonus')}</option>
            <option value="penalty">{t('bpPenalty')}</option>
          </select>
          <input className="field" type="number" min={1} step="any" required placeholder={t('colAmount')} value={form.amount || ''} onChange={(e) => setForm({ ...form, amount: Number(e.target.value) })} />
          <input className="field" type="date" required max={today} value={form.date} onChange={(e) => setForm({ ...form, date: e.target.value })} />
          <input className="field" required pattern=".*\S.*" placeholder={t('bpReason')} style={{ flex: 1, minWidth: 220 }} value={form.reason} onChange={(e) => setForm({ ...form, reason: e.target.value })} />
          <button className="btn btn-primary" type="submit">{t('bpAdd')}</button>
        </form>
      </section>

      <section className="panel panel-pad">
        <div className="table-wrap">
          <table className="data">
            <thead>
              <tr>
                <th>{t('colDate')}</th>
                <th>{t('colWorker')}</th>
                <th>{t('bpType')}</th>
                <th>{t('colAmount')}</th>
                <th>{t('bpReason')}</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {entries.map((item) => (
                <tr key={item.id}>
                  <td>{item.date}</td>
                  <td style={{ fontWeight: 700 }}>{workerName(item.workerId)}</td>
                  <td><span className={`badge ${item.kind === 'bonus' ? 'ok' : 'danger'}`}>{item.kind === 'bonus' ? t('bpBonus') : t('bpPenalty')}</span></td>
                  <td>{formatEGP(item.amount, currency)}</td>
                  <td>{item.reason}</td>
                  <td style={{ textAlign: 'end' }}>
                    {item.payrollRunId ? (
                      <span className="muted">{t('bpInPayroll')}</span>
                    ) : (
                      <button
                        type="button"
                        className="btn btn-danger btn-sm"
                        onClick={() => {
                          if (window.confirm(t('bpConfirmRemove'))) removePayAdjustment(item.id)
                        }}
                      >
                        {t('remove')}
                      </button>
                    )}
                  </td>
                </tr>
              ))}
              {!entries.length && (
                <tr>
                  <td colSpan={6} className="empty">{t('bpNone')}</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  )
}
