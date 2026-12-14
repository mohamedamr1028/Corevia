import { useApp } from '../store/AppContext'
import { inventoryValue, rewardWaiting } from '../lib/utils'

export function Reports() {
  const { state, balanceOf } = useApp()
  const openTasks = state.tasks.filter((task) => task.status !== 'done').length
  const pendingRewards = state.tasks.filter((task) => task.reward?.status === 'pending').length
  const openOrders = state.productionOrders.filter((order) => order.status !== 'done').length
  const unpaid = state.invoices.reduce((sum, invoice) => sum + (invoice.amount - invoice.paid), 0)
  const shorts = state.tasks.filter((task) => task.status !== 'done' && task.recipeId).reduce((count, task) => {
    const recipe = state.recipes.find((item) => item.id === task.recipeId)
    const short = recipe?.lines.some((line) => balanceOf(line.itemId) < line.quantity) ?? false
    return count + (short ? 1 : 0)
  }, 0)

  const cards = [
    ['Stock value', inventoryValue(state.items, state.transactions).toFixed(0)],
    ['Open tasks', String(openTasks)],
    ['Rewards waiting', String(pendingRewards)],
    ['Open production orders', String(openOrders)],
    ['Tasks short on materials', String(shorts)],
    ['Unpaid invoices', String(unpaid)],
    ['Serials', String(state.serials.length)],
    ['Open purchase requests', String(state.purchaseRequests.filter((request) => request.status === 'open').length)],
  ]

  return (
    <div className="stack">
      <p className="muted">One view across stock, tasks, production, purchasing, sales, and traceability.</p>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: 12 }}>
        {cards.map(([label, value]) => (
          <section className="panel panel-pad" key={label}>
            <div className="muted">{label}</div>
            <h2 style={{ margin: '6px 0 0' }}>{value}</h2>
          </section>
        ))}
      </div>
    </div>
  )
}
