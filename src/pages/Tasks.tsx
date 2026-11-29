import { useMemo, useState, type FormEvent } from 'react'
import { format, formatDistanceToNow } from 'date-fns'
import { Plus, LayoutGrid, List } from 'lucide-react'
import { Modal } from '../components/Modal'
import { useApp } from '../store/AppContext'
import { statusLabel } from '../lib/utils'
import type { Task, TaskPriority, TaskStatus, TaskType } from '../types'

const columns: TaskStatus[] = ['todo', 'in_progress', 'blocked', 'done']

export function Tasks() {
  const { state, currentUser, createTask, updateTaskStatus, addTaskComment } = useApp()
  const [view, setView] = useState<'board' | 'list'>('board')
  const [typeFilter, setTypeFilter] = useState<'all' | TaskType>('all')
  const [mineOnly, setMineOnly] = useState(currentUser?.role === 'worker')
  const [modal, setModal] = useState(false)
  const [detail, setDetail] = useState<Task | null>(null)
  const [comment, setComment] = useState('')
  const [form, setForm] = useState({
    title: '',
    description: '',
    type: 'general' as TaskType,
    priority: 'medium' as TaskPriority,
    assigneeId: '',
    dueDate: '',
  })

  const canCreate = currentUser && ['admin', 'supervisor'].includes(currentUser.role)
  const myWorker = state.workers.find((w) => w.userId === currentUser?.id)

  const tasks = useMemo(() => {
    return state.tasks.filter((t) => {
      if (typeFilter !== 'all' && t.type !== typeFilter) return false
      if (mineOnly) {
        if (currentUser?.role === 'worker') return t.assigneeId === myWorker?.id
        return t.assigneeId === myWorker?.id || t.creatorId === currentUser?.id
      }
      return true
    })
  }, [state.tasks, typeFilter, mineOnly, currentUser, myWorker])

  function onCreate(e: FormEvent) {
    e.preventDefault()
    createTask({
      ...form,
      assigneeId: form.assigneeId || undefined,
      dueDate: form.dueDate ? new Date(form.dueDate).toISOString() : undefined,
    })
    setModal(false)
    setForm({
      title: '',
      description: '',
      type: 'general',
      priority: 'medium',
      assigneeId: '',
      dueDate: '',
    })
  }

  function workerName(id?: string) {
    return state.workers.find((w) => w.id === id)?.name ?? 'Unassigned'
  }

  const liveDetail = detail ? state.tasks.find((t) => t.id === detail.id) ?? detail : null

  return (
    <div className="stack">
      <div className="toolbar">
        <select className="select" value={typeFilter} onChange={(e) => setTypeFilter(e.target.value as typeof typeFilter)}>
          <option value="all">All types</option>
          <option value="production">Production</option>
          <option value="inventory">Inventory</option>
          <option value="general">General</option>
        </select>
        <button className={`btn btn-sm ${mineOnly ? 'btn-accent' : 'btn-ghost'}`} onClick={() => setMineOnly((v) => !v)}>
          My tasks
        </button>
        <div style={{ marginLeft: 'auto', display: 'flex', gap: 8 }}>
          <button className={`btn btn-sm ${view === 'board' ? 'btn-primary' : 'btn-ghost'}`} onClick={() => setView('board')}>
            <LayoutGrid size={15} /> Board
          </button>
          <button className={`btn btn-sm ${view === 'list' ? 'btn-primary' : 'btn-ghost'}`} onClick={() => setView('list')}>
            <List size={15} /> List
          </button>
          {canCreate && (
            <button className="btn btn-primary" onClick={() => setModal(true)}>
              <Plus size={16} /> New task
            </button>
          )}
        </div>
      </div>

      {view === 'board' ? (
        <div className="kanban">
          {columns.map((col) => (
            <div className="kanban-col" key={col}>
              <h3>
                {statusLabel(col)} · {tasks.filter((t) => t.status === col).length}
              </h3>
              {tasks
                .filter((t) => t.status === col)
                .map((t) => (
                  <div className="task-card" key={t.id} onClick={() => setDetail(t)}>
                    <h4>{t.title}</h4>
                    <div className="chips">
                      <span className="chip">{t.type}</span>
                      <span className="chip">{t.priority}</span>
                    </div>
                    <div className="muted" style={{ fontSize: '0.78rem', marginTop: 8 }}>
                      {workerName(t.assigneeId)}
                      {t.dueDate
                        ? ` · due ${formatDistanceToNow(new Date(t.dueDate), { addSuffix: true })}`
                        : ''}
                    </div>
                  </div>
                ))}
            </div>
          ))}
        </div>
      ) : (
        <section className="panel">
          <div className="table-wrap">
            <table className="data">
              <thead>
                <tr>
                  <th>Title</th>
                  <th>Type</th>
                  <th>Priority</th>
                  <th>Assignee</th>
                  <th>Status</th>
                  <th>Due</th>
                </tr>
              </thead>
              <tbody>
                {tasks.map((t) => (
                  <tr key={t.id} style={{ cursor: 'pointer' }} onClick={() => setDetail(t)}>
                    <td style={{ fontWeight: 600 }}>{t.title}</td>
                    <td>{t.type}</td>
                    <td>{t.priority}</td>
                    <td>{workerName(t.assigneeId)}</td>
                    <td>{statusLabel(t.status)}</td>
                    <td>{t.dueDate ? format(new Date(t.dueDate), 'dd MMM yyyy') : '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      <Modal open={modal} title="Create task" onClose={() => setModal(false)}>
        <form className="form-grid" onSubmit={onCreate}>
          <div className="full">
            <label className="label">Title</label>
            <input className="field" style={{ width: '100%' }} required value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} />
          </div>
          <div className="full">
            <label className="label">Description</label>
            <textarea className="textarea" required value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
          </div>
          <div>
            <label className="label">Type</label>
            <select className="select" style={{ width: '100%' }} value={form.type} onChange={(e) => setForm({ ...form, type: e.target.value as TaskType })}>
              <option value="production">Production</option>
              <option value="inventory">Inventory</option>
              <option value="general">General</option>
            </select>
          </div>
          <div>
            <label className="label">Priority</label>
            <select className="select" style={{ width: '100%' }} value={form.priority} onChange={(e) => setForm({ ...form, priority: e.target.value as TaskPriority })}>
              <option value="low">Low</option>
              <option value="medium">Medium</option>
              <option value="high">High</option>
              <option value="urgent">Urgent</option>
            </select>
          </div>
          <div>
            <label className="label">Assignee</label>
            <select className="select" style={{ width: '100%' }} value={form.assigneeId} onChange={(e) => setForm({ ...form, assigneeId: e.target.value })}>
              <option value="">Unassigned</option>
              {state.workers.filter((w) => w.active).map((w) => (
                <option key={w.id} value={w.id}>{w.name} · {w.team}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="label">Due date</label>
            <input className="field" style={{ width: '100%' }} type="date" value={form.dueDate} onChange={(e) => setForm({ ...form, dueDate: e.target.value })} />
          </div>
          <div className="full" style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
            <button type="button" className="btn btn-ghost" onClick={() => setModal(false)}>Cancel</button>
            <button className="btn btn-primary" type="submit">Create task</button>
          </div>
        </form>
      </Modal>

      <Modal open={!!liveDetail} title={liveDetail?.title ?? 'Task'} onClose={() => setDetail(null)}>
        {liveDetail && (
          <div className="stack">
            <p style={{ margin: 0 }}>{liveDetail.description}</p>
            <div className="chips">
              <span className="chip">{liveDetail.type}</span>
              <span className="chip">{liveDetail.priority}</span>
              <span className="chip">{workerName(liveDetail.assigneeId)}</span>
            </div>
            <div className="toolbar">
              {columns.map((s) => (
                <button
                  key={s}
                  className={`btn btn-sm ${liveDetail.status === s ? 'btn-primary' : 'btn-ghost'}`}
                  onClick={() => updateTaskStatus(liveDetail.id, s)}
                >
                  {statusLabel(s)}
                </button>
              ))}
            </div>
            <div>
              <h4 style={{ margin: '0 0 8px' }}>Comments</h4>
              {liveDetail.comments.map((c) => (
                <div key={c.id} style={{ marginBottom: 8 }}>
                  <strong>{state.users.find((u) => u.id === c.userId)?.name}</strong>
                  <div>{c.text}</div>
                  <div className="muted" style={{ fontSize: '0.75rem' }}>
                    {formatDistanceToNow(new Date(c.createdAt), { addSuffix: true })}
                  </div>
                </div>
              ))}
              <div className="toolbar">
                <input className="field" style={{ flex: 1 }} placeholder="Add a comment..." value={comment} onChange={(e) => setComment(e.target.value)} />
                <button
                  className="btn btn-primary btn-sm"
                  onClick={() => {
                    addTaskComment(liveDetail.id, comment)
                    setComment('')
                  }}
                >
                  Post
                </button>
              </div>
            </div>
            <div>
              <h4 style={{ margin: '0 0 8px' }}>History</h4>
              <div className="timeline">
                {liveDetail.history.map((h, idx) => (
                  <div className="timeline-item" key={idx}>
                    <div className="timeline-dot" />
                    <div>
                      <div>{h.text}</div>
                      <div className="muted" style={{ fontSize: '0.75rem' }}>
                        {state.users.find((u) => u.id === h.userId)?.name} ·{' '}
                        {format(new Date(h.at), 'dd MMM HH:mm')}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
      </Modal>
    </div>
  )
}
