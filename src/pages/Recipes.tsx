import { useState, type FormEvent } from 'react'
import { Plus } from 'lucide-react'
import { Modal } from '../components/Modal'
import { RecipeTable } from '../components/RecipeTable'
import { useApp } from '../store/AppContext'
import type { RecipeLine } from '../types'

export function Recipes() {
  const { state, currentUser, capability, upsertRecipe } = useApp()
  const canEdit = currentUser && ['admin', 'supervisor'].includes(capability)
  const [open, setOpen] = useState(false)
  const [name, setName] = useState('')
  const [outputName, setOutputName] = useState('')
  const [notes, setNotes] = useState('')
  const [lines, setLines] = useState<RecipeLine[]>([{ itemId: '', quantity: 1 }])

  function onSubmit(e: FormEvent) {
    e.preventDefault()
    upsertRecipe({ name, outputName, notes, lines })
    setOpen(false)
    setName('')
    setOutputName('')
    setNotes('')
    setLines([{ itemId: '', quantity: 1 }])
  }

  return (
    <div className="stack">
      <div className="toolbar">
        <p className="muted" style={{ margin: 0 }}>
          A recipe is the parts list for one finished unit. Tasks and fixed tasks use it to show what leaves inventory.
        </p>
        {canEdit && (
          <button className="btn btn-primary" onClick={() => setOpen(true)}>
            <Plus size={16} /> New recipe
          </button>
        )}
      </div>
      {state.recipes.map((recipe) => (
        <section className="panel panel-pad" key={recipe.id}>
          <h2 style={{ marginTop: 0 }}>{recipe.name}</h2>
          <p className="muted">Output: {recipe.outputName}</p>
          <RecipeTable recipe={recipe} />
        </section>
      ))}
      {!state.recipes.length && <div className="empty">No recipes yet.</div>}

      <Modal open={open} title="New recipe" onClose={() => setOpen(false)}>
        <form className="form-grid" onSubmit={onSubmit}>
          <div>
            <label className="label">Recipe name</label>
            <input className="field" style={{ width: '100%' }} required value={name} onChange={(e) => setName(e.target.value)} />
          </div>
          <div>
            <label className="label">Finished unit</label>
            <input className="field" style={{ width: '100%' }} required value={outputName} onChange={(e) => setOutputName(e.target.value)} />
          </div>
          <div className="full">
            <label className="label">Notes</label>
            <textarea className="textarea" value={notes} onChange={(e) => setNotes(e.target.value)} />
          </div>
          <div className="full">
            <label className="label">Materials per finished unit</label>
            {lines.map((line, index) => (
              <div key={index} className="toolbar">
                <select
                  className="select"
                  style={{ flex: 1 }}
                  required
                  value={line.itemId}
                  onChange={(e) => {
                    const next = [...lines]
                    next[index] = { ...line, itemId: e.target.value }
                    setLines(next)
                  }}
                >
                  <option value="">Select item</option>
                  {state.items.map((item) => (
                    <option key={item.id} value={item.id}>{item.sku} — {item.name}</option>
                  ))}
                </select>
                <input
                  className="field"
                  type="number"
                  min={0.01}
                  step="0.01"
                  required
                  value={line.quantity}
                  onChange={(e) => {
                    const next = [...lines]
                    next[index] = { ...line, quantity: Number(e.target.value) }
                    setLines(next)
                  }}
                />
                <button type="button" className="btn btn-ghost btn-sm" onClick={() => setLines(lines.filter((_, i) => i !== index))}>
                  Remove
                </button>
              </div>
            ))}
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => setLines([...lines, { itemId: '', quantity: 1 }])}>
              Add material
            </button>
          </div>
          <div className="full" style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
            <button type="button" className="btn btn-ghost" onClick={() => setOpen(false)}>Cancel</button>
            <button className="btn btn-primary" type="submit">Save recipe</button>
          </div>
        </form>
      </Modal>
    </div>
  )
}
