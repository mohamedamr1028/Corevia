import { useApp } from '../store/AppContext'
import type { Recipe } from '../types'

export function RecipeTable({ recipe, multiplier = 1 }: { recipe: Recipe; multiplier?: number }) {
  const { state, balanceOf } = useApp()

  return (
    <div className="table-wrap">
      <table className="data">
        <thead>
          <tr>
            <th>Material</th>
            <th>Per unit</th>
            <th>Needed</th>
            <th>On hand</th>
          </tr>
        </thead>
        <tbody>
          {recipe.lines.map((line) => {
            const item = state.items.find((entry) => entry.id === line.itemId)
            const needed = line.quantity * multiplier
            const onHand = balanceOf(line.itemId)
            const short = onHand < needed
            return (
              <tr key={line.itemId}>
                <td style={{ fontWeight: 600 }}>{item ? `${item.sku} — ${item.name}` : line.itemId}</td>
                <td>{line.quantity} {item?.unit}</td>
                <td>{needed} {item?.unit}</td>
                <td>
                  <span className={`badge ${short ? 'danger' : 'ok'}`}>{onHand}</span>
                </td>
              </tr>
            )
          })}
        </tbody>
      </table>
      {recipe.notes && <p className="muted">{recipe.notes}</p>}
    </div>
  )
}
