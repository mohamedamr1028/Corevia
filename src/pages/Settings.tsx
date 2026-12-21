import { useState, type FormEvent } from 'react'
import { useApp } from '../store/AppContext'
import { normalizePhone } from '../lib/phone'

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
          <div className="full">
            <label className="label">WhatsApp task messages</label>
            <select
              className="select"
              style={{ width: '100%' }}
              disabled={!isAdmin}
              value={form.notifyTasks === false ? 'no' : 'yes'}
              onChange={(e) => setForm({ ...form, notifyTasks: e.target.value === 'yes' })}
            >
              <option value="yes">Message workers when a task is assigned or reassigned to them</option>
              <option value="no">Do not send messages</option>
            </select>
          </div>
          {isAdmin && (
            <div className="full">
              <label className="label">CEO WhatsApp numbers (told about salary advance, supply and expense requests)</label>
              <input
                className="field"
                style={{ width: '100%' }}
                inputMode="tel"
                placeholder="01012345678, 01112345678"
                value={form.ceoPhone ?? ''}
                onChange={(e) => setForm({ ...form, ceoPhone: e.target.value })}
              />
              <div className="muted">Separate several numbers with commas.</div>
              {(form.ceoPhone ?? '').split(/[,،;\n]/).some((part) => normalizePhone(part) === null) && (
                <p className="alert-banner">One of these phone numbers is not valid. Example: 01012345678, 01112345678</p>
              )}
            </div>
          )}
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
