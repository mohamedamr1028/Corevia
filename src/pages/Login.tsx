import { useState, type FormEvent } from 'react'
import { Navigate } from 'react-router-dom'
import { useApp } from '../store/AppContext'
import { Mark } from '../components/Mark'

const EMAIL_DOMAIN = '@corevia.energy'

function emailName(value: string) {
  const at = value.indexOf('@')
  return (at === -1 ? value : value.slice(0, at)).replace(/\s/g, '')
}

export function Login() {
  const { currentUser, login, language, setLanguage } = useApp()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [emailOpen, setEmailOpen] = useState(false)
  const [passwordOpen, setPasswordOpen] = useState(false)
  const [error, setError] = useState<string | null>(null)

  if (currentUser) return <Navigate to="/" replace />

  function onSubmit(e: FormEvent) {
    e.preventDefault()
    const name = emailName(email)
    if (!name) {
      setError('Enter the name in front of @corevia.energy')
      return
    }
    setError(login(`${name}${EMAIL_DOMAIN}`, password))
  }

  return (
    <div className="login-page">
      <section className="login-hero">
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <Mark />
            <strong style={{ fontFamily: 'var(--display)', fontSize: '1.4rem' }}>Corevia Energy</strong>
          </div>
          <h1>Work, stock, and visits in one place.</h1>
          <p>
            Sign in to see your tasks, stock movements, and appointments.
          </p>
        </div>
        <div className="muted" style={{ color: 'rgba(243,250,246,0.65)' }}>
          Corevia Energy
        </div>
      </section>

      <section className="login-panel">
        <form className="login-card" autoComplete="off" onSubmit={onSubmit}>
          <div style={{ display: 'flex', justifyContent: 'flex-end', marginBottom: 12 }}>
            <select className="select" aria-label="Language" value={language} onChange={(e) => setLanguage(e.target.value as 'en' | 'ar')}>
              <option value="en">English</option>
              <option value="ar">العربية</option>
            </select>
          </div>
          <h2>Sign in</h2>
          <p className="muted" style={{ marginTop: 0 }}>
            Sign in with the account you were given.
          </p>

          <label className="label" htmlFor="email">
            Email
          </label>
          <div style={{ display: 'flex', alignItems: 'stretch', marginBottom: 12 }}>
            <input
              id="email"
              name="corevia-sign-in-email"
              className="field"
              style={{ flex: 1, width: 'auto', borderTopRightRadius: 0, borderBottomRightRadius: 0 }}
              value={email}
              placeholder="name"
              onChange={(e) => setEmail(emailName(e.target.value))}
              autoComplete="off"
              readOnly={!emailOpen}
              onFocus={() => setEmailOpen(true)}
            />
            <span
              className="field"
              style={{ width: 'auto', borderTopLeftRadius: 0, borderBottomLeftRadius: 0, borderLeft: 0, color: 'var(--ink-muted)' }}
            >
              {EMAIL_DOMAIN}
            </span>
          </div>

          <label className="label" htmlFor="password">
            Password
          </label>
          <input
            id="password"
            name="corevia-sign-in-password"
            type="password"
            className="field"
            style={{ width: '100%', marginBottom: 12 }}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            autoComplete="off"
            readOnly={!passwordOpen}
            onFocus={() => setPasswordOpen(true)}
          />

          {error && (
            <div className="badge danger" style={{ marginBottom: 12 }}>
              {error}
            </div>
          )}

          <button className="btn btn-primary" style={{ width: '100%' }} type="submit">
            Enter workspace
          </button>
        </form>
      </section>
    </div>
  )
}
