import { Fragment, useState } from 'react'
import { useApp } from '../store/AppContext'
import { formatEGP, workerPayrollAdjustments } from '../lib/utils'
import type { PayrollAdjustment } from '../types'

function AdjustmentDetail({ items, currency }: { items: PayrollAdjustment[]; currency: string }) {
  if (!items.length) {
    return <p className="muted" style={{ margin: '8px 0 0' }}>No accepted or rejected bonuses or penalties in this month.</p>
  }
  return (
    <div className="table-wrap" style={{ marginTop: 8 }}>
      <table className="data">
        <thead>
          <tr>
            <th>Task</th>
            <th>Type</th>
            <th>Decision</th>
            <th>Amount</th>
            <th>In this payroll</th>
          </tr>
        </thead>
        <tbody>
          {items.map((item) => {
            const accepted = item.status === 'approved'
            return (
              <tr key={item.taskId}>
                <td style={{ fontWeight: 700 }}>{item.title}</td>
                <td>{item.kind === 'bonus' ? 'Bonus' : 'Penalty'}</td>
                <td>
                  <span className={`badge ${accepted ? 'ok' : 'danger'}`}>{accepted ? 'Accepted' : 'Rejected'}</span>
                </td>
                <td>{formatEGP(item.amount, currency)}</td>
                <td>{accepted ? 'Counted' : 'Not counted'}</td>
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}

export function Payroll() {
  const { state, currentUser, capability, markAttendance, giveAdvance, runPayroll, removePayrollRun } = useApp()
  const canMark = currentUser && ['admin', 'supervisor'].includes(capability)
  const today = new Date().toISOString().slice(0, 10)
  const [day, setDay] = useState(today)
  const [period, setPeriod] = useState(today.slice(0, 7))
  const [advance, setAdvance] = useState({ workerId: '', amount: 0, date: today })
  const workers = state.workers.filter((worker) => worker.active)
  const currency = state.settings.currency
  const salaries = workers.map((worker) => {
    const days = state.attendance.filter((mark) => mark.workerId === worker.id && mark.present && mark.day.startsWith(period)).length
    const monthly = worker.monthlySalary ?? 0
    const wage = monthly
    const adjustments = workerPayrollAdjustments(state.tasks, worker.id, period)
    const counted = adjustments.filter((item) => item.status === 'approved')
    const bonus = counted.filter((item) => item.kind === 'bonus').reduce((sum, item) => sum + item.amount, 0)
    const penalty = counted.filter((item) => item.kind === 'penalty').reduce((sum, item) => sum + item.amount, 0)
    const advance = state.advances
      .filter((item) => item.workerId === worker.id && item.date.startsWith(period))
      .reduce((sum, item) => sum + item.amount, 0)
    return { worker, days, monthly, wage, bonus, penalty, advance, adjustments, net: wage + bonus - penalty - advance }
  })

  return (
    <div className="stack">
      <p className="muted">Monthly salary, plus bonuses approved in that month, minus penalties approved in that month and salary advances given in that month.</p>
      <section className="panel panel-pad">
        <h2 style={{ marginTop: 0 }}>Salary advance</h2>
        {canMark ? (
          <form
            className="toolbar"
            onSubmit={(e) => {
              e.preventDefault()
              giveAdvance(advance.workerId, advance.amount, advance.date, '')
              setAdvance({ ...advance, amount: 0 })
            }}
          >
            <select className="select" required value={advance.workerId} onChange={(e) => setAdvance({ ...advance, workerId: e.target.value })}>
              <option value="">Worker</option>
              {workers.map((worker) => (
                <option key={worker.id} value={worker.id}>{worker.name}</option>
              ))}
            </select>
            <input className="field" type="number" min={1} required placeholder="Amount" value={advance.amount || ''} onChange={(e) => setAdvance({ ...advance, amount: Number(e.target.value) })} />
            <input className="field" type="date" required value={advance.date} onChange={(e) => setAdvance({ ...advance, date: e.target.value })} />
            <button className="btn btn-primary" type="submit">Give advance</button>
          </form>
        ) : (
          <p className="muted">Only an admin or supervisor can record an advance.</p>
        )}
        <div className="table-wrap">
          <table className="data">
            <thead>
              <tr>
                <th>Date</th>
                <th>Worker</th>
                <th>Amount</th>
                <th>Payroll</th>
              </tr>
            </thead>
            <tbody>
              {state.advances.map((item) => (
                <tr key={item.id}>
                  <td>{item.date}</td>
                  <td>{state.workers.find((worker) => worker.id === item.workerId)?.name}</td>
                  <td>{item.amount}</td>
                  <td>{item.payrollRunId ? 'Deducted' : 'Open'}</td>
                </tr>
              ))}
              {!state.advances.length && (
                <tr>
                  <td colSpan={4} className="empty">No advances yet</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>
      <section className="panel panel-pad">
        <div className="toolbar">
          <h2 style={{ margin: 0 }}>What each worker takes</h2>
          <input className="field" type="month" value={period} onChange={(e) => setPeriod(e.target.value)} />
          {capability === 'admin' && (
            <button className="btn btn-primary" onClick={() => runPayroll(period)}>Run payroll</button>
          )}
        </div>
        <p className="muted">Monthly salary for {period}, plus accepted bonuses, minus accepted penalties and advances. Rejected tasks stay listed so you can see they were not counted.</p>
        <div className="table-wrap">
          <table className="data">
            <thead>
              <tr>
                <th>Worker</th>
                <th>Monthly salary</th>
                <th>Days present</th>
                <th>Bonus</th>
                <th>Penalty</th>
                <th>Advance</th>
                <th>Will take</th>
              </tr>
            </thead>
            <tbody>
              {salaries.map((line) => (
                <Fragment key={line.worker.id}>
                  <tr>
                    <td style={{ fontWeight: 700 }}>{line.worker.name}</td>
                    <td>{formatEGP(line.monthly, currency)}</td>
                    <td>{line.days}</td>
                    <td>{formatEGP(line.bonus, currency)}</td>
                    <td>{formatEGP(line.penalty, currency)}</td>
                    <td>{formatEGP(line.advance, currency)}</td>
                    <td style={{ fontWeight: 700 }}>{formatEGP(line.net, currency)}</td>
                  </tr>
                  <tr>
                    <td colSpan={7}>
                      <strong>{line.worker.name} — where the bonus and penalty came from</strong>
                      <AdjustmentDetail items={line.adjustments} currency={currency} />
                    </td>
                  </tr>
                </Fragment>
              ))}
              {!salaries.length && (
                <tr>
                  <td colSpan={7} className="empty">No workers yet. Add a monthly salary on Workers.</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>
      <section className="panel panel-pad">
        <div className="toolbar">
          <h2 style={{ margin: 0 }}>Attendance</h2>
          <input className="field" type="date" value={day} onChange={(e) => setDay(e.target.value)} />
        </div>
        <div className="table-wrap">
          <table className="data">
            <thead>
              <tr>
                <th>Worker</th>
                <th>Monthly salary</th>
                <th>Present</th>
              </tr>
            </thead>
            <tbody>
              {state.workers.filter((worker) => worker.active).map((worker) => {
                const mark = state.attendance.find((entry) => entry.workerId === worker.id && entry.day === day)
                return (
                  <tr key={worker.id}>
                    <td>{worker.name}</td>
                    <td>{worker.monthlySalary ?? 0}</td>
                    <td>
                      <input
                        type="checkbox"
                        disabled={!canMark}
                        checked={!!mark?.present}
                        onChange={(e) => markAttendance(worker.id, day, e.target.checked)}
                      />
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      </section>
      {state.payrollRuns.map((run) => (
        <section className="panel panel-pad" key={run.id}>
          <div className="toolbar">
            <h2 style={{ margin: 0 }}>{run.period}</h2>
            <span className="muted">{new Date(run.createdAt).toLocaleString()}</span>
            {capability === 'admin' && (
              <button
                className="btn btn-danger btn-sm"
                style={{ marginLeft: 'auto' }}
                onClick={() => {
                  if (window.confirm(`Remove the payroll saved for ${run.period}?`)) removePayrollRun(run.id)
                }}
              >
                Remove
              </button>
            )}
          </div>
          <table className="data">
            <thead>
              <tr>
                <th>Worker</th>
                <th>Days</th>
                <th>Monthly salary</th>
                <th>Bonus</th>
                <th>Penalty</th>
                <th>Advance</th>
                <th>Net</th>
              </tr>
            </thead>
            <tbody>
              {run.lines.map((line) => {
                const name = state.workers.find((worker) => worker.id === line.workerId)?.name
                const adjustments = line.adjustments ?? workerPayrollAdjustments(state.tasks, line.workerId, run.period)
                return (
                  <Fragment key={line.workerId}>
                    <tr>
                      <td>{name}</td>
                      <td>{line.days}</td>
                      <td>{line.wage}</td>
                      <td>{line.bonus}</td>
                      <td>{line.penalty}</td>
                      <td>{line.advance ?? 0}</td>
                      <td>{line.net}</td>
                    </tr>
                    <tr>
                      <td colSpan={7}>
                        <strong>{name} — where the bonus and penalty came from</strong>
                        <AdjustmentDetail items={adjustments} currency={currency} />
                      </td>
                    </tr>
                  </Fragment>
                )
              })}
            </tbody>
          </table>
        </section>
      ))}
    </div>
  )
}
