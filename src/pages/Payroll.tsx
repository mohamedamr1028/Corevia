import { useState, type ReactNode } from 'react'
import { translate } from '../i18n'
import { useApp } from '../store/AppContext'
import { onPayroll } from '../lib/permissions'
import { advancesDue, directAdjustments, formatEGP, isApprovedAdvance, workerPayrollAdjustments, workerPayrollExpenses } from '../lib/utils'
import type { PayrollAdjustment, PayrollExpense, PayrollLine, SalaryAdvance } from '../types'

type T = (key: string) => string

/** Everything one person gets, or loses, in one month. */
interface Statement {
  salary: number
  bonus: number
  penalty: number
  advance: number
  expenses: number
  net: number
  bonusItems: PayrollAdjustment[]
  penaltyItems: PayrollAdjustment[]
  expenseItems: PayrollExpense[]
  advanceItems: SalaryAdvance[]
  waiting: number
}

const sum = (list: { amount: number }[]) => list.reduce((total, item) => total + item.amount, 0)

function fromLine(line: PayrollLine): Statement {
  const adjustments = line.adjustments ?? []
  const counted = (kind: 'bonus' | 'penalty') => adjustments.filter((item) => item.kind === kind)
  return {
    salary: line.wage,
    bonus: line.bonus,
    penalty: line.penalty,
    advance: line.advance ?? 0,
    expenses: line.expenses ?? 0,
    net: line.net,
    bonusItems: counted('bonus'),
    penaltyItems: counted('penalty'),
    expenseItems: line.expenseItems ?? [],
    advanceItems: [],
    waiting: 0,
  }
}

function Item({ title, note, amount, counted, currency, t }: { title: string; note?: string; amount: number; counted: boolean; currency: string; t: T }) {
  return (
    <li style={counted ? undefined : { opacity: 0.65, textDecoration: 'line-through' }}>
      <strong>{title}</strong>
      {note ? ` · ${note}` : ''} — <span className="money">{formatEGP(amount, currency)}</span>
      {!counted && <em style={{ textDecoration: 'none', display: 'inline-block', marginInlineStart: 6 }}> ({t('pyNotCounted')})</em>}
    </li>
  )
}

function Line({ label, value, sign, count, children }: { label: string; value: string; sign?: '+' | '-'; count?: number; children?: ReactNode }) {
  const tone = sign === '+' ? 'pay-plus' : sign === '-' ? 'pay-minus' : ''
  const head = (
    <>
      <span>{label}{count ? <span className="muted"> · {count}</span> : null}</span>
      <strong className={`money ${tone}`}>{sign === '-' ? '−' : sign === '+' ? '+' : ''}{value}</strong>
    </>
  )
  if (!children) return <div className="statement-row">{head}</div>
  return (
    <details className="statement-line">
      <summary className="statement-row">{head}</summary>
      {children}
    </details>
  )
}

function StatementCard({ s, currency, t }: { s: Statement; currency: string; t: T }) {
  const m = (value: number) => formatEGP(value, currency)
  const countedBonus = s.bonusItems.filter((item) => item.status === 'approved')
  const countedPenalty = s.penaltyItems.filter((item) => item.status === 'approved')
  const countedExpenses = s.expenseItems.filter((item) => item.status === 'approved')
  return (
    <div>
      <div className="statement-total">
        <span>{t('pyNet')}</span>
        <strong className="money">{m(s.net)}</strong>
      </div>
      <Line label={t('pySalary')} value={m(s.salary)} />
      {(s.bonus > 0 || s.bonusItems.length > 0) && (
        <Line label={t('pyBonuses')} value={m(s.bonus)} sign="+" count={countedBonus.length}>
          <ul className="statement-items">
            {s.bonusItems.map((item) => (
              <Item key={item.taskId} title={item.title} amount={item.amount} counted={item.status === 'approved'} currency={currency} t={t} />
            ))}
          </ul>
        </Line>
      )}
      {(s.expenses > 0 || s.expenseItems.length > 0) && (
        <Line label={t('pyExpenses')} value={m(s.expenses)} sign="+" count={countedExpenses.length}>
          <ul className="statement-items">
            {s.expenseItems.map((item) => (
              <Item key={item.expenseId} title={item.note} note={item.date} amount={item.amount} counted={item.status === 'approved'} currency={currency} t={t} />
            ))}
          </ul>
        </Line>
      )}
      {(s.penalty > 0 || s.penaltyItems.length > 0) && (
        <Line label={t('pyPenalties')} value={m(s.penalty)} sign="-" count={countedPenalty.length}>
          <ul className="statement-items">
            {s.penaltyItems.map((item) => (
              <Item key={item.taskId} title={item.title} amount={item.amount} counted={item.status === 'approved'} currency={currency} t={t} />
            ))}
          </ul>
        </Line>
      )}
      {s.advance > 0 && (
        <Line label={t('pyAdvances')} value={m(s.advance)} sign="-" count={s.advanceItems.length || undefined}>
          {s.advanceItems.length > 0 && (
            <ul className="statement-items">
              {s.advanceItems.map((item) => (
                <li key={item.id}>{item.date} — <span className="money">{m(item.amount)}</span></li>
              ))}
            </ul>
          )}
        </Line>
      )}
      {s.waiting > 0 && <p className="muted" style={{ margin: '10px 0 0' }}>{s.waiting} {t('pyWaiting')}</p>}
    </div>
  )
}

