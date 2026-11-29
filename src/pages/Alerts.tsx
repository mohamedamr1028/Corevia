import { formatDistanceToNow } from 'date-fns'
import { useApp } from '../store/AppContext'

export function Alerts() {
  const { state, resolveAlert } = useApp()
  const open = state.alerts.filter((a) => !a.resolved)
  const resolved = state.alerts.filter((a) => a.resolved)

  return (
    <div className="stack">
      <div className="grid-stats">
        <div className="stat-card danger">
          <div className="label">Open alerts</div>
          <div className="value">{open.length}</div>
        </div>
        <div className="stat-card warn">
          <div className="label">High priority</div>
          <div className="value">{open.filter((a) => a.severity === 'high').length}</div>
        </div>
        <div className="stat-card ok">
          <div className="label">Resolved</div>
          <div className="value">{resolved.length}</div>
        </div>
        <div className="stat-card">
          <div className="label">Modules watched</div>
          <div className="value">3</div>
        </div>
      </div>

      <section className="panel panel-pad">
        <div className="section-title">
          <h2>Open</h2>
        </div>
        <div className="stack">
          {open.map((a) => (
            <div
              key={a.id}
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                gap: 12,
                padding: 12,
                border: '1px solid var(--line)',
                borderRadius: 14,
              }}
            >
              <div>
                <div className="chips" style={{ marginBottom: 6 }}>
                  <span className={`badge ${a.severity === 'high' ? 'danger' : a.severity === 'medium' ? 'warn' : 'neutral'}`}>
                    {a.severity}
                  </span>
                  <span className="chip">{a.module}</span>
                </div>
                <div style={{ fontWeight: 700 }}>{a.title}</div>
                <div className="muted">{a.message}</div>
                <div className="muted" style={{ fontSize: '0.75rem', marginTop: 4 }}>
                  {formatDistanceToNow(new Date(a.createdAt), { addSuffix: true })}
                </div>
              </div>
              <button className="btn btn-ghost btn-sm" onClick={() => resolveAlert(a.id)}>
                Resolve
              </button>
            </div>
          ))}
          {!open.length && <div className="empty">No open alerts</div>}
        </div>
      </section>
    </div>
  )
}
