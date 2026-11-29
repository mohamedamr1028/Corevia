import { useState, type FormEvent } from 'react'
import { Navigate } from 'react-router-dom'
import { Zap } from 'lucide-react'
import { useApp } from '../store/AppContext'

const demos = [
  { email: 'admin@wattworks.com', password: 'admin123', label: 'Admin' },
  { email: 'sara@wattworks.com', password: 'super123', label: 'Supervisor' },
  { email: 'ahmed@wattworks.com', password: 'store123', label: 'Storekeeper' },
  { email: 'omar@wattworks.com', password: 'worker123', label: 'Worker' },
]

export function Login() {
  const { currentUser, login } = useApp()
  const [email, setEmail] = useState('admin@wattworks.com')
  const [password, setPassword] = useState('admin123')
  const [error, setError] = useState<string | null>(null)

  if (currentUser) return <Navigate to="/" replace />

  function onSubmit(e: FormEvent) {
    e.preventDefault()
    setError(login(email, password))
  }

  return (
    <div className="login-page">
      <section className="login-hero">
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <div className="brand-mark">
              <Zap size={22} />
            </div>
            <strong style={{ fontFamily: 'var(--display)', fontSize: '1.4rem' }}>WattOps Next</strong>
          </div>
          <h1>Inventory you can trust. Work everyone can see.</h1>
          <p>
            Phase 1 of the WattWorks manufacturing ERP — stock movements with full audit trail,
            unified task assignment for production and general work, and a clear roadmap for what
            comes next.
          </p>
        </div>
        <div className="muted" style={{ color: 'rgba(243,250,246,0.65)' }}>
          WattWorks · Confidential client build · Phase 1 MVP
        </div>
      </section>

      <section className="login-panel">
        <form className="login-card" onSubmit={onSubmit}>
          <h2>Sign in</h2>
          <p className="muted" style={{ marginTop: 0 }}>
            Use a demo account or your own credentials.
          </p>

          <label className="label" htmlFor="email">
            Email
          </label>
          <input
            id="email"
            className="field"
            style={{ width: '100%', marginBottom: 12 }}
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            autoComplete="username"
          />

          <label className="label" htmlFor="password">
            Password
          </label>
          <input
            id="password"
            type="password"
            className="field"
            style={{ width: '100%', marginBottom: 12 }}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            autoComplete="current-password"
          />

          {error && (
            <div className="badge danger" style={{ marginBottom: 12 }}>
              {error}
            </div>
          )}

          <button className="btn btn-primary" style={{ width: '100%' }} type="submit">
            Enter workspace
          </button>

          <div className="demo-accounts">
            {demos.map((d) => (
              <button
                key={d.email}
                type="button"
                className="demo-pill"
                onClick={() => {
                  setEmail(d.email)
                  setPassword(d.password)
                  setError(null)
                }}
              >
                <strong>{d.label}</strong>
                <span>
                  {d.email} · {d.password}
                </span>
              </button>
            ))}
          </div>
        </form>
      </section>
    </div>
  )
}
