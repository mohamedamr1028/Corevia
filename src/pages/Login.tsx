import { useState, type FormEvent } from 'react'
import { Navigate } from 'react-router-dom'
import { translate } from '../i18n'
import { useApp } from '../store/AppContext'
import { Mark } from '../components/Mark'

const EMAIL_DOMAIN = '@corevia.energy'

function emailName(value: string) {
  const at = value.indexOf('@')
  return (at === -1 ? value : value.slice(0, at)).replace(/\s/g, '')
}

export function Login() {
  const { currentUser, login, language, setLanguage } = useApp()
  const t = (key: string) => translate(language, key)
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [emailOpen, setEmailOpen] = useState(false)
  const [passwordOpen, setPasswordOpen] = useState(false)
  const [error, setError] = useState<string | null>(null)

  if (currentUser) return <Navigate to="/" replace />

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    const name = emailName(email)
    if (!name) {
      setError(t('needEmailName'))
      return
    }
    const message = await login(`${name}${EMAIL_DOMAIN}`, password)
    setError(message ? t('badLogin') : null)
  }

  return (
    <div className="login-page">
      <section className="login-hero">
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <Mark />
            <strong style={{ fontFamily: 'var(--display)', fontSize: '1.4rem' }}>Corevia-Factory</strong>
          </div>
          <h1>{t('loginHeroTitle')}</h1>
          <p>{t('loginHeroText')}</p>
        </div>
        <div className="muted" style={{ color: 'rgba(243,250,246,0.65)' }}>
          Corevia-Factory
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
          <h2>{t('signIn')}</h2>
          <p className="muted login-lead">
            {t('signInLead')}
          </p>

          <label className="label" htmlFor="email">
            {t('email')}
          </label>
          <div className="email-row" dir="ltr">
            <input
              id="email"
              name="corevia-sign-in-email"
              className="field"
              value={email}
              placeholder={t('emailName')}
              onChange={(e) => setEmail(emailName(e.target.value))}
              autoComplete="off"
              readOnly={!emailOpen}
              onFocus={() => setEmailOpen(true)}
            />
            <span className="field email-domain" dir="ltr">
              {EMAIL_DOMAIN}
            </span>
          </div>

          <label className="label" htmlFor="password">
            {t('password')}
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
            {t('enterWorkspace')}
          </button>
        </form>
      </section>
    </div>
  )
}
