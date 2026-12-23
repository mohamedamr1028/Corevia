import { useState, type FormEvent } from 'react'
import { Trash2 } from 'lucide-react'
import { useApp } from '../store/AppContext'

function when(iso?: string) {
  if (!iso) return ''
  const date = new Date(iso)
  return Number.isNaN(date.getTime()) ? '' : date.toLocaleDateString(undefined, { day: 'numeric', month: 'short' })
}

export function Todo() {
  const { state, currentUser, capability, addTodo, toggleTodo, removeTodo } = useApp()
  const [text, setText] = useState('')
  const [forUser, setForUser] = useState('')
  const [error, setError] = useState('')
  const canGive = capability === 'admin' || capability === 'supervisor'
  const me = currentUser?.id ?? ''
  const nameOf = (id: string) => state.users.find((user) => user.id === id)?.name ?? '—'

  // Notes on my list. Notes I left for other people are listed separately.
  const mine = (state.todos ?? []).filter((note) => note.userId === me)
  const open = mine.filter((note) => !note.done).sort((a, b) => b.createdAt.localeCompare(a.createdAt))
  const done = mine.filter((note) => note.done).sort((a, b) => (b.doneAt ?? '').localeCompare(a.doneAt ?? ''))
  const given = (state.todos ?? []).filter((note) => note.createdBy === me && note.userId !== me).sort((a, b) => b.createdAt.localeCompare(a.createdAt))

  function onSubmit(e: FormEvent) {
    e.preventDefault()
    const message = addTodo(text, forUser || undefined)
    if (message) {
      setError(message)
      return
    }
    setError('')
    setText('')
    setForUser('')
  }

  return (
    <div className="stack">
      <form className="toolbar todo-add" onSubmit={onSubmit}>
        <input
          className="field"
          style={{ flex: 1, minWidth: 200 }}
          placeholder={forUser ? `A note for ${nameOf(forUser)}…` : 'Write a note…'}
          value={text}
          maxLength={500}
          onChange={(e) => setText(e.target.value)}
        />
        {canGive && (
          <select className="select" value={forUser} onChange={(e) => setForUser(e.target.value)}>
            <option value="">For me</option>
            {state.users.filter((user) => user.active && user.id !== me).map((user) => (
              <option key={user.id} value={user.id}>For {user.name}</option>
            ))}
          </select>
        )}
        <button className="btn btn-primary" type="submit">Add</button>
      </form>
      {error && <p className="alert-banner">{error}</p>}

      <section className="panel panel-flush">
        <div className="panel-head">
          <h3 style={{ margin: 0 }}>To do</h3>
          <span className="badge warn">{open.length}</span>
        </div>
        {open.length ? (
          <ul className="todo-list">
            {open.map((note) => (
              <li key={note.id} className="todo-row">
                <input type="checkbox" checked={false} aria-label="Mark as done" onChange={() => toggleTodo(note.id)} />
                <span className="todo-text">
                  {note.text}
                  <span className="muted todo-meta">
                    {note.createdBy !== me ? `From ${nameOf(note.createdBy)} · ` : ''}{when(note.createdAt)}
                  </span>
                </span>
                <button className="btn btn-ghost btn-sm" type="button" aria-label="Delete note" onClick={() => removeTodo(note.id)}>
                  <Trash2 size={15} />
                </button>
              </li>
            ))}
          </ul>
        ) : (
          <div className="empty">Nothing to do. Add a note above.</div>
        )}
      </section>

      {done.length > 0 && (
        <section className="panel panel-flush">
          <div className="panel-head">
            <h3 style={{ margin: 0 }}>Done</h3>
            <span className="badge ok">{done.length}</span>
          </div>
          <ul className="todo-list">
            {done.map((note) => (
              <li key={note.id} className="todo-row todo-done">
                <input type="checkbox" checked aria-label="Mark as not done" onChange={() => toggleTodo(note.id)} />
                <span className="todo-text">
                  {note.text}
                  <span className="muted todo-meta">
                    {note.createdBy !== me ? `From ${nameOf(note.createdBy)} · ` : ''}Done {when(note.doneAt)}
                  </span>
                </span>
                <button className="btn btn-ghost btn-sm" type="button" aria-label="Delete note" onClick={() => removeTodo(note.id)}>
                  <Trash2 size={15} />
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}

      {given.length > 0 && (
        <section className="panel panel-flush">
          <div className="panel-head">
            <h3 style={{ margin: 0 }}>Notes I left for others</h3>
            <span className="badge neutral">{given.length}</span>
          </div>
          <ul className="todo-list">
            {given.map((note) => (
              <li key={note.id} className={`todo-row ${note.done ? 'todo-done' : ''}`}>
                <span className={`badge ${note.done ? 'ok' : 'warn'}`}>{note.done ? 'Done' : 'Waiting'}</span>
                <span className="todo-text">
                  {note.text}
                  <span className="muted todo-meta">For {nameOf(note.userId)} · {when(note.createdAt)}</span>
                </span>
                <button className="btn btn-ghost btn-sm" type="button" aria-label="Delete note" onClick={() => removeTodo(note.id)}>
                  <Trash2 size={15} />
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  )
}
