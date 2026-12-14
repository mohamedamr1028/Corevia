import { useState, type FormEvent } from 'react'
import { RecipeTable } from '../components/RecipeTable'
import { useApp } from '../store/AppContext'

export function Production() {
  const { state, currentUser, capability, createOrder, releaseOrder } = useApp()
  const canEdit = currentUser && ['admin', 'supervisor'].includes(capability)
  const [recipeId, setRecipeId] = useState(state.recipes[0]?.id ?? '')
  const [quantity, setQuantity] = useState(1)

  function onSubmit(e: FormEvent) {
    e.preventDefault()
    createOrder(recipeId, quantity)
  }

  return (
    <div className="stack">
      {canEdit && (
        <section className="panel panel-pad">
          <h2 style={{ marginTop: 0 }}>New production order</h2>
          <form className="toolbar" onSubmit={onSubmit}>
            <select className="select" value={recipeId} onChange={(e) => setRecipeId(e.target.value)} required>
              {state.recipes.map((recipe) => (
                <option key={recipe.id} value={recipe.id}>{recipe.name}</option>
              ))}
            </select>
            <input className="field" type="number" min={1} value={quantity} onChange={(e) => setQuantity(Number(e.target.value))} />
            <button className="btn btn-primary" type="submit">Plan order</button>
          </form>
        </section>
      )}
      {state.productionOrders.map((order) => {
        const recipe = state.recipes.find((item) => item.id === order.recipeId)
        const task = state.tasks.find((item) => item.id === order.taskId)
        return (
          <section className="panel panel-pad" key={order.id}>
            <div className="toolbar">
              <h2 style={{ margin: 0 }}>{recipe?.name ?? order.recipeId} × {order.quantity}</h2>
              <span className="chip">{order.status}</span>
              {task && <span className="chip">{task.title}</span>}
              {canEdit && order.status === 'planned' && (
                <button className="btn btn-primary btn-sm" onClick={() => releaseOrder(order.id)}>Release as task</button>
              )}
            </div>
            {recipe && <RecipeTable recipe={recipe} multiplier={order.quantity} />}
          </section>
        )
      })}
    </div>
  )
}
