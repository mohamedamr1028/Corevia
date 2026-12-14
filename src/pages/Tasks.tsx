import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react'
import { format, formatDistanceToNow } from 'date-fns'
import { LayoutGrid, List, Mic, Plus, Square } from 'lucide-react'
import { Modal } from '../components/Modal'
import { RecipeTable } from '../components/RecipeTable'
import { translate } from '../i18n'
import { useApp } from '../store/AppContext'
import { rewardDecisions, rewardLabel, rewardWaiting, statusLabel, taskAssignees } from '../lib/utils'
import type { Task, TaskActivity, TaskFollowUp, TaskStatus, TaskType } from '../types'

const columns: TaskStatus[] = ['todo', 'in_progress', 'blocked', 'done']

const emptyForm = {
  title: '',
  description: '',
  type: 'general' as TaskType,
  assigneeIds: [] as string[],
  activity: 'general' as TaskActivity,
  relatedItemId: '',
  dueDate: '',
  followUps: [] as TaskFollowUp[],
  templateId: '',
  recipeId: '',
  imageDataUrl: '' as string | undefined,
  voiceDataUrl: '' as string | undefined,
  saveAsFixed: false,
}

export function Tasks() {
  const { state, currentUser, capability, language, createTask, saveTaskTemplate, updateTaskStatus, raiseOverduePenalties, decideReward, removeFollowUp, addTaskComment } = useApp()
  const lang = language
  const t = (key: string) => translate(lang, key)
  const [view, setView] = useState<'board' | 'list'>('board')
  const [typeFilter, setTypeFilter] = useState<'all' | TaskType>('all')
  const workerView = capability === 'worker'
  const [mineOnly, setMineOnly] = useState(workerView)
  const [modal, setModal] = useState(false)
  const [fixedModal, setFixedModal] = useState(false)
  const [fixedForm, setFixedForm] = useState({
    title: '',
    description: '',
    type: 'general' as TaskType,
    activity: 'general' as TaskActivity,
    recipeId: '',
  })
  const [statusNote, setStatusNote] = useState('')
  const [detail, setDetail] = useState<Task | null>(null)
  const [comment, setComment] = useState('')
  const [commentImage, setCommentImage] = useState<string>()
  const [commentVoice, setCommentVoice] = useState<string>()
  const [form, setForm] = useState(emptyForm)
  const recorder = useRef<MediaRecorder | null>(null)
  const [recording, setRecording] = useState<'task' | 'comment' | null>(null)

  const canCreate = currentUser && ['admin', 'supervisor'].includes(capability)
  const isAdmin = capability === 'admin'
  const myWorker = state.workers.find((w) => w.userId === currentUser?.id)
  const workers = state.workers.filter((w) => w.active)

  useEffect(() => {
    raiseOverduePenalties()
  }, [raiseOverduePenalties])

  const tasks = useMemo(() => {
    return state.tasks.filter((task) => {
      if (typeFilter !== 'all' && task.type !== typeFilter) return false
      if (workerView || mineOnly) {
        const ids = taskAssignees(task)
        if (capability === 'worker') return !!myWorker && ids.includes(myWorker.id)
        return (!!myWorker && ids.includes(myWorker.id)) || task.creatorId === currentUser?.id
      }
      return true
    })
  }, [state.tasks, typeFilter, mineOnly, workerView, currentUser, capability, myWorker])

  function names(ids: string[]) {
    if (!ids.length) return t('unassigned')
    return ids.map((id) => state.workers.find((w) => w.id === id)?.name ?? id).join(', ')
  }

  function applyTemplate(id: string) {
    if (!id) {
      setForm({ ...emptyForm })
      return
    }
    const template = state.taskTemplates.find((item) => item.id === id)
    if (!template) return
    setForm({
      ...emptyForm,
      templateId: template.id,
      title: template.title,
      description: template.description,
      type: template.type,
      activity: template.activity,
      relatedItemId: template.relatedItemId ?? '',
      recipeId: template.recipeId ?? '',
    })
  }

  function readImage(file: File, onDone: (dataUrl: string) => void) {
    const reader = new FileReader()
    reader.onload = () => onDone(String(reader.result))
    reader.readAsDataURL(file)
  }

  async function toggleRecord(target: 'task' | 'comment') {
    if (recording) {
      recorder.current?.stop()
      setRecording(null)
      return
    }
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true })
    const media = new MediaRecorder(stream)
    const chunks: Blob[] = []
    media.ondataavailable = (event) => {
      if (event.data.size) chunks.push(event.data)
    }
    media.onstop = () => {
      stream.getTracks().forEach((track) => track.stop())
      const blob = new Blob(chunks, { type: media.mimeType || 'audio/webm' })
      const reader = new FileReader()
      reader.onload = () => {
        const dataUrl = String(reader.result)
        if (target === 'task') setForm((current) => ({ ...current, voiceDataUrl: dataUrl }))
        else setCommentVoice(dataUrl)
      }
      reader.readAsDataURL(blob)
    }
    recorder.current = media
    media.start()
    setRecording(target)
  }

  function onCreate(e: FormEvent) {
    e.preventDefault()
    const followUps = form.followUps.filter((step) => step.title.trim())
    createTask({
      title: form.title,
      description: form.description,
      type: form.type,
      assigneeIds: form.assigneeIds,
      activity: form.activity,
      relatedItemId: form.relatedItemId || undefined,
      dueDate: form.dueDate ? new Date(form.dueDate).toISOString() : undefined,
      followUps,
      templateId: form.templateId || undefined,
      recipeId: form.recipeId || undefined,
      imageDataUrl: form.imageDataUrl,
      voiceDataUrl: form.voiceDataUrl,
    })
    if (form.saveAsFixed) {
      saveTaskTemplate({
        title: form.title,
        description: form.description,
        type: form.type,
        activity: form.activity,
        recipeId: form.recipeId || undefined,
        relatedItemId: form.relatedItemId || undefined,
      })
    }
    setModal(false)
    setForm(emptyForm)
  }

  function toggleAssignee(id: string) {
    setForm((current) => ({
      ...current,
      assigneeIds: current.assigneeIds.includes(id)
        ? current.assigneeIds.filter((item) => item !== id)
        : [...current.assigneeIds, id],
    }))
  }

  const liveDetail = detail ? state.tasks.find((task) => task.id === detail.id) ?? detail : null
  const children = liveDetail ? state.tasks.filter((task) => task.parentTaskId === liveDetail.id) : []

  return (
    <div className="stack">
      {isAdmin && state.tasks.some((task) => rewardWaiting(task)) && (
        <section className="panel panel-pad">
          <h3 style={{ marginTop: 0 }}>Bonus and penalty review</h3>
          <p className="muted" style={{ marginTop: 0 }}>Approve or reject each person on the task.</p>
          <div className="stack">
            {state.tasks
              .filter((task) => rewardWaiting(task))
              .map((task) => {
                const decisions = rewardDecisions(task)
                return (
                  <div key={task.id} className="stack">
                    <div className="toolbar">
                      <strong>{task.title}</strong>
                      <span className="chip">
                        {task.reward!.kind} · {state.settings.currency} {task.reward!.amount}
                      </span>
                    </div>
                    {decisions.map((decision) => {
                      const name = state.workers.find((worker) => worker.id === decision.workerId)?.name ?? decision.workerId
                      return (
                        <div key={decision.workerId} className="toolbar">
                          <span>{name}</span>
                          {decision.status === 'pending' ? (
                            <>
                              <button className="btn btn-primary btn-sm" onClick={() => decideReward(task.id, 'approved', decision.workerId)}>Approve</button>
                              <button className="btn btn-ghost btn-sm" onClick={() => decideReward(task.id, 'rejected', decision.workerId)}>Reject</button>
                            </>
                          ) : (
                            <span className="chip">{decision.status}</span>
                          )}
                        </div>
                      )
                    })}
                    {!decisions.length && (
                      <div className="toolbar">
                        <span className="muted">No person is assigned</span>
                        <button className="btn btn-primary btn-sm" onClick={() => decideReward(task.id, 'approved')}>Approve</button>
                        <button className="btn btn-ghost btn-sm" onClick={() => decideReward(task.id, 'rejected')}>Reject</button>
                      </div>
                    )}
                  </div>
                )
              })}
          </div>
        </section>
      )}
      <div className="toolbar">
        <select className="select" value={typeFilter} onChange={(e) => setTypeFilter(e.target.value as typeof typeFilter)}>
          <option value="all">{t('allTypes')}</option>
          <option value="production">{t('production')}</option>
          <option value="inventory">{t('inventoryType')}</option>
          <option value="general">{t('general')}</option>
        </select>
        {!workerView && (
          <button className={`btn btn-sm ${mineOnly ? 'btn-accent' : 'btn-ghost'}`} onClick={() => setMineOnly((v) => !v)}>
            {t('myTasks')}
          </button>
        )}
        <div style={{ marginLeft: 'auto', display: 'flex', gap: 8 }}>
          <button className={`btn btn-sm ${view === 'board' ? 'btn-primary' : 'btn-ghost'}`} onClick={() => setView('board')}>
            <LayoutGrid size={15} /> {t('board')}
          </button>
          <button className={`btn btn-sm ${view === 'list' ? 'btn-primary' : 'btn-ghost'}`} onClick={() => setView('list')}>
            <List size={15} /> {t('list')}
          </button>
          {canCreate && (
            <>
              <button className="btn btn-ghost" onClick={() => setFixedModal(true)}>
                <Plus size={16} /> {t('addFixed')}
              </button>
              <button className="btn btn-primary" onClick={() => setModal(true)}>
                <Plus size={16} /> {t('newTask')}
              </button>
            </>
          )}
        </div>
      </div>

      {view === 'board' ? (
        <div className="kanban">
          {columns.map((col) => (
            <div className="kanban-col" key={col}>
              <h3>
                {statusLabel(col)} · {tasks.filter((task) => task.status === col).length}
              </h3>
              {tasks
                .filter((task) => task.status === col)
                .map((task) => (
                  <div className="task-card" key={task.id} onClick={() => setDetail(task)}>
                    <h4>{task.title}</h4>
                    <div className="chips">
                      <span className="chip">{task.type}</span>
                      <span className="chip">{task.activity ?? 'general'}</span>
                      {task.reward && <span className="chip">{task.reward.kind} · {rewardLabel(task)}</span>}
                      {(task.followUps?.length ?? 0) > 0 && <span className="chip">+{task.followUps!.length}</span>}
                    </div>
                    <div className="muted" style={{ fontSize: '0.78rem', marginTop: 8 }}>
                      {names(taskAssignees(task))}
                      {task.dueDate ? ` · ${t('due')} ${format(new Date(task.dueDate), 'dd MMM HH:mm')}` : ''}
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
                  <th>{t('title')}</th>
                  <th>{t('type')}</th>
                  <th>{t('activity')}</th>
                  <th>{t('assignees')}</th>
                  <th>{t('status')}</th>
                  <th>{t('dueDateTime')}</th>
                </tr>
              </thead>
              <tbody>
                {tasks.map((task) => (
                  <tr key={task.id} style={{ cursor: 'pointer' }} onClick={() => setDetail(task)}>
                    <td style={{ fontWeight: 600 }}>{task.title}</td>
                    <td>{task.type}</td>
                    <td>{task.activity ?? 'general'}</td>
                    <td>{names(taskAssignees(task))}</td>
                    <td>{statusLabel(task.status)}</td>
                    <td>{task.dueDate ? format(new Date(task.dueDate), 'dd MMM yyyy HH:mm') : '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      <Modal open={fixedModal} title={t('addFixed')} onClose={() => setFixedModal(false)}>
        <form
          className="form-grid"
          onSubmit={(e) => {
            e.preventDefault()
            saveTaskTemplate(fixedForm)
            setFixedModal(false)
            setFixedForm({ title: '', description: '', type: 'general', activity: 'general', recipeId: '' })
          }}
        >
          <div className="full">
            <label className="label">{t('title')}</label>
            <input className="field" style={{ width: '100%' }} required value={fixedForm.title} onChange={(e) => setFixedForm({ ...fixedForm, title: e.target.value })} />
          </div>
          <div className="full">
            <label className="label">{t('description')}</label>
            <textarea className="textarea" required value={fixedForm.description} onChange={(e) => setFixedForm({ ...fixedForm, description: e.target.value })} />
          </div>
          <div>
            <label className="label">{t('activity')}</label>
            <select className="select" style={{ width: '100%' }} value={fixedForm.activity} onChange={(e) => setFixedForm({ ...fixedForm, activity: e.target.value as TaskActivity })}>
              <option value="general">{t('activityGeneral')}</option>
              <option value="inventory">{t('activityInventory')}</option>
              <option value="testing">{t('activityTesting')}</option>
            </select>
          </div>
          <div className="full">
            <label className="label">Recipe</label>
            <select className="select" style={{ width: '100%' }} value={fixedForm.recipeId} onChange={(e) => setFixedForm({ ...fixedForm, recipeId: e.target.value })}>
              <option value="">No materials</option>
              {state.recipes.map((recipe) => (
                <option key={recipe.id} value={recipe.id}>{recipe.name}</option>
              ))}
            </select>
          </div>
          <div className="full" style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
            <button type="button" className="btn btn-ghost" onClick={() => setFixedModal(false)}>{t('cancel')}</button>
            <button className="btn btn-primary" type="submit">{t('addFixed')}</button>
          </div>
        </form>
      </Modal>

      <Modal open={modal} title={t('newTask')} onClose={() => setModal(false)}>
        <form className="form-grid" onSubmit={onCreate}>
          <div className="full">
            <label className="label">{t('fixedTasks')}</label>
            <select className="select" style={{ width: '100%' }} value={form.templateId} onChange={(e) => applyTemplate(e.target.value)}>
              <option value="">{t('blankTask')}</option>
              {state.taskTemplates.map((template) => (
                <option key={template.id} value={template.id}>
                  {template.title}
                </option>
              ))}
            </select>
          </div>
          <div className="full">
            <label className="label">{t('title')}</label>
            <input className="field" style={{ width: '100%' }} required value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} />
          </div>
          <div className="full">
            <label className="label">{t('description')}</label>
            <textarea className="textarea" required value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
          </div>
          <div>
            <label className="label">{t('type')}</label>
            <select className="select" style={{ width: '100%' }} value={form.type} onChange={(e) => setForm({ ...form, type: e.target.value as TaskType })}>
              <option value="production">{t('production')}</option>
              <option value="inventory">{t('inventoryType')}</option>
              <option value="general">{t('general')}</option>
            </select>
          </div>
          <div>
            <label className="label">{t('activity')}</label>
            <select className="select" style={{ width: '100%' }} value={form.activity} onChange={(e) => setForm({ ...form, activity: e.target.value as TaskActivity })}>
              <option value="general">{t('activityGeneral')}</option>
              <option value="inventory">{t('activityInventory')}</option>
              <option value="testing">{t('activityTesting')}</option>
            </select>
          </div>
          <div>
            <label className="label">{t('dueDateTime')}</label>
            <input className="field" style={{ width: '100%' }} type="datetime-local" value={form.dueDate} onChange={(e) => setForm({ ...form, dueDate: e.target.value })} />
          </div>
          <div className="full">
            <label className="label">Recipe</label>
            <select className="select" style={{ width: '100%' }} value={form.recipeId} onChange={(e) => setForm({ ...form, recipeId: e.target.value })}>
              <option value="">No materials</option>
              {state.recipes.map((recipe) => (
                <option key={recipe.id} value={recipe.id}>{recipe.name} — {recipe.outputName}</option>
              ))}
            </select>
            {state.recipes.find((recipe) => recipe.id === form.recipeId) && (
              <RecipeTable recipe={state.recipes.find((recipe) => recipe.id === form.recipeId)!} />
            )}
          </div>
          {form.activity === 'inventory' && (
            <div className="full">
              <label className="label">{t('relatedItem')}</label>
              <select className="select" style={{ width: '100%' }} value={form.relatedItemId} onChange={(e) => setForm({ ...form, relatedItemId: e.target.value })}>
                <option value="">{t('none')}</option>
                {state.items.map((item) => (
                  <option key={item.id} value={item.id}>{item.sku} — {item.name}</option>
                ))}
              </select>
            </div>
          )}
          <div className="full">
            <label className="label">{t('assignees')}</label>
            <div className="chips">
              {workers.map((worker) => (
                <label key={worker.id} className="chip" style={{ cursor: 'pointer' }}>
                  <input
                    type="checkbox"
                    checked={form.assigneeIds.includes(worker.id)}
                    onChange={() => toggleAssignee(worker.id)}
                  />{' '}
                  {worker.name}
                </label>
              ))}
            </div>
          </div>
          <div className="full">
            <label className="label">{t('followUps')}</label>
            {form.followUps.map((step, index) => (
              <div key={index} className="form-grid" style={{ marginBottom: 8 }}>
                <input
                  className="field"
                  placeholder={t('stepTitle')}
                  value={step.title}
                  onChange={(e) => {
                    const followUps = [...form.followUps]
                    followUps[index] = { ...step, title: e.target.value }
                    setForm({ ...form, followUps })
                  }}
                />
                <select
                  className="select"
                  value={step.activity}
                  onChange={(e) => {
                    const followUps = [...form.followUps]
                    followUps[index] = { ...step, activity: e.target.value as TaskActivity }
                    setForm({ ...form, followUps })
                  }}
                >
                  <option value="general">{t('activityGeneral')}</option>
                  <option value="inventory">{t('activityInventory')}</option>
                  <option value="testing">{t('activityTesting')}</option>
                </select>
                <select
                  className="select"
                  value={step.templateId ?? ''}
                  onChange={(e) => {
                    const template = state.taskTemplates.find((item) => item.id === e.target.value)
                    const followUps = [...form.followUps]
                    followUps[index] = template
                      ? {
                          ...step,
                          templateId: template.id,
                          title: template.title,
                          description: template.description,
                          activity: template.activity,
                          recipeId: template.recipeId,
                        }
                      : { ...step, templateId: undefined }
                    setForm({ ...form, followUps })
                  }}
                >
                  <option value="">Custom step</option>
                  {state.taskTemplates.map((template) => (
                    <option key={template.id} value={template.id}>{template.title}</option>
                  ))}
                </select>
                <select
                  className="select"
                  value={step.recipeId ?? ''}
                  onChange={(e) => {
                    const followUps = [...form.followUps]
                    followUps[index] = { ...step, recipeId: e.target.value || undefined }
                    setForm({ ...form, followUps })
                  }}
                >
                  <option value="">No materials</option>
                  {state.recipes.map((recipe) => (
                    <option key={recipe.id} value={recipe.id}>{recipe.name}</option>
                  ))}
                </select>
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  onClick={() => setForm({ ...form, followUps: form.followUps.filter((_, i) => i !== index) })}
                >
                  {t('removeStep')}
                </button>
                <div className="chips" style={{ gridColumn: '1 / -1' }}>
                  {workers.map((worker) => (
                    <label key={worker.id} className="chip" style={{ cursor: 'pointer' }}>
                      <input
                        type="checkbox"
                        checked={step.assigneeIds.includes(worker.id)}
                        onChange={() => {
                          const followUps = [...form.followUps]
                          const assigneeIds = step.assigneeIds.includes(worker.id)
                            ? step.assigneeIds.filter((id) => id !== worker.id)
                            : [...step.assigneeIds, worker.id]
                          followUps[index] = { ...step, assigneeIds }
                          setForm({ ...form, followUps })
                        }}
                      />{' '}
                      {worker.name}
                    </label>
                  ))}
                </div>
              </div>
            ))}
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={() =>
                setForm({
                  ...form,
                  followUps: [...form.followUps, { title: '', description: '', assigneeIds: form.assigneeIds, activity: 'general' }],
                })
              }
            >
              {t('addStep')}
            </button>
          </div>
          <div className="full" style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <label className="btn btn-ghost btn-sm">
              {t('photo')}
              <input
                type="file"
                accept="image/*"
                hidden
                onChange={(e) => {
                  const file = e.target.files?.[0]
                  if (file) readImage(file, (imageDataUrl) => setForm({ ...form, imageDataUrl }))
                }}
              />
            </label>
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => toggleRecord('task')}>
              {recording === 'task' ? <Square size={14} /> : <Mic size={14} />} {recording === 'task' ? t('stop') : t('voice')}
            </button>
            <label className="chip">
              <input type="checkbox" checked={form.saveAsFixed} onChange={(e) => setForm({ ...form, saveAsFixed: e.target.checked })} /> {t('saveFixed')}
            </label>
          </div>
          {form.imageDataUrl && <img src={form.imageDataUrl} alt="" style={{ maxWidth: 160, borderRadius: 8 }} />}
          {form.voiceDataUrl && <audio controls src={form.voiceDataUrl} />}
          <div className="full" style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
            <button type="button" className="btn btn-ghost" onClick={() => setModal(false)}>{t('cancel')}</button>
            <button className="btn btn-primary" type="submit">{t('createTask')}</button>
          </div>
        </form>
      </Modal>

      <Modal open={!!liveDetail} title={liveDetail?.title ?? t('tasks')} onClose={() => setDetail(null)}>
        {liveDetail && (
          <div className="stack">
            <p style={{ margin: 0 }}>{liveDetail.description}</p>
            <div className="chips">
              <span className="chip">{liveDetail.type}</span>
              <span className="chip">{liveDetail.activity ?? 'general'}</span>
              <span className="chip">{names(taskAssignees(liveDetail))}</span>
              {liveDetail.reward && (
                <span className="chip">
                  {liveDetail.reward.kind} · {rewardLabel(liveDetail)} · {state.settings.currency} {liveDetail.reward.amount}
                </span>
              )}
              {liveDetail.dueDate && <span className="chip">{format(new Date(liveDetail.dueDate), 'dd MMM yyyy HH:mm')}</span>}
            </div>
            {liveDetail.reward && rewardDecisions(liveDetail).length > 0 && (
              <div className="stack">
                {rewardDecisions(liveDetail).map((decision) => (
                  <div key={decision.workerId} className="toolbar">
                    <span>{state.workers.find((worker) => worker.id === decision.workerId)?.name ?? decision.workerId}</span>
                    <span className="chip">{liveDetail.reward!.kind} · {decision.status}</span>
                  </div>
                ))}
              </div>
            )}
            {liveDetail.imageDataUrl && <img src={liveDetail.imageDataUrl} alt="" style={{ maxWidth: '100%', borderRadius: 12 }} />}
            {liveDetail.voiceDataUrl && <audio controls src={liveDetail.voiceDataUrl} />}
            {state.recipes.find((recipe) => recipe.id === liveDetail.recipeId) && (
              <div>
                <h4 style={{ margin: '0 0 8px' }}>
                  Recipe · {state.recipes.find((recipe) => recipe.id === liveDetail.recipeId)!.name}
                </h4>
                <RecipeTable recipe={state.recipes.find((recipe) => recipe.id === liveDetail.recipeId)!} />
              </div>
            )}
            {(liveDetail.followUps?.length ?? 0) > 0 && (
              <div>
                <strong>{t('followUps')}</strong>
                <ol>
                  {liveDetail.followUps!.map((step, index) => (
                    <li key={index}>
                      {step.title}
                      {step.recipeId ? ` · ${state.recipes.find((recipe) => recipe.id === step.recipeId)?.name ?? 'recipe'}` : ''}
                      {' · opens after this task is done'}
                      {canCreate && (
                        <button type="button" className="btn btn-ghost btn-sm" onClick={() => removeFollowUp(liveDetail.id, index)}>
                          {t('removeStep')}
                        </button>
                      )}
                    </li>
                  ))}
                </ol>
              </div>
            )}
            {children.length > 0 && (
              <div className="muted">
                {children.map((child) => child.title).join(' → ')}
              </div>
            )}
            <div className="toolbar">
              {columns.map((status) => (
                <button
                  key={status}
                  className={`btn btn-sm ${liveDetail.status === status ? 'btn-primary' : 'btn-ghost'}`}
                  onClick={() => {
                    const message = updateTaskStatus(liveDetail.id, status)
                    setStatusNote(message ?? '')
                  }}
                >
                  {statusLabel(status)}
                </button>
              ))}
            </div>
            {statusNote && <p className="alert-banner">{statusNote}</p>}
            <div>
              <h4 style={{ margin: '0 0 8px' }}>{t('comments')}</h4>
              {liveDetail.comments.map((entry) => (
                <div key={entry.id} style={{ marginBottom: 8 }}>
                  <strong>{state.users.find((user) => user.id === entry.userId)?.name}</strong>
                  {entry.text && <div>{entry.text}</div>}
                  {entry.imageDataUrl && <img src={entry.imageDataUrl} alt="" style={{ maxWidth: 220, borderRadius: 8 }} />}
                  {entry.voiceDataUrl && <audio controls src={entry.voiceDataUrl} />}
                  <div className="muted" style={{ fontSize: '0.75rem' }}>
                    {formatDistanceToNow(new Date(entry.createdAt), { addSuffix: true })}
                  </div>
                </div>
              ))}
              <div className="toolbar">
                <input className="field" style={{ flex: 1 }} placeholder={t('commentPh')} value={comment} onChange={(e) => setComment(e.target.value)} />
                <label className="btn btn-ghost btn-sm">
                  {t('photo')}
                  <input type="file" accept="image/*" hidden onChange={(e) => {
                    const file = e.target.files?.[0]
                    if (file) readImage(file, setCommentImage)
                  }} />
                </label>
                <button type="button" className="btn btn-ghost btn-sm" onClick={() => toggleRecord('comment')}>
                  {recording === 'comment' ? t('stop') : t('voice')}
                </button>
                <button
                  className="btn btn-primary btn-sm"
                  onClick={() => {
                    addTaskComment(liveDetail.id, comment, { imageDataUrl: commentImage, voiceDataUrl: commentVoice })
                    setComment('')
                    setCommentImage(undefined)
                    setCommentVoice(undefined)
                  }}
                >
                  {t('post')}
                </button>
              </div>
            </div>
            <div>
              <h4 style={{ margin: '0 0 8px' }}>{t('history')}</h4>
              <div className="timeline">
                {liveDetail.history.map((entry, idx) => (
                  <div className="timeline-item" key={idx}>
                    <div className="timeline-dot" />
                    <div>
                      <div>{entry.text}</div>
                      <div className="muted" style={{ fontSize: '0.75rem' }}>
                        {state.users.find((user) => user.id === entry.userId)?.name} · {format(new Date(entry.at), 'dd MMM HH:mm')}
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
