import { useMemo, useState, type FormEvent } from 'react'
import { format } from 'date-fns'
import { Plus, ArrowDownUp, Search } from 'lucide-react'
import { Modal } from '../components/Modal'
import { useApp } from '../store/AppContext'
import { formatEGP, isLowStock } from '../lib/utils'
import type { InventoryItem, StockTxnType } from '../types'

const emptyItem = {
  sku: '',
  name: '',
  unit: 'pcs',
  category: 'Electronics',
  cost: 0,
  minStock: 0,
  supplier: '',
  location: '',
  notes: '',
}

export function Inventory() {
  const { state, currentUser, capability, balanceOf, upsertItem, recordStock } = useApp()
  const [q, setQ] = useState('')
  const [category, setCategory] = useState('all')
  const [onlyLow, setOnlyLow] = useState(false)
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [itemModal, setItemModal] = useState(false)
  const [stockModal, setStockModal] = useState(false)
  const [form, setForm] = useState(emptyItem)
  const [editingId, setEditingId] = useState<string | undefined>()
  const [stockForm, setStockForm] = useState({
    itemId: '',
    type: 'receipt' as StockTxnType,
    quantity: 1,
    reason: '',
    reference: '',
    taskId: '',
  })
  const [error, setError] = useState<string | null>(null)

  const canEdit = currentUser && ['admin', 'storekeeper'].includes(capability)
  const categories = useMemo(
    () => Array.from(new Set(state.items.map((i) => i.category))),
    [state.items],
  )

  const filtered = state.items.filter((item) => {
    const bal = balanceOf(item.id)
    const hay = `${item.sku} ${item.name} ${item.supplier ?? ''} ${item.location ?? ''}`.toLowerCase()
    if (q && !hay.includes(q.toLowerCase())) return false
    if (category !== 'all' && item.category !== category) return false
    if (onlyLow && !isLowStock(item, state.transactions)) return false
    void bal
    return true
  })

  const selected = state.items.find((i) => i.id === selectedId) ?? null
  const timeline = selected
    ? state.transactions
        .filter((t) => t.itemId === selected.id)
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    : []

  function openCreate() {
    setEditingId(undefined)
    setForm(emptyItem)
    setItemModal(true)
  }

  function openEdit(item: InventoryItem) {
    setEditingId(item.id)
    setForm({
      sku: item.sku,
      name: item.name,
      unit: item.unit,
      category: item.category,
      cost: item.cost,
      minStock: item.minStock,
      supplier: item.supplier ?? '',
      location: item.location ?? '',
      notes: item.notes ?? '',
    })
    setItemModal(true)
  }

  function saveItem(e: FormEvent) {
    e.preventDefault()
    upsertItem({ ...form, id: editingId })
    setItemModal(false)
  }

  function saveStock(e: FormEvent) {
    e.preventDefault()
    const err = recordStock({
      itemId: stockForm.itemId,
      type: stockForm.type,
      quantity:
        stockForm.type === 'adjustment'
          ? Number(stockForm.quantity)
          : Math.abs(Number(stockForm.quantity)),
      reason: stockForm.reason,
      reference: stockForm.reference,
      taskId: stockForm.taskId || undefined,
    })
    if (err) {
      setError(err)
      return
    }
    setError(null)
    setStockModal(false)
  }

  return (
    <div className="stack">
      <div className="toolbar">
        <div style={{ position: 'relative', flex: 1, minWidth: 200 }}>
          <Search
            size={16}
            style={{ position: 'absolute', left: 12, top: 12, color: 'var(--ink-muted)' }}
          />
          <input
            className="field"
            style={{ width: '100%', paddingLeft: 36 }}
            placeholder="Search SKU, name, supplier, location..."
            value={q}
            onChange={(e) => setQ(e.target.value)}
          />
        </div>
        <select className="select" value={category} onChange={(e) => setCategory(e.target.value)}>
          <option value="all">All categories</option>
          {categories.map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </select>
        <button
          className={`btn btn-sm ${onlyLow ? 'btn-accent' : 'btn-ghost'}`}
          onClick={() => setOnlyLow((v) => !v)}
        >
          Low stock only
        </button>
        {canEdit && (
          <>
            <button className="btn btn-ghost" onClick={() => setStockModal(true)}>
              <ArrowDownUp size={16} /> Stock movement
            </button>
            <button className="btn btn-primary" onClick={openCreate}>
              <Plus size={16} /> New item
            </button>
          </>
        )}
      </div>

      <div className="split">
        <section className="panel">
          <div className="table-wrap">
            <table className="data">
              <thead>
                <tr>
                  <th>SKU</th>
                  <th>Name</th>
                  <th>Unit</th>
                  <th>Cost</th>
                  <th>Stock</th>
                  <th>Min</th>
                  <th>Status</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((item) => {
                  const bal = balanceOf(item.id)
                  const low = isLowStock(item, state.transactions)
                  return (
                    <tr
                      key={item.id}
                      onClick={() => setSelectedId(item.id)}
                      style={{ cursor: 'pointer' }}
                    >
                      <td style={{ fontWeight: 700 }}>{item.sku}</td>
                      <td>{item.name}</td>
                      <td>{item.unit}</td>
                      <td>{formatEGP(item.cost, state.settings.currency)}</td>
                      <td style={{ fontWeight: 700 }}>{bal}</td>
                      <td>{item.minStock}</td>
                      <td>
                        <span className={`badge ${low ? 'danger' : 'ok'}`}>
                          {low ? 'Low' : 'OK'}
                        </span>
                      </td>
                      <td>
                        {canEdit && (
                          <button
                            className="btn btn-ghost btn-sm"
                            onClick={(e) => {
                              e.stopPropagation()
                              openEdit(item)
                            }}
                          >
                            Edit
                          </button>
                        )}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        </section>

        <section className="panel panel-pad">
          {!selected && <div className="empty">Select an item to view balance & movement timeline</div>}
          {selected && (
            <>
              <div className="section-title">
                <div>
                  <h2>{selected.name}</h2>
                  <div className="muted">
                    {selected.sku} · {selected.category} · {selected.location || 'No location'}
                  </div>
                </div>
                <span className="badge info">Bal {balanceOf(selected.id)}</span>
              </div>
              <div className="chips" style={{ marginBottom: 12 }}>
                {selected.supplier && <span className="chip">{selected.supplier}</span>}
                <span className="chip">Min {selected.minStock}</span>
                <span className="chip">{formatEGP(selected.cost, state.settings.currency)} / {selected.unit}</span>
              </div>
              <h2 style={{ fontSize: '0.95rem' }}>Movement timeline</h2>
              <div className="timeline" style={{ marginTop: 10 }}>
                {timeline.map((t) => {
                  const user = state.users.find((u) => u.id === t.userId)
                  return (
                    <div className="timeline-item" key={t.id}>
                      <div className="timeline-dot" />
                      <div>
                        <div style={{ fontWeight: 700 }}>
                          {t.type.toUpperCase()} · {t.type === 'issue' ? '−' : t.type === 'adjustment' && t.balanceAfter < balanceOf(selected.id) ? '' : '+'}
                          {t.quantity} → bal {t.balanceAfter}
                        </div>
                        <div className="muted" style={{ fontSize: '0.8rem' }}>
                          {user?.name} · {format(new Date(t.createdAt), 'dd MMM yyyy HH:mm')}
                          {t.reference ? ` · ${t.reference}` : ''}
                          {t.reason ? ` · ${t.reason}` : ''}
                          {t.taskId ? ` · task ${t.taskId}` : ''}
                        </div>
                      </div>
                    </div>
                  )
                })}
                {!timeline.length && <div className="empty">No movements yet</div>}
              </div>
            </>
          )}
        </section>
      </div>

      <Modal open={itemModal} title={editingId ? 'Edit item' : 'Create item'} onClose={() => setItemModal(false)}>
        <form className="form-grid" onSubmit={saveItem}>
          <div>
            <label className="label">SKU</label>
            <input className="field" style={{ width: '100%' }} required value={form.sku} onChange={(e) => setForm({ ...form, sku: e.target.value })} />
          </div>
          <div>
            <label className="label">Name</label>
            <input className="field" style={{ width: '100%' }} required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
          </div>
          <CatalogField
            label="Unit"
            value={form.unit}
            options={Array.from(new Set(state.items.map((i) => i.unit))).sort()}
            onChange={(unit) => setForm({ ...form, unit })}
          />
          <CatalogField
            label="Category"
            value={form.category}
            options={Array.from(new Set(state.items.map((i) => i.category))).sort()}
            onChange={(category) => setForm({ ...form, category })}
          />
          <div>
            <label className="label">Unit cost ({state.settings.currency})</label>
            <input className="field" style={{ width: '100%' }} type="number" min={0} step="0.01" required value={form.cost} onChange={(e) => setForm({ ...form, cost: Number(e.target.value) })} />
          </div>
          <div>
            <label className="label">Minimum stock</label>
            <input className="field" style={{ width: '100%' }} type="number" min={0} required value={form.minStock} onChange={(e) => setForm({ ...form, minStock: Number(e.target.value) })} />
          </div>
          <div>
            <label className="label">Supplier (optional)</label>
            <input className="field" style={{ width: '100%' }} value={form.supplier} onChange={(e) => setForm({ ...form, supplier: e.target.value })} />
          </div>
          <div>
            <label className="label">Location</label>
            <input className="field" style={{ width: '100%' }} value={form.location} onChange={(e) => setForm({ ...form, location: e.target.value })} />
          </div>
          <div className="full">
            <label className="label">Notes</label>
            <textarea className="textarea" value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} />
          </div>
          <div className="full" style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
            <button type="button" className="btn btn-ghost" onClick={() => setItemModal(false)}>Cancel</button>
            <button className="btn btn-primary" type="submit">Save item</button>
          </div>
        </form>
      </Modal>

      <Modal open={stockModal} title="Record stock movement" onClose={() => setStockModal(false)}>
        <form className="form-grid" onSubmit={saveStock}>
          <div className="full">
            <label className="label">Item</label>
            <select className="select" style={{ width: '100%' }} required value={stockForm.itemId} onChange={(e) => setStockForm({ ...stockForm, itemId: e.target.value })}>
              <option value="">Select item</option>
              {state.items.map((i) => (
                <option key={i.id} value={i.id}>
                  {i.sku} — {i.name} (bal {balanceOf(i.id)})
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="label">Type</label>
            <select className="select" style={{ width: '100%' }} value={stockForm.type} onChange={(e) => setStockForm({ ...stockForm, type: e.target.value as StockTxnType })}>
              <option value="receipt">Receipt</option>
              <option value="issue">Issue</option>
              <option value="return">Return</option>
              <option value="adjustment">Adjustment (+/−)</option>
            </select>
          </div>
          <div>
            <label className="label">Quantity</label>
            <input className="field" style={{ width: '100%' }} type="number" required value={stockForm.quantity} onChange={(e) => setStockForm({ ...stockForm, quantity: Number(e.target.value) })} />
          </div>
          <div>
            <label className="label">Reference</label>
            <input className="field" style={{ width: '100%' }} value={stockForm.reference} onChange={(e) => setStockForm({ ...stockForm, reference: e.target.value })} placeholder="PO / ISS #" />
          </div>
          <div>
            <label className="label">Link task (optional)</label>
            <select className="select" style={{ width: '100%' }} value={stockForm.taskId} onChange={(e) => setStockForm({ ...stockForm, taskId: e.target.value })}>
              <option value="">None</option>
              {state.tasks.filter((t) => t.status !== 'done').map((t) => (
                <option key={t.id} value={t.id}>{t.title}</option>
              ))}
            </select>
          </div>
          <div className="full">
            <label className="label">Reason {['return', 'adjustment'].includes(stockForm.type) ? '(required)' : ''}</label>
            <textarea className="textarea" value={stockForm.reason} onChange={(e) => setStockForm({ ...stockForm, reason: e.target.value })} />
          </div>
          {error && <div className="full"><span className="badge danger">{error}</span></div>}
          <div className="full" style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
            <button type="button" className="btn btn-ghost" onClick={() => setStockModal(false)}>Cancel</button>
            <button className="btn btn-primary" type="submit">Post movement</button>
          </div>
        </form>
      </Modal>
    </div>
  )
}

function CatalogField({
  label,
  value,
  options,
  onChange,
}: {
  label: string
  value: string
  options: string[]
  onChange: (value: string) => void
}) {
  const known = options.includes(value)
  const [adding, setAdding] = useState(!known && value !== '')

  return (
    <div>
      <label className="label">{label}</label>
      {adding ? (
        <input
          className="field"
          style={{ width: '100%' }}
          required
          value={value}
          placeholder={`New ${label.toLowerCase()}`}
          onChange={(e) => onChange(e.target.value)}
        />
      ) : (
        <select
          className="select"
          style={{ width: '100%' }}
          required
          value={known ? value : ''}
          onChange={(e) => {
            if (e.target.value === '__new') {
              setAdding(true)
              onChange('')
              return
            }
            onChange(e.target.value)
          }}
        >
          <option value="" disabled>
            Select {label.toLowerCase()}
          </option>
          {options.map((option) => (
            <option key={option} value={option}>
              {option}
            </option>
          ))}
          <option value="__new">Add new…</option>
        </select>
      )}
    </div>
  )
}
