import { useState, type FormEvent } from 'react'
import { useApp } from '../store/AppContext'

export function Settings() {
  const { state, capability, updateSettings } = useApp()
  const [form, setForm] = useState(state.settings)
  const isAdmin = capability === 'admin'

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
            <label className="label">Default language for a new browser</label>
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
          <div>
            <label className="label">Bonus for finishing before the due time</label>
            <input
              className="field"
              style={{ width: '100%' }}
              type="number"
              min={0}
              disabled={!isAdmin}
              value={form.bonusAmount}
              onChange={(e) => setForm({ ...form, bonusAmount: Number(e.target.value) })}
            />
          </div>
          <div>
            <label className="label">Penalty when the due time has passed</label>
            <input
              className="field"
              style={{ width: '100%' }}
              type="number"
              min={0}
              disabled={!isAdmin}
              value={form.penaltyAmount}
              onChange={(e) => setForm({ ...form, penaltyAmount: Number(e.target.value) })}
            />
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
    </div>
  )
}
