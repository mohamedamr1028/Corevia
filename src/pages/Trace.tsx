import { useState } from 'react'
import { useApp } from '../store/AppContext'

export function Trace() {
  const { state, currentUser, capability, registerSerials } = useApp()
  const canEdit = currentUser && ['admin', 'supervisor'].includes(capability)
  const [query, setQuery] = useState('')
  const [error, setError] = useState<string | null>(null)
  const match = query.trim()
    ? state.serials.filter((unit) => unit.code.toLowerCase().includes(query.trim().toLowerCase()))
    : state.serials

  return (
    <div className="stack">
      <p className="muted">A serial is created only after the production order is finished and QC has passed. Each code points back to the recipe, the task, and the order.</p>
      {canEdit && state.productionOrders.map((order) => (
        <div className="toolbar" key={order.id}>
          <span>{state.recipes.find((recipe) => recipe.id === order.recipeId)?.name} × {order.quantity} · {order.status}</span>
          <button className="btn btn-primary btn-sm" onClick={() => setError(registerSerials(order.id))}>Register serials</button>
        </div>
      ))}
      {error && <span className="badge danger">{error}</span>}
      <input className="field" placeholder="Look up a serial" value={query} onChange={(e) => setQuery(e.target.value)} />
      <section className="panel">
        <div className="table-wrap">
          <table className="data">
            <thead>
              <tr>
                <th>Serial</th>
                <th>Recipe</th>
                <th>Task</th>
                <th>Order</th>
              </tr>
            </thead>
            <tbody>
              {match.map((unit) => (
                <tr key={unit.id}>
                  <td style={{ fontWeight: 700 }}>{unit.code}</td>
                  <td>{state.recipes.find((recipe) => recipe.id === unit.recipeId)?.name}</td>
                  <td>{state.tasks.find((task) => task.id === unit.taskId)?.title ?? '—'}</td>
                  <td>{unit.orderId}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {!match.length && <div className="empty">No serials yet.</div>}
      </section>
    </div>
  )
}
