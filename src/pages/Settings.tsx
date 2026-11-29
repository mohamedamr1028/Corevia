import { useState, type FormEvent } from 'react'
import { useApp } from '../store/AppContext'

export function Settings() {
  const { state, currentUser, updateSettings } = useApp()
  const [form, setForm] = useState(state.settings)
  const isAdmin = currentUser?.role === 'admin'

  function onSubmit(e: FormEvent) {
    e.preventDefault()
    updateSettings(form)
  }

  return (
    <div className="stack">
      <section className="panel panel-pad" style={{ maxWidth: 720 }}>
        <div className="section-title">
          <h2>Company & locale</h2>
        </div>
        <form className="form-grid" onSubmit={onSubmit}>
          <div>
            <label className="label">Company name</label>
            <input
              className="field"
              style={{ width: '100%' }}
              disabled={!isAdmin}
              value={form.companyName}
              onChange={(e) => setForm({ ...form, companyName: e.target.value })}
            />
          </div>
          <div>
            <label className="label">Currency</label>
            <input
              className="field"
              style={{ width: '100%' }}
              disabled={!isAdmin}
              value={form.currency}
              onChange={(e) => setForm({ ...form, currency: e.target.value })}
            />
          </div>
          <div>
            <label className="label">Timezone</label>
            <input
              className="field"
              style={{ width: '100%' }}
              disabled={!isAdmin}
              value={form.timezone}
              onChange={(e) => setForm({ ...form, timezone: e.target.value })}
            />
          </div>
          <div>
            <label className="label">Interface language</label>
            <select
              className="select"
              style={{ width: '100%' }}
              disabled={!isAdmin}
              value={form.language}
              onChange={(e) => setForm({ ...form, language: e.target.value as 'en' | 'ar' })}
            >
              <option value="en">English</option>
              <option value="ar">Arabic (UI ready in later phase)</option>
            </select>
          </div>
          <div className="full">
            <label className="label">Negative stock policy</label>
            <select
              className="select"
              style={{ width: '100%' }}
              disabled={!isAdmin}
              value={form.allowNegativeStock ? 'yes' : 'no'}
              onChange={(e) => setForm({ ...form, allowNegativeStock: e.target.value === 'yes' })}
            >
              <option value="no">Block issues that would go negative (recommended)</option>
              <option value="yes">Allow negative balances</option>
            </select>
          </div>
          {isAdmin && (
            <div className="full" style={{ display: 'flex', justifyContent: 'flex-end' }}>
              <button className="btn btn-primary" type="submit">
                Save settings
              </button>
            </div>
          )}
          {!isAdmin && (
            <div className="full muted">Only administrators can change settings.</div>
          )}
        </form>
      </section>

      <section className="panel panel-pad">
        <h2 style={{ marginTop: 0 }}>Roadmap reminder</h2>
        <p className="muted">
          Phase 1 delivers inventory operations, unified task management, workers, users/roles,
          dashboard, alerts, and audit logging. Phase 2 and Phase 3 modules are visible in the
          sidebar but intentionally disabled until their releases.
        </p>
      </section>
    </div>
  )
}
