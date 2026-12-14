import { useState, type FormEvent } from 'react'
import { useApp } from '../store/AppContext'

export function Quality() {
  const { state, currentUser, capability, addQcCheck } = useApp()
  const canEdit = currentUser && ['admin', 'supervisor'].includes(capability)
  const [taskId, setTaskId] = useState('')
  const [result, setResult] = useState<'pass' | 'fail'>('pass')
  const [notes, setNotes] = useState('')

  function onSubmit(e: FormEvent) {
    e.preventDefault()
    addQcCheck(taskId, result, notes)
    setNotes('')
  }

  return (
    <div className="stack">
      {canEdit && (
        <section className="panel panel-pad">
          <h2 style={{ marginTop: 0 }}>Record a check</h2>
          <form className="form-grid" onSubmit={onSubmit}>
            <div className="full">
              <label className="label">Task</label>
              <select className="select" style={{ width: '100%' }} required value={taskId} onChange={(e) => setTaskId(e.target.value)}>
                <option value="">Select task</option>
                {state.tasks.map((task) => (
                  <option key={task.id} value={task.id}>{task.title}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="label">Result</label>
              <select className="select" style={{ width: '100%' }} value={result} onChange={(e) => setResult(e.target.value as 'pass' | 'fail')}>
                <option value="pass">Pass</option>
                <option value="fail">Rework</option>
              </select>
            </div>
            <div>
              <label className="label">Notes</label>
              <input className="field" style={{ width: '100%' }} value={notes} onChange={(e) => setNotes(e.target.value)} />
            </div>
            <div className="full">
              <button className="btn btn-primary" type="submit">Save check</button>
            </div>
          </form>
        </section>
      )}
      <section className="panel">
        <div className="table-wrap">
          <table className="data">
            <thead>
              <tr>
                <th>When</th>
                <th>Task</th>
                <th>Result</th>
                <th>Notes</th>
              </tr>
            </thead>
            <tbody>
              {state.qcChecks.map((check) => (
                <tr key={check.id}>
                  <td>{new Date(check.createdAt).toLocaleString()}</td>
                  <td>{state.tasks.find((task) => task.id === check.taskId)?.title ?? check.taskId}</td>
                  <td>{check.result === 'pass' ? 'Pass' : 'Rework'}</td>
                  <td>{check.notes || '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {!state.qcChecks.length && <div className="empty">No quality checks yet.</div>}
      </section>
    </div>
  )
}