/** One worker, collapsed to a single readable row. Open it to see where every number came from. */
function PersonRow({ name, s, currency, t }: { name: string; s: Statement; currency: string; t: T }) {
  const m = (value: number) => formatEGP(value, currency)
  return (
    <details className="pay-person">
      <summary>
        <span className="person-cell">
          <span className="avatar" aria-hidden="true">{name.trim().charAt(0).toUpperCase()}</span>
          <strong>{name}</strong>
        </span>
        <span className="money">{m(s.salary)}</span>
        <span className="money pay-plus">+{m(s.bonus + s.expenses)}</span>
        <span className="money pay-minus">−{m(s.penalty + s.advance)}</span>
        <strong className="money">{m(s.net)}</strong>
      </summary>
      <div className="pay-body">
        <StatementCard s={s} currency={currency} t={t} />
      </div>
    </details>
  )
}

function PayHead({ t }: { t: T }) {
  return (
    <div className="pay-head">
      <span>{t('colWorker')}</span>
      <span>{t('pySalary')}</span>
      <span>{t('pyAdded')}</span>
      <span>{t('pyTaken')}</span>
      <span>{t('pyNet')}</span>
    </div>
  )
}

export function Payroll() {
  const { state, currentUser, capability, runPayroll, removePayrollRun, language } = useApp()
  const t: T = (key) => translate(language, key)
  const today = new Date().toISOString().slice(0, 10)
  const [period, setPeriod] = useState(today.slice(0, 7))
  const isAdmin = capability === 'admin'
  const seesAll = isAdmin || capability === 'supervisor'
  const own = state.workers.find((worker) => worker.userId === currentUser?.id)
  // Everyone sees their own pay. Only an admin or supervisor sees the whole team.
  const visibleWorker = (id: string) => seesAll || id === own?.id
  const workers = state.workers.filter((worker) => worker.active && visibleWorker(worker.id) && onPayroll(state.customRoles, state.users, worker))
  const currency = state.settings.currency

  const statements = workers.map((worker) => {
    const adjustments = [...workerPayrollAdjustments(state.tasks, worker.id, period), ...directAdjustments(state.payAdjustments, worker.id, period)]
    const counted = adjustments.filter((item) => item.status === 'approved')
    const bonus = sum(counted.filter((item) => item.kind === 'bonus'))
    const penalty = sum(counted.filter((item) => item.kind === 'penalty'))
    // What was already taken from this month, plus what is still due.
    const due = advancesDue(state.advances, state.payrollRuns, worker.id, period)
    const advanceItems = state.advances.filter(
      (item) => due.includes(item) || (item.workerId === worker.id && item.date.startsWith(period) && isApprovedAdvance(item)),
    )
    const advanceTotal = sum(advanceItems)
    const expenseItems = workerPayrollExpenses(state.expenses, worker.id, period)
    const expenses = sum(expenseItems.filter((item) => item.status === 'approved'))
    const salary = worker.monthlySalary ?? 0
    const waiting = state.expenses.filter((item) => item.workerId === worker.id && item.status === 'pending' && !item.paidAt && item.date.slice(0, 7) <= period).length
    const s: Statement = {
      salary,
      bonus,
      penalty,
      advance: advanceTotal,
      expenses,
      net: salary + bonus + expenses - penalty - advanceTotal,
      bonusItems: adjustments.filter((item) => item.kind === 'bonus'),
      penaltyItems: adjustments.filter((item) => item.kind === 'penalty'),
      expenseItems,
      advanceItems,
      waiting,
    }
    return { worker, s }
  })

  const runs = state.payrollRuns.filter((run) => run.lines.some((line) => visibleWorker(line.workerId)))
  const myStatement = !seesAll && own ? statements.find((item) => item.worker.id === own.id)?.s : undefined

  return (
    <div className="stack">
      {!seesAll && !own && <p className="alert-banner">{t('prNotLinked')}</p>}

      {seesAll && statements.length > 0 && (
        <div className="grid-stats">
          <div className="stat-card">
            <div className="label">{t('pySalary')}</div>
            <div className="value money">{formatEGP(sum(statements.map(({ s }) => ({ amount: s.salary }))), currency)}</div>
          </div>
          <div className="stat-card ok">
            <div className="label">{t('pyAdded')}</div>
            <div className="value money">+{formatEGP(sum(statements.map(({ s }) => ({ amount: s.bonus + s.expenses }))), currency)}</div>
          </div>
          <div className="stat-card danger">
            <div className="label">{t('pyTaken')}</div>
            <div className="value money">−{formatEGP(sum(statements.map(({ s }) => ({ amount: s.penalty + s.advance }))), currency)}</div>
          </div>
          <div className="stat-card accent">
            <div className="label">{t('pyNet')}</div>
            <div className="value money">{formatEGP(sum(statements.map(({ s }) => ({ amount: s.net }))), currency)}</div>
          </div>
        </div>
      )}

      <section className="panel panel-pad">
        <div className="toolbar">
          <h2 style={{ margin: 0 }}>{seesAll ? t('pyEveryone') : t('pyMine')}</h2>
          <input className="field" type="month" aria-label={t('pyMonth')} value={period} onChange={(e) => setPeriod(e.target.value)} />
          {isAdmin && (
            <button
              className="btn btn-primary"
              style={{ marginInlineStart: 'auto' }}
              onClick={() => {
                if (state.payrollRuns.some((run) => run.period === period) && !window.confirm(t('prAlreadyRun'))) return
                runPayroll(period)
              }}
            >
              {t('pySave')}
            </button>
          )}
        </div>
        <p className="muted">{t('pyHelp')}</p>

        {myStatement && <StatementCard s={myStatement} currency={currency} t={t} />}

        {seesAll && statements.length > 0 && (
          <div>
            <PayHead t={t} />
            {statements.map(({ worker, s }) => (
              <PersonRow key={worker.id} name={worker.name} s={s} currency={currency} t={t} />
            ))}
          </div>
        )}
        {seesAll && !statements.length && <div className="empty">{t('prNoWorkers')}</div>}
      </section>

      {runs.length > 0 && (
        <details className="panel panel-pad">
          <summary style={{ cursor: 'pointer', fontWeight: 700 }}>{t('pySaved')} ({runs.length})</summary>
          <div className="stack" style={{ marginTop: 12 }}>
            {runs.map((run) => (
              <div key={run.id}>
                <div className="toolbar">
                  <h3 style={{ margin: 0 }}>{run.period}</h3>
                  <span className="muted">{new Date(run.createdAt).toLocaleDateString()}</span>
                  {isAdmin && (
                    <button
                      className="btn btn-danger btn-sm"
                      style={{ marginInlineStart: 'auto' }}
                      onClick={() => {
                        if (window.confirm(`${t('prConfirmRemove')} ${run.period}?`)) removePayrollRun(run.id)
                      }}
                    >
                      {t('remove')}
                    </button>
                  )}
                </div>
                {seesAll && <PayHead t={t} />}
                {run.lines.filter((line) => visibleWorker(line.workerId)).map((line) => {
                  const name = state.workers.find((worker) => worker.id === line.workerId)?.name ?? '—'
                  const withTasks = { ...line, adjustments: line.adjustments ?? workerPayrollAdjustments(state.tasks, line.workerId, run.period) }
                  return <PersonRow key={line.workerId} name={name} s={fromLine(withTasks)} currency={currency} t={t} />
                })}
              </div>
            ))}
          </div>
        </details>
      )}
    </div>
  )
}
