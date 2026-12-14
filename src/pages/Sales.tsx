import { useState, type FormEvent } from 'react'
import { useApp } from '../store/AppContext'
import type { QuoteLine } from '../types'

export function Sales() {
  const { state, currentUser, capability, saveQuote, acceptQuote, deliverQuote } = useApp()
  const canEdit = currentUser && ['admin', 'supervisor'].includes(capability)
  const [customer, setCustomer] = useState('')
  const [line, setLine] = useState<QuoteLine>({ recipeId: '', quantity: 1, unitPrice: 0 })
  const [lines, setLines] = useState<QuoteLine[]>([])
  const [error, setError] = useState<string | null>(null)

  function onSubmit(e: FormEvent) {
    e.preventDefault()
    saveQuote(customer, lines)
    setCustomer('')
    setLines([])
  }

  return (
    <div className="stack">
      <p className="muted">A quote sells a recipe, a stock item, or both. Accepting it opens production orders for every recipe line. Delivering it waits until those orders are finished, then issues any stock lines and creates the invoice.</p>
      {canEdit && (
        <section className="panel panel-pad">
          <h2 style={{ marginTop: 0 }}>New quotation</h2>
          <form className="form-grid" onSubmit={onSubmit}>
            <div className="full">
              <label className="label">Customer</label>
              <input className="field" style={{ width: '100%' }} required value={customer} onChange={(e) => setCustomer(e.target.value)} />
            </div>
            <div>
              <label className="label">Recipe</label>
              <select className="select" style={{ width: '100%' }} value={line.recipeId} onChange={(e) => setLine({ ...line, recipeId: e.target.value, itemId: undefined })}>
                <option value="">No recipe</option>
                {state.recipes.map((recipe) => (
                  <option key={recipe.id} value={recipe.id}>{recipe.name}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="label">Or stock item</label>
              <select className="select" style={{ width: '100%' }} value={line.itemId ?? ''} onChange={(e) => setLine({ ...line, itemId: e.target.value, recipeId: undefined })}>
                <option value="">No item</option>
                {state.items.map((item) => (
                  <option key={item.id} value={item.id}>{item.name}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="label">Qty</label>
              <input className="field" style={{ width: '100%' }} type="number" min={1} value={line.quantity} onChange={(e) => setLine({ ...line, quantity: Number(e.target.value) })} />
            </div>
            <div>
              <label className="label">Unit price</label>
              <input className="field" style={{ width: '100%' }} type="number" min={0} value={line.unitPrice} onChange={(e) => setLine({ ...line, unitPrice: Number(e.target.value) })} />
            </div>
            <div className="full">
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => { if (line.recipeId || line.itemId) setLines([...lines, line]) }}>Add line</button>
            </div>
            {lines.map((entry, index) => (
              <div key={index} className="full muted">
                {state.recipes.find((recipe) => recipe.id === entry.recipeId)?.name || state.items.find((item) => item.id === entry.itemId)?.name} × {entry.quantity} @ {entry.unitPrice}
              </div>
            ))}
            <div className="full">
              <button className="btn btn-primary" type="submit" disabled={!lines.length}>Save quote</button>
            </div>
          </form>
        </section>
      )}
      {state.quotations.map((quote) => {
        const total = quote.lines.reduce((sum, entry) => sum + entry.quantity * entry.unitPrice, 0)
        return (
          <section className="panel panel-pad" key={quote.id}>
            <div className="toolbar">
              <h2 style={{ margin: 0 }}>{quote.customer}</h2>
              <span className="chip">{quote.status}</span>
              <span className="chip">{state.settings.currency} {total}</span>
              {canEdit && quote.status === 'draft' && (
                <button className="btn btn-primary btn-sm" onClick={() => acceptQuote(quote.id)}>Accept and plan production</button>
              )}
              {canEdit && quote.status === 'accepted' && (
                <button className="btn btn-primary btn-sm" onClick={() => setError(deliverQuote(quote.id))}>Deliver and invoice</button>
              )}
            </div>
            {quote.orderIds.length > 0 && (
              <p className="muted">Production orders: {quote.orderIds.map((id) => state.productionOrders.find((order) => order.id === id)?.status ?? id).join(', ')}</p>
            )}
            {error && <span className="badge danger">{error}</span>}
          </section>
        )
      })}
    </div>
  )
}
