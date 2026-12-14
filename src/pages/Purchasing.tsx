import { useMemo } from 'react'
import { useApp } from '../store/AppContext'

export function Purchasing() {
  const { state, currentUser, capability, balanceOf, createPurchaseRequest, markPurchaseOrdered } = useApp()
  const canBuy = currentUser && ['admin', 'supervisor', 'storekeeper'].includes(capability)

  const shorts = useMemo(() => {
    const need = new Map<string, number>()
    for (const task of state.tasks) {
      if (task.status === 'done' || !task.recipeId) continue
      const recipe = state.recipes.find((item) => item.id === task.recipeId)
      recipe?.lines.forEach((line) => need.set(line.itemId, (need.get(line.itemId) ?? 0) + line.quantity))
    }
    return [...need.entries()]
      .map(([itemId, required]) => ({ itemId, required, onHand: balanceOf(itemId), short: Math.max(0, required - balanceOf(itemId)) }))
      .filter((row) => row.short > 0)
  }, [state.tasks, state.recipes, state.transactions, balanceOf])

  return (
    <div className="stack">
      <section className="panel panel-pad">
        <h2 style={{ marginTop: 0 }}>Shortages from open recipes</h2>
        <div className="table-wrap">
          <table className="data">
            <thead>
              <tr>
                <th>Item</th>
                <th>Needed</th>
                <th>On hand</th>
                <th>Short</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {shorts.map((row) => {
                const item = state.items.find((entry) => entry.id === row.itemId)
                return (
                  <tr key={row.itemId}>
                    <td>{item ? `${item.sku} — ${item.name}` : row.itemId}</td>
                    <td>{row.required}</td>
                    <td>{row.onHand}</td>
                    <td>{row.short}</td>
                    <td>
                      {canBuy && (
                        <button className="btn btn-primary btn-sm" onClick={() => createPurchaseRequest(row.itemId, row.short)}>
                          Request buy
                        </button>
                      )}
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
        {!shorts.length && <div className="empty">Open recipe tasks are covered by current stock.</div>}
      </section>
      <section className="panel">
        <div className="table-wrap">
          <table className="data">
            <thead>
              <tr>
                <th>Item</th>
                <th>Qty</th>
                <th>Status</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {state.purchaseRequests.map((request) => {
                const item = state.items.find((entry) => entry.id === request.itemId)
                return (
                  <tr key={request.id}>
                    <td>{item?.name ?? request.itemId}</td>
                    <td>{request.quantity}</td>
                    <td>{request.status}</td>
                    <td>
                      {canBuy && request.status === 'open' && (
                        <button className="btn btn-ghost btn-sm" onClick={() => markPurchaseOrdered(request.id)}>Mark ordered</button>
                      )}
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  )
}
