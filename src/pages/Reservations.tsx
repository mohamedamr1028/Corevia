import { RecipeTable } from '../components/RecipeTable'
import { useApp } from '../store/AppContext'

export function Reservations() {
  const { state } = useApp()
  const open = state.tasks.filter((task) => task.status !== 'done' && task.recipeId)

  return (
    <div className="stack">
      <p className="muted">
        Open tasks that have a recipe reserve these materials. Red means on-hand stock is short of what the task needs.
      </p>
      {open.map((task) => {
        const recipe = state.recipes.find((item) => item.id === task.recipeId)
        if (!recipe) return null
        return (
          <section className="panel panel-pad" key={task.id}>
            <h2 style={{ marginTop: 0 }}>{task.title}</h2>
            <RecipeTable recipe={recipe} />
          </section>
        )
      })}
      {!open.length && <div className="empty">No open tasks are holding a recipe.</div>}
    </div>
  )
}
