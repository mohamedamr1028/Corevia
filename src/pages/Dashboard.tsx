import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
// Stock charts are switched off for now.
// import {
//   Bar,
//   BarChart,
//   CartesianGrid,
//   ResponsiveContainer,
//   Tooltip,
//   XAxis,
//   YAxis,
// } from 'recharts'
import { format, formatDistanceToNow } from 'date-fns'
import { useApp } from '../store/AppContext'
// import { formatEGP, inventoryValue, isLowStock } from '../lib/utils'
import { inProgressOpenedAt, openDuration, statusLabel, taskAssignees, taskHasStarted } from '../lib/utils'

export function Dashboard() {
  const { state, currentUser, capability, language } = useApp()
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 1000)
    return () => window.clearInterval(timer)
  }, [])
  const openAlerts = state.alerts.filter((a) => !a.resolved)
  const highAlerts = openAlerts.filter((a) => a.severity === 'high')
  // const lowItems = state.items.filter((i) => isLowStock(i, state.transactions))
  const myWorker = state.workers.find((w) => w.userId === currentUser?.id)
  const myTasks = state.tasks.filter((t) => {
    if (capability === 'worker')
      return !!myWorker && taskAssignees(t).includes(myWorker.id) && t.status !== 'done' && taskHasStarted(t, now)
    return t.status !== 'done'
  })
  const overdue = state.tasks.filter((t) => {
    if (t.status === 'done' || !t.dueDate || new Date(t.dueDate) >= new Date()) return false
    if (capability === 'worker' && !taskHasStarted(t, now)) return false
    if (capability === 'worker') return !!myWorker && taskAssignees(t).includes(myWorker.id)
    return true
  })
  // const value = inventoryValue(state.items, state.transactions)

  // const movementChart = ['receipt', 'issue', 'return', 'adjustment'].map((type) => ({
  //   type,
  //   count: state.transactions.filter((t) => t.type === type).length,
  // }))

  return (
    <div className="stack">
      {highAlerts.length > 0 && (
        <div className="alert-banner">
          <span>
            {highAlerts.length} high-priority alerts need attention.
          </span>
          <Link className="btn btn-sm btn-accent" to="/alerts">
            Review alerts
          </Link>
        </div>
      )}

      <div className="grid-stats">
        <div className="stat-card">
          <div className="label">Open tasks</div>
          <div className="value">{myTasks.length}</div>
        </div>
        <div className="stat-card warn">
          <div className="label">Overdue tasks</div>
          <div className="value">{overdue.length}</div>
        </div>
        {/* Low stock items and Inventory value are switched off for now.
        <div className="stat-card danger">
          <div className="label">Low stock items</div>
          <div className="value">{lowItems.length}</div>
        </div>
        <div className="stat-card accent">
          <div className="label">Inventory value</div>
          <div className="value" style={{ fontSize: '1.15rem' }}>
            {formatEGP(value, state.settings.currency)}
          </div>
        </div>
        */}
      </div>

      <div className="stack">
        <section className="panel panel-pad">
          <div className="section-title">
            <h2>{capability === 'worker' ? 'My tasks' : 'Active tasks'}</h2>
            <Link to="/tasks" className="btn btn-ghost btn-sm">
              Open board
            </Link>
          </div>
          <div className="table-wrap">
            <table className="data">
              <thead>
                <tr>
                  <th>Task</th>
                  <th>Type</th>
                  <th>Status</th>
                  <th>Due</th>
                  <th>In progress</th>
                </tr>
              </thead>
              <tbody>
                {myTasks.slice(0, 6).map((t) => {
                  const openedAt = inProgressOpenedAt(t)
                  return (
                  <tr key={t.id}>
                    <td style={{ fontWeight: 600 }}>{t.title}</td>
                    <td>
                      <span className="badge info">{t.type}</span>
                    </td>
                    <td>
                      <span
                        className={`badge ${
                          t.status === 'blocked'
                            ? 'danger'
                            : t.status === 'in_progress'
                              ? 'warn'
                              : 'neutral'
                        }`}
                      >
                        {statusLabel(t.status, language)}
                      </span>
                    </td>
                    <td>
                      {t.dueDate
                        ? format(new Date(t.dueDate), 'dd MMM HH:mm')
                        : '—'}
                    </td>
                    <td>
                      {openedAt ? (
                        <div>
                          <div>{format(new Date(openedAt), 'dd MMM HH:mm')}</div>
                          <div style={{ fontWeight: 700 }}>{openDuration(openedAt, now)}</div>
                        </div>
                      ) : (
                        '—'
                      )}
                    </td>
                  </tr>
                  )
                })}
                {!myTasks.length && (
                  <tr>
                    <td colSpan={5} className="empty">
                      No open tasks
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </section>

        {/* Low stock is switched off for now.
        <section className="panel panel-pad">
          <div className="section-title">
            <h2>Low stock</h2>
            <Link to="/inventory" className="btn btn-ghost btn-sm">
              Inventory
            </Link>
          </div>
          <div className="stack">
            {lowItems.slice(0, 6).map((item) => (
              <div
                key={item.id}
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  gap: 10,
                  padding: '8px 0',
                  borderBottom: '1px solid var(--line)',
                }}
              >
                <div>
                  <div style={{ fontWeight: 700 }}>{item.name}</div>
                  <div className="muted" style={{ fontSize: '0.8rem' }}>
                    {item.sku} · min {item.minStock} {item.unit}
                  </div>
                </div>
                <span className="badge danger">{balanceOf(item.id)}</span>
              </div>
            ))}
            {!lowItems.length && <div className="empty">All items above minimum</div>}
          </div>
        </section>
        */}
      </div>

      <div className="stack">
        {/* Stock movement mix is switched off for now.
        <section className="panel panel-pad">
          <div className="section-title">
            <h2>Stock movement mix</h2>
          </div>
          <div style={{ width: '100%', height: 240 }}>
            <ResponsiveContainer>
              <BarChart data={movementChart}>
                <CartesianGrid strokeDasharray="3 3" stroke="#d5e0d9" />
                <XAxis dataKey="type" />
                <YAxis allowDecimals={false} />
                <Tooltip />
                <Bar dataKey="count" fill="#1d4f91" radius={[8, 8, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>
        */}

        <section className="panel panel-pad">
          <div className="section-title">
            <h2>Recent activity</h2>
            <Link to="/audit" className="btn btn-ghost btn-sm">
              Full audit
            </Link>
          </div>
          <div className="timeline">
            {state.audit.slice(0, 7).map((entry) => {
              const user = state.users.find((u) => u.id === entry.userId)
              return (
                <div className="timeline-item" key={entry.id}>
                  <div className="timeline-dot" />
                  <div>
                    <div style={{ fontWeight: 600 }}>{entry.details}</div>
                    <div className="muted" style={{ fontSize: '0.8rem' }}>
                      {user?.name ?? 'System'} · {entry.module} ·{' '}
                      {formatDistanceToNow(new Date(entry.createdAt), { addSuffix: true })}
                    </div>
                  </div>
                </div>
              )
            })}
          </div>
        </section>
      </div>
    </div>
  )
}
