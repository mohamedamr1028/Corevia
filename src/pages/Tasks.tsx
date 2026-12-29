import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react'
import { format } from 'date-fns'
import { ar as arLocale, enUS } from 'date-fns/locale'
import { Archive, FileText, LayoutGrid, List, Mic, Plus, Square } from 'lucide-react'
import { Modal } from '../components/Modal'
// Hidden for now until tasks are integrated with the BOM: Recipe table
// import { RecipeTable } from '../components/RecipeTable'
import { translate } from '../i18n'
import { useApp } from '../store/AppContext'
import { onPayroll } from '../lib/permissions'
import { uid, canMoveTask, isWeeklyArchived, taskManagers, formatEGP, personAmount, rewardDecisions, rewardLabel, rewardWaiting, statusLabel, taskAssignees, taskFinishedAt, taskHasStarted } from '../lib/utils'
import type { Subtask, Task, TaskActivity, TaskFile, TaskFollowUp, TaskStatus, TaskType } from '../types'

const columns: TaskStatus[] = ['todo', 'in_progress', 'blocked', 'done']

function taskPhotos(task?: { attachments?: string[]; imageDataUrl?: string }) {
  if (task?.attachments?.length) return task.attachments
  return task?.imageDataUrl ? [task.imageDataUrl] : []
}

function taskVoices(task?: { voiceMemos?: string[]; voiceDataUrl?: string }) {
  if (task?.voiceMemos?.length) return task.voiceMemos
  return task?.voiceDataUrl ? [task.voiceDataUrl] : []
}

function historyText(text: string, lang: 'en' | 'ar') {
  return text.replace(/^Status → ([a-z_]+)/, (_, status: string) => `Status → ${statusLabel(status, lang)}`)
}

function dayAndTime(iso: string, lang: 'en' | 'ar') {
  const date = new Date(iso)
  const locale = lang === 'ar' ? arLocale : enUS
  return {
    day: format(date, 'd MMM', { locale }),
    time: format(date, 'h:mm a', { locale }),
  }
}

function When({ label, iso, lang }: { label: string; iso: string; lang: 'en' | 'ar' }) {
  const when = dayAndTime(iso, lang)
  return (
    <span className="task-when-item">
      <span className="muted">{label}</span>
      <bdi className="chip">{when.day}</bdi>
      <bdi className="chip">{when.time}</bdi>
    </span>
  )
}

function toLocalInput(iso?: string) {
  if (!iso) return ''
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return ''
  const pad = (value: number) => String(value).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`
}

const halfHours = Array.from({ length: 48 }, (_, index) => {
  const hour = Math.floor(index / 2)
  const minute = index % 2 === 0 ? 0 : 30
  return {
    value: `${String(hour).padStart(2, '0')}:${minute === 0 ? '00' : '30'}`,
    label: format(new Date(2000, 0, 1, hour, minute), 'h:mm a'),
  }
})

function snapClock(time: string) {
  const [hourText, minuteText] = time.split(':')
  const hour = Number(hourText)
  const minute = Number(minuteText)
  if (!Number.isFinite(hour) || !Number.isFinite(minute)) return ''
  const date = new Date(2000, 0, 1, hour, minute, 0, 0)
  if (minute !== 0 && minute !== 30) {
    if (minute < 15) date.setMinutes(0)
    else if (minute < 45) date.setMinutes(30)
    else date.setHours(date.getHours() + 1, 0, 0, 0)
  }
  return `${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`
}

function splitDue(value?: string) {
  if (!value) return { date: '', time: '' }
  const [date, time = ''] = value.split('T')
  return { date, time: time ? snapClock(time.slice(0, 5)) : '' }
}

function amountValue(lines: { workerId: string; amount: number }[] | undefined, workerId: string) {
  const amount = personAmount(lines, workerId)
  return amount > 0 ? String(amount) : ''
}

function setAmount(lines: { workerId: string; amount: number }[] | undefined, workerId: string, raw: string) {
  const amount = Number(raw)
  const rest = (lines ?? []).filter((line) => line.workerId !== workerId)
  return amount > 0 ? [...rest, { workerId, amount }] : rest
}

function readImage(file: File, onDone: (dataUrl: string) => void) {
  const reader = new FileReader()
  reader.onload = () => {
    const original = String(reader.result)
    const img = new Image()
    img.onload = () => {
      const max = 1280
      const scale = Math.min(1, max / Math.max(img.width, img.height))
      const canvas = document.createElement('canvas')
      canvas.width = Math.max(1, Math.round(img.width * scale))
      canvas.height = Math.max(1, Math.round(img.height * scale))
      const ctx = canvas.getContext('2d')
      if (!ctx) {
        onDone(original)
        return
      }
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height)
      onDone(canvas.toDataURL('image/jpeg', 0.72))
    }
    img.onerror = () => onDone('')
    img.src = original
  }
  reader.readAsDataURL(file)
}

const MAX_PDF = 10 * 1024 * 1024

function fileAuth() {
  return { Authorization: `Bearer ${sessionStorage.getItem('corevia-token') ?? ''}` }
}

/** Sends a PDF to the server. Returns the saved file, or the key of the message to show. */
async function uploadPdf(file: File): Promise<TaskFile | string> {
  if (file.type !== 'application/pdf' && !/\.pdf$/i.test(file.name)) return 'pdfOnly'
  if (file.size > MAX_PDF) return 'pdfTooBig'
  try {
    const res = await fetch('/api/files', { method: 'POST', headers: { ...fileAuth(), 'Content-Type': 'application/pdf' }, body: file })
    if (res.status === 415) return 'pdfOnly'
    if (res.status === 413) return 'pdfTooBig'
    if (!res.ok) return 'pdfFailed'
    const body = (await res.json()) as { id: string; size: number }
    return { id: body.id, name: file.name.slice(0, 120), size: body.size }
  } catch {
    return 'pdfFailed'
  }
}

/** Opens a task's PDF in a new tab. The tab is opened first so phones do not block it. */
async function openPdf(file: TaskFile): Promise<boolean> {
  const tab = window.open('', '_blank')
  try {
    const res = await fetch(`/api/files/${file.id}`, { headers: fileAuth() })
    if (!res.ok) throw new Error('missing')
    const link = URL.createObjectURL(await res.blob())
    if (tab) tab.location.href = link
    else {
      const anchor = document.createElement('a')
      anchor.href = link
      anchor.download = file.name
      anchor.click()
    }
    setTimeout(() => URL.revokeObjectURL(link), 5 * 60000)
    return true
  } catch {
    tab?.close()
    return false
  }
}

function PdfPick({ label, busy, onFile }: { label: string; busy?: boolean; onFile: (file: File) => void }) {
  return (
    <label className="btn btn-ghost btn-sm file-btn" aria-disabled={busy}>
      <FileText size={14} /> {label}
      <input
        type="file"
        accept="application/pdf,.pdf"
        disabled={busy}
        onChange={(e) => {
          const file = e.target.files?.[0]
          e.target.value = ''
          if (file) onFile(file)
        }}
      />
    </label>
  )
}

function PhotoPick({ label, multiple, onFiles }: { label: string; multiple?: boolean; onFiles: (files: File[]) => void }) {
  return (
    <label className="btn btn-ghost btn-sm file-btn">
      {label}
      <input
        type="file"
        accept="image/*"
        multiple={multiple}
        onChange={(e) => {
          const files = [...(e.target.files ?? [])]
          e.target.value = ''
          if (files.length) onFiles(files)
        }}
      />
    </label>
  )
}

const emptyForm = {
  title: '',
  description: '',
  type: 'general' as TaskType,
  assigneeIds: [] as string[],
  activity: 'general' as TaskActivity,
  relatedItemId: '',
  startDate: '',
  startTime: '',
  dueDate: '',
  dueTime: '',
  managerIds: [] as string[],
  bonuses: [] as { workerId: string; amount: number }[],
  penalties: [] as { workerId: string; amount: number }[],
  followUps: [] as TaskFollowUp[],
  subtasks: [] as Subtask[],
  templateId: '',
  recipeId: '',
  attachments: [] as string[],
  files: [] as TaskFile[],
  voiceMemos: [] as string[],
}

export function Tasks() {
  const { state, currentUser, capability, language, createTask, updateTask, saveTaskTemplate, updateTaskStatus, addTaskAttachment, addTaskFile, raiseOverduePenalties, archiveWeeklyDoneTasks, decideReward, undoReward, addHelperBonus, addMissingSupply, addTaskComment, toggleSubtask, extendDeadline, removeFollowUp } = useApp()
  const lang = language
  const t = (key: string) => translate(lang, key)
  const [view, setView] = useState<'board' | 'list' | 'archive'>('board')
  // Someone who sees every task (an admin, a CEO, a supervisor) can narrow the page to the tasks on them.
  const [mineOnly, setMineOnly] = useState(() => localStorage.getItem('tasksMineOnly') === '1')
  const [typeFilter] = useState<'all' | TaskType>('all') // setTypeFilter returns with the type filter
  const workerView = capability === 'worker'
  const [modal, setModal] = useState(false)
  const [editingId, setEditingId] = useState<string | null>(null)
  const savedForm = useRef('')
  const [savedAt, setSavedAt] = useState(0)
  const editingTask = editingId ? state.tasks.find((task) => task.id === editingId) : undefined
  const [fixedModal, setFixedModal] = useState(false)
  const [fixedForm, setFixedForm] = useState({
    title: '',
    description: '',
    type: 'general' as TaskType,
    activity: 'general' as TaskActivity,
    recipeId: '',
    subtasks: [] as Subtask[],
    followUps: [] as TaskFollowUp[],
  })
  const [statusNote, setStatusNote] = useState('')
  // Amounts the admin has typed over the planned ones while reviewing, by task, person and kind.
  const [reviewAmounts, setReviewAmounts] = useState<Record<string, string>>({})
  const [extendTo, setExtendTo] = useState<Record<string, { date: string; time: string }>>({})
  const [extendError, setExtendError] = useState<Record<string, string>>({})
  const [undoError, setUndoError] = useState('')
  const [blockedDraft, setBlockedDraft] = useState({ name: '', quantity: '' })
  const [noteDraft, setNoteDraft] = useState('')
  const [blockedError, setBlockedError] = useState('')
  const [helper, setHelper] = useState<Record<string, { workerId: string; amount: string }>>({})
  const [helperError, setHelperError] = useState<Record<string, string>>({})
  const [detail, setDetail] = useState<Task | null>(null)
  const [photoView, setPhotoView] = useState<string | null>(null)
  const [pdfBusy, setPdfBusy] = useState(false)
  const [pdfError, setPdfError] = useState('')

  async function pickPdf(file: File, onSaved: (saved: TaskFile) => void) {
    setPdfError('')
    setPdfBusy(true)
    const saved = await uploadPdf(file)
    setPdfBusy(false)
    if (typeof saved === 'string') setPdfError(t(saved))
    else onSaved(saved)
  }

  async function showPdf(file: TaskFile) {
    setPdfError('')
    if (!(await openPdf(file))) setPdfError(t('pdfOpenFailed'))
  }

  function pdfChips(files: TaskFile[], onRemove?: (id: string) => void) {
    return files.map((file) => (
      <span key={file.id} className="pdf-chip">
        <button type="button" className="pdf-open" onClick={() => showPdf(file)} title={file.name}>
          <FileText size={16} /> <span>{file.name}</span>
        </button>
        {onRemove && (
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => onRemove(file.id)}>{t('remove')}</button>
        )}
      </span>
    ))
  }
  const [moveStatus, setMoveStatus] = useState<TaskStatus | null>(null)
  const [moveNote, setMoveNote] = useState('')
  const [movePhotos, setMovePhotos] = useState<string[]>([])
  const [moveVoices, setMoveVoices] = useState<string[]>([])
  const [moveSupplies, setMoveSupplies] = useState<{ name: string; quantity: string }[]>([])
  const [supplyDraft, setSupplyDraft] = useState({ name: '', quantity: '' })
  const [form, setForm] = useState(emptyForm)
  const [now, setNow] = useState(() => Date.now())
  const recorder = useRef<MediaRecorder | null>(null)
  const [recording, setRecording] = useState<'task' | 'move' | null>(null)

  const canCreate = currentUser && ['admin', 'supervisor'].includes(capability)
  const isAdmin = capability === 'admin'
  const myWorker = state.workers.find((w) => w.userId === currentUser?.id)
  const workers = state.workers.filter((w) => w.active)
  // CEOs can be given tasks, but they get no bonus or penalty.
  const unpaid = new Set(state.workers.filter((w) => !onPayroll(state.customRoles, state.users, w)).map((w) => w.id))

  useEffect(() => {
    raiseOverduePenalties()
    archiveWeeklyDoneTasks()
  }, [raiseOverduePenalties, archiveWeeklyDoneTasks])

  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 30000)
    return () => window.clearInterval(timer)
  }, [])

  useEffect(() => {
    setMoveStatus(null)
    setMoveNote('')
    setMovePhotos([])
    setMoveVoices([])
    setMoveSupplies([])
    setSupplyDraft({ name: '', quantity: '' })
  }, [detail?.id])

  useEffect(() => {
    setNoteDraft('')
  }, [editingId])

  // Save a moment after the last change, so typing is not saved letter by letter.
  useEffect(() => {
    if (!editingId || !modal) return
    const timer = window.setTimeout(saveEdit, 1200)
    return () => window.clearTimeout(timer)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [form, editingId, modal])

  const tasks = useMemo(() => {
    return state.tasks.filter((task) => {
      const archived = isWeeklyArchived(task)
      if (view === 'archive' ? !archived : archived) return false
      if (capability === 'worker' && !taskHasStarted(task, now)) return false
      if (typeFilter !== 'all' && task.type !== typeFilter) return false
      if (workerView || (mineOnly && myWorker)) return !!myWorker && taskAssignees(task).includes(myWorker.id)
      return true
    })
  }, [state.tasks, typeFilter, workerView, mineOnly, capability, myWorker, view, now])

  function names(ids: string[]) {
    if (!ids.length) return t('unassigned')
    return ids.map((id) => state.workers.find((w) => w.id === id)?.name ?? id).join(', ')
  }

  /** A fixed task's checklist, copied for a new task: new ids, nothing ticked. */
  function freshLines(lines: Subtask[] | undefined): Subtask[] {
    return (lines ?? []).map((line) => ({ id: uid('sub'), title: line.title, done: false }))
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
      subtasks: freshLines(template.subtasks),
      followUps: (template.followUps ?? []).map((step) => ({ ...step, dueDate: '', subtasks: freshLines(step.subtasks) })),
    })
  }

  async function toggleRecord(target: 'task' | 'move') {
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
        if (target === 'task') setForm((current) => ({ ...current, voiceMemos: [...current.voiceMemos, dataUrl] }))
        else setMoveVoices((current) => [...current, dataUrl])
      }
      reader.readAsDataURL(blob)
    }
    recorder.current = media
    media.start()
    setRecording(target)
  }

  function taskPayload() {
    return {
      title: form.title,
      description: form.description,
      type: form.type,
      assigneeIds: form.assigneeIds,
      activity: form.activity,
      relatedItemId: form.relatedItemId || undefined,
      startDate: form.startDate ? new Date(`${form.startDate}T${form.startTime || '00:00'}`).toISOString() : undefined,
      // A date with no time means the end of that day.
      dueDate: form.dueDate ? new Date(`${form.dueDate}T${form.dueTime || '23:59'}`).toISOString() : undefined,
      managerIds: form.managerIds.length ? form.managerIds : undefined,
      bonuses: form.bonuses.filter((line) => !unpaid.has(line.workerId)),
      penalties: form.penalties.filter((line) => !unpaid.has(line.workerId)),
      subtasks: form.subtasks,
      followUps: form.followUps
        .filter((step) => step.title.trim())
        .map((step) => ({
          ...step,
          description: step.description ?? '',
          dueDate: step.dueDate ? new Date(step.dueDate.includes('T') ? step.dueDate : `${step.dueDate}T23:59`).toISOString() : undefined,
        })),
      templateId: form.templateId || undefined,
      recipeId: form.recipeId || undefined,
      attachments: form.attachments,
      files: form.files,
      voiceMemos: form.voiceMemos,
    }
  }

  /** Editing saves by itself: write the form to the task if anything changed since the last save. */
  function saveEdit() {
    if (!editingId || !form.title.trim()) return
    const snapshot = JSON.stringify(form)
    if (snapshot === savedForm.current) return
    updateTask(editingId, taskPayload())
    savedForm.current = snapshot
    setSavedAt(Date.now())
  }

  function closeForm() {
    saveEdit()
    const reopen = editingId
    setModal(false)
    setForm(emptyForm)
    setEditingId(null)
    if (reopen) {
      const task = state.tasks.find((item) => item.id === reopen)
      if (task) setDetail(task)
    }
  }

  function resetSaved() {
    setSavedAt(0)
  }

  function openEdit(task: Task) {
    resetSaved()
    const next = {
      title: task.title,
      description: task.description,
      type: task.type,
      assigneeIds: taskAssignees(task),
      activity: task.activity ?? 'general',
      relatedItemId: task.relatedItemId ?? '',
      ...(() => {
        const start = splitDue(toLocalInput(task.startDate))
        const due = splitDue(toLocalInput(task.dueDate))
        return { startDate: start.date, startTime: start.time, dueDate: due.date, dueTime: due.time }
      })(),
      managerIds: taskManagers(task),
      bonuses: task.bonuses ?? [],
      penalties: task.penalties ?? [],
      subtasks: task.subtasks ?? [],
      followUps: (task.followUps ?? []).map((step) => ({ ...step, managerIds: taskManagers(step), dueDate: toLocalInput(step.dueDate) })),
      templateId: task.templateId ?? '',
      recipeId: task.recipeId ?? '',
      attachments: taskPhotos(task),
      files: task.files ?? [],
      voiceMemos: taskVoices(task),
    }
    setForm(next)
    savedForm.current = JSON.stringify(next)
    setEditingId(task.id)
    setDetail(null)
    setModal(true)
  }

  function onCreate(e: FormEvent) {
    e.preventDefault()
    const payload = taskPayload()
    if (editingId) {
      saveEdit()
    } else {
      createTask(payload)
    }
    closeForm()
  }

  function toggleAssignee(id: string) {
    setForm((current) => {
      const assigneeIds = current.assigneeIds.includes(id)
        ? current.assigneeIds.filter((item) => item !== id)
        : [...current.assigneeIds, id]
      return {
        ...current,
        assigneeIds,
        managerIds: assigneeIds.length > 1 ? current.managerIds.filter((item) => assigneeIds.includes(item)) : [],
      }
    })
  }

  function tickSubtask(taskId: string, subtaskId: string) {
    const next = toggleSubtask(taskId, subtaskId)
    if (next) setStatusNote(updateTaskStatus(taskId, next, '', {}) ?? '')
  }

  const workerNameOf = (id: string) => state.workers.find((worker) => worker.id === id)?.name ?? id
  const liveDetail = detail ? state.tasks.find((task) => task.id === detail.id) ?? detail : null
  const children = liveDetail ? state.tasks.filter((task) => task.parentTaskId === liveDetail.id) : []

  /** The next steps of a task. A fixed task's steps are bare: people, dates and pay are chosen when a task is made from it. */
  function stepsEditor(steps: TaskFollowUp[], setSteps: (steps: TaskFollowUp[]) => void, baseAssignees: string[], baseType: TaskType, bare: boolean) {
    return (
      <>
            {steps.map((step, index) => (
              <div key={index} className="tf-step form-grid">
                <div className="tf-step-head">
                  <strong>{t('tfStep')} {index + 1}</strong>
                  <button
                    type="button"
                    className="btn btn-ghost btn-sm"
                    onClick={() => setSteps(steps.filter((_, i) => i !== index))}
                  >
                    {t('removeStep')}
                  </button>
                </div>
                <input
                  className="field"
                  style={{ gridColumn: '1 / -1' }}
                  placeholder={t('stepTitle')}
                  value={step.title}
                  onChange={(e) => {
                    const followUps = [...steps]
                    followUps[index] = { ...step, title: e.target.value }
                    setSteps(followUps)
                  }}
                />
                {!bare && (<>
                <label className="label tf-sublabel">{t('dueDateTime')}</label>
                <div className="form-grid" style={{ gridColumn: '1 / -1' }}>
                  <input
                    className="field"
                    type="date"
                    value={splitDue(step.dueDate).date}
                    onChange={(e) => {
                      const followUps = [...steps]
                      const time = splitDue(step.dueDate).time
                      followUps[index] = { ...step, dueDate: e.target.value && time ? `${e.target.value}T${time}` : e.target.value }
                      setSteps(followUps)
                    }}
                  />
                  <select
                    className="select"
                    value={splitDue(step.dueDate).time}
                    onChange={(e) => {
                      const followUps = [...steps]
                      const date = splitDue(step.dueDate).date
                      followUps[index] = { ...step, dueDate: date && e.target.value ? `${date}T${e.target.value}` : date }
                      setSteps(followUps)
                    }}
                  >
                    <option value="">{t('endOfDay')}</option>
                    {halfHours.map((slot) => (
                      <option key={slot.value} value={slot.value}>{slot.label}</option>
                    ))}
                  </select>
                </div>
                </>)}
                <textarea
                  className="textarea"
                  style={{ gridColumn: '1 / -1' }}
                  placeholder={t('description')}
                  value={step.description}
                  onChange={(e) => {
                    const followUps = [...steps]
                    followUps[index] = { ...step, description: e.target.value }
                    setSteps(followUps)
                  }}
                />
                {/* Hidden for now until tasks are integrated with the BOM: Work kind (next step).
                <select
                  className="select"
                  value={step.activity}
                  onChange={(e) => {
                    const followUps = [...steps]
                    followUps[index] = { ...step, activity: e.target.value as TaskActivity }
                    setSteps(followUps)
                  }}
                >
                  <option value="general">{t('activityGeneral')}</option>
                  <option value="inventory">{t('activityInventory')}</option>
                  <option value="testing">{t('activityTesting')}</option>
                </select>
                */}
                {!bare && (
                <select
                  className="select"
                  style={{ gridColumn: '1 / -1' }}
                  value={step.templateId ?? ''}
                  onChange={(e) => {
                    const template = state.taskTemplates.find((item) => item.id === e.target.value)
                    const followUps = [...steps]
                    followUps[index] = template
                      ? {
                          ...step,
                          templateId: template.id,
                          title: template.title,
                          description: template.description,
                          activity: template.activity,
                          recipeId: template.recipeId,
                          subtasks: freshLines(template.subtasks),
                        }
                      : { ...step, templateId: undefined }
                    setSteps(followUps)
                  }}
                >
                  <option value="">Custom step</option>
                  {state.taskTemplates.map((template) => (
                    <option key={template.id} value={template.id}>{template.title}</option>
                  ))}
                </select>
                )}
                {/* Hidden for now until tasks are integrated with the BOM: Recipe (next step).
                <select
                  className="select"
                  value={step.recipeId ?? ''}
                  onChange={(e) => {
                    const followUps = [...steps]
                    followUps[index] = { ...step, recipeId: e.target.value || undefined }
                    setSteps(followUps)
                  }}
                >
                  <option value="">No materials</option>
                  {state.recipes.map((recipe) => (
                    <option key={recipe.id} value={recipe.id}>{recipe.name}</option>
                  ))}
                </select>
                */}
                {!bare && (<>
                <label className="label tf-sublabel">{t('assignees')}</label>
                <div className="chips" style={{ gridColumn: '1 / -1' }}>
                  {workers.map((worker) => (
                    <label key={worker.id} className="pick">
                      <input
                        type="checkbox"
                        checked={step.assigneeIds.includes(worker.id)}
                        onChange={() => {
                          const followUps = [...steps]
                          const assigneeIds = step.assigneeIds.includes(worker.id)
                            ? step.assigneeIds.filter((id) => id !== worker.id)
                            : [...step.assigneeIds, worker.id]
                          followUps[index] = {
                            ...step,
                            assigneeIds,
                            managerIds: assigneeIds.length > 1 ? (step.managerIds ?? []).filter((id) => assigneeIds.includes(id)) : undefined,
                          }
                          setSteps(followUps)
                        }}
                      />{' '}
                      {worker.name}
                    </label>
                  ))}
                </div>
                </>)}
                {step.assigneeIds.length > 1 && (
                  <div className="chips" style={{ gridColumn: '1 / -1' }}>
                    <span className="muted" style={{ alignSelf: 'center' }}>{t('managers')}:</span>
                    {step.assigneeIds.map((id) => (
                      <label key={id} className="pick">
                        <input
                          type="checkbox"
                          checked={(step.managerIds ?? []).includes(id)}
                          onChange={() => {
                            const followUps = [...steps]
                            const current = step.managerIds ?? []
                            followUps[index] = { ...step, managerIds: current.includes(id) ? current.filter((item) => item !== id) : [...current, id] }
                            setSteps(followUps)
                          }}
                        />{' '}
                        {workers.find((worker) => worker.id === id)?.name ?? id}
                      </label>
                    ))}
                  </div>
                )}
                {step.assigneeIds.some((id) => !unpaid.has(id)) && (
                  <div className="stack" style={{ gridColumn: '1 / -1' }}>
                    {step.assigneeIds.filter((id) => !unpaid.has(id)).map((id) => (
                      <div key={id} className="tf-pay">
                        <strong>{workers.find((worker) => worker.id === id)?.name ?? id}</strong>
                        <input
                          className="field"
                          type="number"
                          min={0}
                          placeholder={t('bonus')}
                          value={amountValue(step.bonuses, id)}
                          onChange={(e) => {
                            const followUps = [...steps]
                            followUps[index] = { ...step, bonuses: setAmount(step.bonuses, id, e.target.value) }
                            setSteps(followUps)
                          }}
                        />
                        <input
                          className="field"
                          type="number"
                          min={0}
                          placeholder={t('penalty')}
                          value={amountValue(step.penalties, id)}
                          onChange={(e) => {
                            const followUps = [...steps]
                            followUps[index] = { ...step, penalties: setAmount(step.penalties, id, e.target.value) }
                            setSteps(followUps)
                          }}
                        />
                      </div>
                    ))}
                  </div>
                )}
                <div className="stack" style={{ gridColumn: '1 / -1' }}>
                  <label className="label" style={{ marginBottom: 0 }}>{t('checklist')}</label>
                  {(step.subtasks ?? []).map((line, at) => {
                    const setLines = (subtasks: Subtask[]) => {
                      const followUps = [...steps]
                      followUps[index] = { ...step, subtasks }
                      setSteps(followUps)
                    }
                    const lines = step.subtasks ?? []
                    return (
                      <div key={line.id} style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
                        <input
                          className="field"
                          style={{ flex: '1 1 200px' }}
                          placeholder={t('checklistItem')}
                          value={line.title}
                          maxLength={200}
                          onChange={(e) => setLines(lines.map((item, i) => (i === at ? { ...item, title: e.target.value } : item)))}
                          onKeyDown={(e) => {
                            if (e.key !== 'Enter') return
                            e.preventDefault()
                            if (!line.title.trim()) return
                            setLines([...lines.slice(0, at + 1), { id: uid('sub'), title: '', done: false }, ...lines.slice(at + 1)])
                          }}
                        />
                        {step.assigneeIds.length > 0 && (
                          <select
                            className="select"
                            style={{ width: 150 }}
                            value={line.workerId && step.assigneeIds.includes(line.workerId) ? line.workerId : ''}
                            onChange={(e) => setLines(lines.map((item, i) => (i === at ? { ...item, workerId: e.target.value || undefined } : item)))}
                          >
                            <option value="">{t('anyone')}</option>
                            {step.assigneeIds.map((id) => (
                              <option key={id} value={id}>{workers.find((worker) => worker.id === id)?.name ?? id}</option>
                            ))}
                          </select>
                        )}
                        <button type="button" className="btn btn-ghost btn-sm" onClick={() => setLines(lines.filter((_, i) => i !== at))}>
                          {t('remove')}
                        </button>
                      </div>
                    )
                  })}
                  <div>
                    <button
                      type="button"
                      className="btn btn-ghost btn-sm"
                      onClick={() => {
                        const followUps = [...steps]
                        followUps[index] = { ...step, subtasks: [...(step.subtasks ?? []), { id: uid('sub'), title: '', done: false }] }
                        setSteps(followUps)
                      }}
                    >
                      <Plus size={14} /> {t('addChecklistItem')}
                    </button>
                  </div>
                </div>
              </div>
            ))}
            <div>
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={() => setSteps([...steps, { title: '', description: '', dueDate: '', assigneeIds: bare ? [] : baseAssignees, activity: 'general', type: baseType }])}
            >
              <Plus size={14} /> {t('addStep')}
            </button>
            </div>
      </>
    )
  }

  return (
    <div className="stack">
      {isAdmin && state.tasks.some((task) => rewardWaiting(task)) && (
        <section className="panel review">
          <header className="review-head">
            <div>
              <h3>{t('rewardReview')}</h3>
              <p className="muted">{t('rewardReviewLead')}</p>
            </div>
            <span className="badge warn">{state.tasks.filter((task) => rewardWaiting(task)).length} {t('exWaitingCount')}</span>
          </header>
          <div className="review-list">
            {state.tasks
              .filter((task) => rewardWaiting(task))
              .map((task) => {
                const decisions = rewardDecisions(task)
                const late = task.reward!.kind === 'penalty'
                const currency = state.settings.currency
                return (
                  <article key={task.id} className="review-card">
                    <div className="review-card-head">
                      <div className="review-title">
                        <strong>{task.title}</strong>
                        {task.dueDate && <span className="muted">{t('due')} {format(new Date(task.dueDate), 'dd MMM yyyy HH:mm')}</span>}
                      </div>
                      <span className={`badge ${late ? 'danger' : 'ok'}`}>{late ? t('rwLate') : t('rwOnTime')}</span>
                    </div>
                    {late && !decisions.some((item) => item.status !== 'pending') && (
                      <div className="review-extend">
                        <label htmlFor={`extend-${task.id}`}>{t('rwExtendTo')}</label>
                        <input
                          id={`extend-${task.id}`}
                          className="field"
                          type="date"
                          min={format(new Date(), 'yyyy-MM-dd')}
                          value={extendTo[task.id]?.date ?? ''}
                          onChange={(e) => setExtendTo({ ...extendTo, [task.id]: { date: e.target.value, time: extendTo[task.id]?.time ?? '' } })}
                        />
                        <select
                          className="select"
                          aria-label={t('dueTime')}
                          value={extendTo[task.id]?.time ?? ''}
                          onChange={(e) => setExtendTo({ ...extendTo, [task.id]: { date: extendTo[task.id]?.date ?? '', time: e.target.value } })}
                        >
                          <option value="">{t('dueTime')}</option>
                          {halfHours.map((slot) => (
                            <option
                              key={slot.value}
                              value={slot.value}
                              disabled={extendTo[task.id]?.date === format(new Date(), 'yyyy-MM-dd') && new Date(`${extendTo[task.id].date}T${slot.value}`).getTime() <= Date.now()}
                            >
                              {slot.label}
                            </option>
                          ))}
                        </select>
                        <button
                          type="button"
                          className="btn btn-ghost btn-sm"
                          disabled={!extendTo[task.id]?.date || !extendTo[task.id]?.time}
                          title={t('rwExtendHelp')}
                          onClick={() => {
                            const message = extendDeadline(task.id, new Date(`${extendTo[task.id].date}T${extendTo[task.id].time}`).toISOString())
                            setExtendError({ ...extendError, [task.id]: message ? t(message) : '' })
                            if (!message) setExtendTo({ ...extendTo, [task.id]: { date: '', time: '' } })
                          }}
                        >
                          {t('rwExtend')}
                        </button>
                        {extendError[task.id] && <span className="review-error">{extendError[task.id]}</span>}
                      </div>
                    )}
                    <div className="review-rows">
                      {decisions.map((decision) => {
                        const name = state.workers.find((worker) => worker.id === decision.workerId)?.name ?? decision.workerId
                        const pending = decision.status === 'pending'
                        return (
                          <div key={decision.workerId} className="review-row">
                            <div className="review-person">
                              <span className="avatar" aria-hidden="true">{name.trim().charAt(0).toUpperCase()}</span>
                              <span>{name}</span>
                            </div>
                            {pending ? (
                              <>
                                {(['bonus', 'penalty'] as const).map((kind) => {
                                  const planned = personAmount(kind === 'bonus' ? task.bonuses : task.penalties, decision.workerId)
                                  const suggested = kind === task.reward!.kind ? (decision.amount ?? task.reward!.amount) : planned
                                  const key = `${task.id}|${decision.workerId}|${kind}`
                                  const value = reviewAmounts[key] ?? (suggested > 0 ? String(suggested) : '')
                                  const label = kind === 'bonus' ? t('rwGiveBonus') : t('rwGivePenalty')
                                  return (
                                    <div key={kind} className={`review-option ${kind}${kind === task.reward!.kind ? ' raised' : ''}`}>
                                      <span className="review-option-label">{kind === 'bonus' ? t('rwBonus') : t('rwPenalty')}</span>
                                      <div className="review-amount">
                                        <input
                                          className="field"
                                          type="number"
                                          min={1}
                                          step="any"
                                          aria-label={`${label} ${name}`}
                                          placeholder="0"
                                          value={value}
                                          onChange={(e) => setReviewAmounts({ ...reviewAmounts, [key]: e.target.value })}
                                        />
                                        <span className="muted">{currency}</span>
                                      </div>
                                      <button
                                        type="button"
                                        className={`btn btn-sm ${kind === task.reward!.kind ? 'btn-primary' : 'btn-ghost'}`}
                                        disabled={!(Number(value) > 0)}
                                        onClick={() => decideReward(task.id, 'approved', decision.workerId, kind, Number(value))}
                                      >
                                        {label}
                                      </button>
                                    </div>
                                  )
                                })}
                                <div className="review-actions">
                                  <button type="button" className="btn btn-ghost btn-sm" onClick={() => decideReward(task.id, 'rejected', decision.workerId)}>{t('reject')}</button>
                                </div>
                              </>
                            ) : (
                              <div className="review-done">
                                <span className={`badge ${decision.status === 'approved' ? 'ok' : 'neutral'}`}>
                                  {decision.kind ?? task.reward!.kind} · {decision.status}
                                </span>
                                {decision.status === 'approved' && decision.amount ? <strong className="money">{formatEGP(decision.amount, currency)}</strong> : null}
                              </div>
                            )}
                          </div>
                        )
                      })}
                      {!decisions.length && (
                        <div className="review-row">
                          <div className="review-person"><span className="muted">No person is assigned</span></div>
                          <div className="review-actions">
                            <button type="button" className="btn btn-primary btn-sm" onClick={() => decideReward(task.id, 'approved')}>{t('approve')}</button>
                            <button type="button" className="btn btn-ghost btn-sm" onClick={() => decideReward(task.id, 'rejected')}>{t('reject')}</button>
                          </div>
                        </div>
                      )}
                    </div>
                    {(() => {
                      const taken = decisions.map((item) => item.workerId)
                      const choice = helper[task.id] ?? { workerId: '', amount: '' }
                      const options = workers.filter((worker) => !taken.includes(worker.id) && !unpaid.has(worker.id))
                      return (
                        <div className="review-helper">
                          <span className="review-helper-label">{t('rwHelper')}</span>
                          <select className="select" value={choice.workerId} onChange={(e) => setHelper({ ...helper, [task.id]: { ...choice, workerId: e.target.value } })}>
                            <option value="">{t('rwHelperPick')}</option>
                            {options.map((worker) => (
                              <option key={worker.id} value={worker.id}>{worker.name}</option>
                            ))}
                          </select>
                          <input
                            className="field"
                            type="number"
                            min={1}
                            step="any"
                            style={{ width: 110 }}
                            aria-label={t('rwHelperGive')}
                            placeholder={state.settings.currency}
                            value={choice.amount}
                            onChange={(e) => setHelper({ ...helper, [task.id]: { ...choice, amount: e.target.value } })}
                          />
                          <button
                            type="button"
                            className="btn btn-primary btn-sm"
                            disabled={!choice.workerId || !(Number(choice.amount) > 0)}
                            onClick={() => {
                              const message = addHelperBonus(task.id, choice.workerId, Number(choice.amount))
                              setHelperError({ ...helperError, [task.id]: message ? t(message) : '' })
                              if (!message) setHelper({ ...helper, [task.id]: { workerId: '', amount: '' } })
                            }}
                          >
                            {t('rwHelperGive')}
                          </button>
                          {helperError[task.id] && <span className="review-error">{helperError[task.id]}</span>}
                        </div>
                      )
                    })()}
                  </article>
                )
              })}
          </div>
        </section>
      )}
      <div className="toolbar">
        {/* Hidden for now until tasks are integrated with the BOM: type filter.
        <select className="select" value={typeFilter} onChange={(e) => setTypeFilter(e.target.value as typeof typeFilter)}>
          <option value="all">{t('allTypes')}</option>
          <option value="production">{t('production')}</option>
          <option value="general">{t('general')}</option>
        </select>
        */}
        {!workerView && myWorker && (
          <div style={{ display: 'flex', gap: 8 }} role="group" aria-label={t('tasks')}>
            {([false, true] as const).map((mine) => (
              <button
                key={String(mine)}
                className={`btn btn-sm ${mineOnly === mine ? 'btn-primary' : 'btn-ghost'}`}
                onClick={() => {
                  setMineOnly(mine)
                  localStorage.setItem('tasksMineOnly', mine ? '1' : '0')
                }}
              >
                {mine ? t('myTasks') : t('allTasks')}
              </button>
            ))}
          </div>
        )}
        <div style={{ marginLeft: 'auto', display: 'flex', gap: 8 }}>
          <button className={`btn btn-sm ${view === 'board' ? 'btn-primary' : 'btn-ghost'}`} onClick={() => setView('board')}>
            <LayoutGrid size={15} /> {t('board')}
          </button>
          <button className={`btn btn-sm ${view === 'list' ? 'btn-primary' : 'btn-ghost'}`} onClick={() => setView('list')}>
            <List size={15} /> {t('list')}
          </button>
          <button className={`btn btn-sm ${view === 'archive' ? 'btn-primary' : 'btn-ghost'}`} onClick={() => setView('archive')}>
            <Archive size={15} /> {t('archive')}
          </button>
          {canCreate && (
            <>
              <button className="btn btn-ghost" onClick={() => setFixedModal(true)}>
                <Plus size={16} /> {t('addFixed')}
              </button>
              <button className="btn btn-primary" onClick={() => { setEditingId(null); setForm(emptyForm); setModal(true) }}>
                <Plus size={16} /> {t('newTask')}
              </button>
            </>
          )}
        </div>
      </div>
      {view !== 'archive' && <p className="muted" style={{ margin: 0 }}>{t('doneWeek')}</p>}

      {view === 'archive' ? (
        <section className="panel">
          {tasks.length === 0 ? (
            <p className="muted" style={{ margin: 16 }}>{t('archivedEmpty')}</p>
          ) : (
            <div className="table-wrap">
              <table className="data">
                <thead>
                  <tr>
                    <th>{t('title')}</th>
                    <th>{t('assignees')}</th>
                    <th>{t('status')}</th>
                    <th>{t('archivedOn')}</th>
                  </tr>
                </thead>
                <tbody>
                  {tasks.map((task) => {
                    const finished = task.archivedAt || taskFinishedAt(task)
                    return (
                      <tr key={task.id} style={{ cursor: 'pointer' }} onClick={() => setDetail(task)}>
                        <td style={{ fontWeight: 600 }}>{task.title}</td>
                        <td>{names(taskAssignees(task))}</td>
                        <td>{statusLabel(task.status, lang)}</td>
                        <td>{finished ? format(new Date(finished), 'dd MMM yyyy') : '—'}</td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>
      ) : view === 'board' ? (
        <div className="kanban">
          {columns.map((col) => (
            <div className={`kanban-col status-${col}`} key={col}>
              <h3>
                <span className="kanban-dot" aria-hidden="true" />
                <span className="kanban-name">{statusLabel(col, lang)}</span>
                <span className="kanban-count">{tasks.filter((task) => task.status === col).length}</span>
              </h3>
              {tasks
                .filter((task) => task.status === col)
                .map((task) => (
                  <div className={`task-card status-${task.status}`} key={task.id} onClick={() => setDetail(task)}>
                    <h4>{task.title}</h4>
                    <div className="chips">
                      {/* Hidden for now until tasks are integrated with the BOM: type and work kind.
                      <span className="chip">{task.type}</span>
                      <span className="chip">{task.activity ?? 'general'}</span>
                      */}
                      {task.reward && <span className="chip">{t('reward')} · {rewardLabel(task)}</span>}
                      {(task.followUps?.length ?? 0) > 0 && <span className="chip">+{task.followUps!.length}</span>}
                    </div>
                    <div className="muted" style={{ fontSize: '0.78rem', marginTop: 8 }}>
                      {names(taskAssignees(task))}
                      {taskManagers(task).length ? ` · ${t(taskManagers(task).length > 1 ? 'managers' : 'manager')} ${names(taskManagers(task))}` : ''}
                    </div>
                    {(task.dueDate || (task.startDate && !taskHasStarted(task, now))) && (
                      <div className="task-when">
                        {task.startDate && !taskHasStarted(task, now) && (
                          <When label={t('starts')} iso={task.startDate} lang={lang} />
                        )}
                        {task.dueDate && <When label={t('due')} iso={task.dueDate} lang={lang} />}
                      </div>
                    )}
                    {!!task.subtasks?.length && (
                      <div className="sub-progress" title={t('checklist')}>
                        <span className="sub-bar"><span style={{ width: `${(task.subtasks.filter((line) => line.done).length / task.subtasks.length) * 100}%` }} /></span>
                        <span>{task.subtasks.filter((line) => line.done).length}/{task.subtasks.length}</span>
                      </div>
                    )}
                    {task.status === 'blocked' && !!task.missingSupplies?.length && (
                      <div className="muted" style={{ fontSize: '0.78rem', marginTop: 8 }}>
                        {t('missingSupplies')}: {task.missingSupplies.map((item) => item.quantity ? `${item.name} × ${item.quantity}` : item.name).join(', ')}
                      </div>
                    )}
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
                  {/* Hidden for now until tasks are integrated with the BOM: type and work kind.
                  <th>{t('type')}</th>
                  <th>{t('activity')}</th>
                  */}
                  <th>{t('assignees')}</th>
                  <th>{t('status')}</th>
                  <th>{t('startDate')}</th>
                  <th>{t('dueDateTime')}</th>
                </tr>
              </thead>
              <tbody>
                {tasks.map((task) => (
                  <tr key={task.id} style={{ cursor: 'pointer' }} onClick={() => setDetail(task)}>
                    <td style={{ fontWeight: 600 }}>{task.title}</td>
                    {/* Hidden for now until tasks are integrated with the BOM: type and work kind.
                    <td>{task.type}</td>
                    <td>{task.activity ?? 'general'}</td>
                    */}
                    <td>{names(taskAssignees(task))}</td>
                    <td>{statusLabel(task.status, lang)}</td>
                    <td>{task.startDate ? format(new Date(task.startDate), 'dd MMM yyyy HH:mm') : '—'}</td>
                    <td>{task.dueDate ? format(new Date(task.dueDate), 'dd MMM yyyy HH:mm') : '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      <Modal wide open={fixedModal} title={t('addFixed')} onClose={() => setFixedModal(false)}>
        <form
          className="task-form"
          onSubmit={(e) => {
            e.preventDefault()
            saveTaskTemplate(fixedForm)
            setFixedModal(false)
            setFixedForm({ title: '', description: '', type: 'general', activity: 'general', recipeId: '', subtasks: [], followUps: [] })
          }}
        >
          <section className="tf-card">
          <h4 className="tf-title">{t('tfBasics')}</h4>
          <p className="tf-hint">{t('tfFixedHint')}</p>
          <div className="form-grid">
          <div className="full">
            <label className="label">{t('title')}</label>
            <input className="field" style={{ width: '100%' }} required autoFocus value={fixedForm.title} onChange={(e) => setFixedForm({ ...fixedForm, title: e.target.value })} />
          </div>
          <div className="full">
            <label className="label">{t('description')}</label>
            <textarea className="textarea" required value={fixedForm.description} onChange={(e) => setFixedForm({ ...fixedForm, description: e.target.value })} />
          </div>
          {/* Hidden for now until tasks are integrated with the BOM: work kind and recipe (fixed task).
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
          */}
          </div>
          </section>
          <section className="tf-card">
            <h4 className="tf-title">{t('checklist')}</h4>
            <p className="tf-hint">{t('checklistHint')}</p>
            {fixedForm.subtasks.map((line, index) => (
              <div key={line.id} style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
                <input
                  className="field"
                  style={{ flex: '1 1 200px' }}
                  placeholder={t('checklistItem')}
                  value={line.title}
                  maxLength={200}
                  onChange={(e) => setFixedForm({ ...fixedForm, subtasks: fixedForm.subtasks.map((item, at) => (at === index ? { ...item, title: e.target.value } : item)) })}
                  onKeyDown={(e) => {
                    if (e.key !== 'Enter') return
                    e.preventDefault()
                    if (!line.title.trim()) return
                    setFixedForm({ ...fixedForm, subtasks: [...fixedForm.subtasks.slice(0, index + 1), { id: uid('sub'), title: '', done: false }, ...fixedForm.subtasks.slice(index + 1)] })
                  }}
                />
                <button type="button" className="btn btn-ghost btn-sm" onClick={() => setFixedForm({ ...fixedForm, subtasks: fixedForm.subtasks.filter((_, at) => at !== index) })}>
                  {t('remove')}
                </button>
              </div>
            ))}
            <div>
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => setFixedForm({ ...fixedForm, subtasks: [...fixedForm.subtasks, { id: uid('sub'), title: '', done: false }] })}>
                <Plus size={14} /> {t('addChecklistItem')}
              </button>
            </div>
          </section>
          <section className="tf-card">
            <h4 className="tf-title">{t('followUps')}</h4>
            <p className="tf-hint">{t('tfFixedStepsHint')}</p>
            {stepsEditor(fixedForm.followUps, (followUps) => setFixedForm({ ...fixedForm, followUps }), [], fixedForm.type, true)}
          </section>
          <div className="tf-foot">
            <button type="button" className="btn btn-ghost" onClick={() => setFixedModal(false)}>{t('cancel')}</button>
            <button className="btn btn-primary" type="submit">{t('addFixed')}</button>
          </div>
        </form>
      </Modal>

      <Modal wide open={modal} title={editingId ? t('editTask') : t('newTask')} onClose={closeForm}>
        <form className="task-form" onSubmit={onCreate}>
          <section className="tf-card">
          <h4 className="tf-title">{t('tfBasics')}</h4>
          <div className="form-grid">
          {!editingId && state.taskTemplates.length > 0 && <div className="full">
            <label className="label">{t('fixedTasks')}</label>
            <select className="select" style={{ width: '100%' }} value={form.templateId} onChange={(e) => applyTemplate(e.target.value)}>
              <option value="">{t('blankTask')}</option>
              {state.taskTemplates.map((template) => (
                <option key={template.id} value={template.id}>
                  {template.title}
                </option>
              ))}
            </select>
          </div>}
          <div className="full">
            <label className="label">{t('title')}</label>
            <input className="field" style={{ width: '100%' }} required autoFocus={!editingId} value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} />
          </div>
          <div className="full">
            <label className="label">{t('description')}</label>
            <textarea className="textarea" value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
          </div>
          {/* Hidden for now until tasks are integrated with the BOM: Type and Work kind.
          <div>
            <label className="label">{t('type')}</label>
            <select className="select" style={{ width: '100%' }} value={form.type} onChange={(e) => setForm({ ...form, type: e.target.value as TaskType })}>
              <option value="production">{t('production')}</option>
              {form.type === 'inventory' && <option value="inventory">{t('inventoryType')}</option>}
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
          */}
          </div>
          </section>
          <section className="tf-card">
          <h4 className="tf-title">{t('tfWhen')}</h4>
          <div className="form-grid">
          <div>
            <label className="label">{t('startDate')}</label>
            <input className="field" type="date" value={form.startDate} onChange={(e) => setForm({ ...form, startDate: e.target.value })} />
          </div>
          <div>
            <label className="label">{t('startTime')}</label>
            <select className="select" value={form.startTime} onChange={(e) => setForm({ ...form, startTime: e.target.value })}>
              <option value="">{t('none')}</option>
              {halfHours.map((slot) => (
                <option key={slot.value} value={slot.value}>{slot.label}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="label">{t('dueDateTime')}</label>
            <input className="field" type="date" value={form.dueDate} onChange={(e) => setForm({ ...form, dueDate: e.target.value })} />
          </div>
          <div>
            <label className="label">{t('dueTime')}</label>
            <select className="select" value={form.dueTime} onChange={(e) => setForm({ ...form, dueTime: e.target.value })}>
              <option value="">{t('endOfDay')}</option>
              {halfHours.map((slot) => (
                <option key={slot.value} value={slot.value}>{slot.label}</option>
              ))}
            </select>
          </div>
          {/* Hidden for now until tasks are integrated with the BOM: Recipe.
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
          */}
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
          </div>
          </section>
          <section className="tf-card">
          <h4 className="tf-title">{t('tfPeople')}</h4>
          <div className="form-grid">
          <div className="full">
            <label className="label">{t('assignees')}</label>
            <div className="chips">
              {workers.map((worker) => (
                <label key={worker.id} className="pick">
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
          {form.assigneeIds.length > 1 && (
            <div className="full">
              <label className="label">{t('managers')}</label>
              <p className="tf-hint" style={{ marginBottom: 8 }}>{t('managerHint')}</p>
              <div className="chips">
                {form.assigneeIds.map((id) => (
                  <label key={id} className="pick">
                    <input
                      type="checkbox"
                      checked={form.managerIds.includes(id)}
                      onChange={() =>
                        setForm({
                          ...form,
                          managerIds: form.managerIds.includes(id) ? form.managerIds.filter((item) => item !== id) : [...form.managerIds, id],
                        })
                      }
                    />{' '}
                    {state.workers.find((worker) => worker.id === id)?.name ?? id}
                  </label>
                ))}
              </div>
            </div>
          )}
          {form.assigneeIds.some((id) => !unpaid.has(id)) && (
            <div className="full">
              <label className="label">{t('reward')}</label>
              {form.assigneeIds.filter((id) => !unpaid.has(id)).map((id) => (
                <div key={id} className="tf-pay">
                  <strong>{state.workers.find((worker) => worker.id === id)?.name ?? id}</strong>
                  <input
                    className="field"
                    type="number"
                    min={0}
                    placeholder={t('bonus')}
                    value={amountValue(form.bonuses, id)}
                    onChange={(e) => setForm({ ...form, bonuses: setAmount(form.bonuses, id, e.target.value) })}
                  />
                  <input
                    className="field"
                    type="number"
                    min={0}
                    placeholder={t('penalty')}
                    value={amountValue(form.penalties, id)}
                    onChange={(e) => setForm({ ...form, penalties: setAmount(form.penalties, id, e.target.value) })}
                  />
                </div>
              ))}
            </div>
          )}
          </div>
          </section>
          <section className="tf-card">
            <h4 className="tf-title">{t('checklist')}</h4>
            <p className="tf-hint">{t('checklistHint')}</p>
            {form.subtasks.map((line, index) => (
              <div key={line.id} style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
                <input
                  className="field"
                  style={{ flex: '1 1 200px' }}
                  placeholder={t('checklistItem')}
                  value={line.title}
                  maxLength={200}
                  onChange={(e) => setForm({ ...form, subtasks: form.subtasks.map((item, at) => (at === index ? { ...item, title: e.target.value } : item)) })}
                  onKeyDown={(e) => {
                    if (e.key !== 'Enter') return
                    e.preventDefault()
                    if (!line.title.trim()) return
                    setForm({ ...form, subtasks: [...form.subtasks.slice(0, index + 1), { id: uid('sub'), title: '', done: false }, ...form.subtasks.slice(index + 1)] })
                  }}
                />
                {form.assigneeIds.length > 0 && (
                  <select
                    className="select"
                    style={{ width: 150 }}
                    value={line.workerId ?? ''}
                    onChange={(e) => setForm({ ...form, subtasks: form.subtasks.map((item, at) => (at === index ? { ...item, workerId: e.target.value || undefined } : item)) })}
                  >
                    <option value="">{t('anyone')}</option>
                    {form.assigneeIds.map((id) => (
                      <option key={id} value={id}>{workers.find((worker) => worker.id === id)?.name ?? id}</option>
                    ))}
                  </select>
                )}
                {line.done && <span className="badge ok">{statusLabel('done', lang)}</span>}
                <button type="button" className="btn btn-ghost btn-sm" onClick={() => setForm({ ...form, subtasks: form.subtasks.filter((_, at) => at !== index) })}>
                  {t('remove')}
                </button>
              </div>
            ))}
            <div>
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => setForm({ ...form, subtasks: [...form.subtasks, { id: uid('sub'), title: '', done: false }] })}>
                <Plus size={14} /> {t('addChecklistItem')}
              </button>
            </div>
          </section>
          <section className="tf-card">
            <h4 className="tf-title">{t('followUps')}</h4>
            <p className="tf-hint">{t('tfStepsHint')}</p>
            {stepsEditor(form.followUps, (followUps) => setForm({ ...form, followUps }), form.assigneeIds, form.type, false)}
          </section>
          <section className="tf-card">
          <h4 className="tf-title">{t('tfMedia')}</h4>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <PhotoPick
              label={t('addPhotos')}
              multiple
              onFiles={(files) => {
                files.forEach((file) =>
                  readImage(file, (url) => {
                    if (url) setForm((current) => ({ ...current, attachments: [...current.attachments, url] }))
                  }),
                )
              }}
            />
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => toggleRecord('task')}>
              {recording === 'task' ? <Square size={14} /> : <Mic size={14} />} {recording === 'task' ? t('stop') : t('voice')}
            </button>
            <PdfPick
              label={pdfBusy ? t('pdfUploading') : t('addPdf')}
              busy={pdfBusy}
              onFile={(file) => pickPdf(file, (saved) => setForm((current) => ({ ...current, files: [...current.files, saved] })))}
            />
          </div>
          {form.files.length > 0 && (
            <div className="pdf-list">{pdfChips(form.files, (id) => setForm({ ...form, files: form.files.filter((item) => item.id !== id) }))}</div>
          )}
          {pdfError && <p className="alert-banner" style={{ margin: 0 }}>{pdfError}</p>}
          {form.attachments.length > 0 && (
            <div className="full" style={{ display: 'flex', flexWrap: 'wrap', gap: 12 }}>
              {form.attachments.map((src, index) => (
                <div key={`${index}-${src.slice(0, 24)}`}>
                  <button type="button" onClick={() => setPhotoView(src)} style={{ padding: 0, border: 0, background: 'none', cursor: 'pointer' }}>
                    <img src={src} alt="" style={{ display: 'block', width: 120, height: 90, objectFit: 'cover', borderRadius: 8 }} />
                  </button>
                  <button
                    type="button"
                    className="btn btn-ghost btn-sm"
                    style={{ marginTop: 8 }}
                    onClick={() => setForm({ ...form, attachments: form.attachments.filter((_, item) => item !== index) })}
                  >
                    {t('remove')}
                  </button>
                </div>
              ))}
            </div>
          )}
          {form.voiceMemos.length > 0 && (
            <div className="full stack">
              {form.voiceMemos.map((src, index) => (
                <div key={`${index}-${src.slice(0, 24)}`} style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
                  <audio controls src={src} />
                  <button
                    type="button"
                    className="btn btn-ghost btn-sm"
                    onClick={() => setForm({ ...form, voiceMemos: form.voiceMemos.filter((_, item) => item !== index) })}
                  >
                    {t('remove')}
                  </button>
                </div>
              ))}
            </div>
          )}
          </section>
          {editingTask && (editingTask.comments.length > 0 || editingTask.status === 'blocked') && (
            <section className="tf-card">
              <h4 className="tf-title">{t('taskNotes')}</h4>
              {editingTask.comments.map((comment) => (
                <div key={comment.id} className="td-note">
                  <strong>{state.users.find((user) => user.id === comment.userId)?.name ?? '—'}</strong>
                  <span className="muted"> · {format(new Date(comment.createdAt), 'd MMM HH:mm')}</span>
                  <div>{comment.text}</div>
                </div>
              ))}
              {editingTask.status === 'blocked' && canMoveTask(editingTask, currentUser?.id, state.workers, capability) && (
                <>
                  <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'flex-start' }}>
                    <textarea className="field" rows={2} style={{ flex: '1 1 220px' }} placeholder={t('taskNotePlaceholder')} value={noteDraft} maxLength={600} onChange={(e) => setNoteDraft(e.target.value)} />
                    <button
                      type="button"
                      className="btn btn-primary btn-sm"
                      disabled={!noteDraft.trim()}
                      onClick={() => {
                        addTaskComment(editingTask.id, noteDraft)
                        setNoteDraft('')
                      }}
                    >
                      {t('taskNoteSend')}
                    </button>
                  </div>
                  <p className="muted" style={{ margin: 0 }}>{t('taskNoteHint')}</p>
                </>
              )}
            </section>
          )}
          <div className="tf-foot">
            {editingId ? (
              <>
                <span className="muted" style={{ marginInlineEnd: 'auto', alignSelf: 'center' }}>
                  {savedAt ? t('autoSaved') : t('autoSaveHint')}
                </span>
                <button type="button" className="btn btn-primary" onClick={closeForm}>{t('close')}</button>
              </>
            ) : (
              <>
                <button type="button" className="btn btn-ghost" onClick={closeForm}>{t('cancel')}</button>
                <button className="btn btn-primary" type="submit">{t('createTask')}</button>
              </>
            )}
          </div>
        </form>
      </Modal>

      <Modal wide open={!!liveDetail} title={liveDetail?.title ?? t('tasks')} onClose={() => setDetail(null)}>
        {liveDetail && (
          <div className="task-detail">
            <header className="td-hero">
              <div className="td-badges">
                <span className={`td-status status-${liveDetail.status}`}>{statusLabel(liveDetail.status, lang)}</span>
                {liveDetail.reward && (
                  <span className={`badge ${liveDetail.reward.kind === 'penalty' ? 'danger' : 'ok'}`}>
                    {liveDetail.reward.kind === 'penalty' ? t('rwLate') : t('rwOnTime')} · {rewardLabel(liveDetail)}
                  </span>
                )}
                {isWeeklyArchived(liveDetail) && <span className="badge neutral">{t('archivedOn')}</span>}
              </div>
              {isAdmin && (
                <button type="button" className="btn btn-ghost btn-sm" onClick={() => openEdit(liveDetail)}>{t('editTask')}</button>
              )}
            </header>
            {liveDetail.description.trim() && <p className="td-description">{liveDetail.description}</p>}
            {/* Hidden for now until tasks are integrated with the BOM: type and work kind.
            <span className="chip">{liveDetail.type}</span>
            <span className="chip">{liveDetail.activity ?? 'general'}</span>
            */}
            <div className="td-facts">
              <div className="td-fact">
                <span className="td-label">{t('assignees')}</span>
                <div className="td-people">
                  {taskAssignees(liveDetail).map((id) => (
                    <span key={id} className="person-cell">
                      <span className="avatar" aria-hidden="true">{workerNameOf(id).trim().charAt(0).toUpperCase()}</span>
                      <strong>{workerNameOf(id)}</strong>
                    </span>
                  ))}
                  {!taskAssignees(liveDetail).length && <span className="muted">—</span>}
                </div>
              </div>
              {taskManagers(liveDetail).length > 0 && (
                <div className="td-fact">
                  <span className="td-label">{t(taskManagers(liveDetail).length > 1 ? 'managers' : 'manager')}</span>
                  <div className="td-people">
                    {taskManagers(liveDetail).map((id) => (
                      <span key={id} className="person-cell">
                        <span className="avatar" aria-hidden="true">{workerNameOf(id).trim().charAt(0).toUpperCase()}</span>
                        <strong>{workerNameOf(id)}</strong>
                      </span>
                    ))}
                  </div>
                </div>
              )}
              {liveDetail.startDate && (
                <div className="td-fact">
                  <span className="td-label">{t('startDate')}</span>
                  <strong>{format(new Date(liveDetail.startDate), 'dd MMM yyyy HH:mm')}</strong>
                </div>
              )}
              {liveDetail.dueDate && (
                <div className={`td-fact${liveDetail.status !== 'done' && new Date(liveDetail.dueDate).getTime() < now ? ' td-overdue' : ''}`}>
                  <span className="td-label">{t('dueDateTime')}</span>
                  <strong>{format(new Date(liveDetail.dueDate), 'dd MMM yyyy HH:mm')}</strong>
                </div>
              )}
            </div>
            {isWeeklyArchived(liveDetail) && <p className="muted" style={{ margin: 0 }}>{t('putBack')}</p>}
            {!!liveDetail.subtasks?.length && (
              <section className="td-card">
                <h4 className="td-title">
                  {t('checklist')} · {liveDetail.subtasks.filter((line) => line.done).length}/{liveDetail.subtasks.length}
                </h4>
                <span className="sub-bar sub-bar-wide"><span style={{ width: `${(liveDetail.subtasks.filter((line) => line.done).length / liveDetail.subtasks.length) * 100}%` }} /></span>
                {liveDetail.subtasks.map((line) => {
                  const mayTick = canMoveTask(liveDetail, currentUser?.id, state.workers, capability)
                  return (
                    <label key={line.id} className={`sub-line${line.done ? ' sub-done' : ''}`}>
                      <input type="checkbox" checked={line.done} disabled={!mayTick} onChange={() => tickSubtask(liveDetail.id, line.id)} />
                      <span>
                        {line.title}
                        {line.workerId && <span className="muted"> · {workerNameOf(line.workerId)}</span>}
                      </span>
                    </label>
                  )
                })}
              </section>
            )}
            {liveDetail.status === 'blocked' && (
              <section className="td-card td-card-warn">
                <h4 className="td-title">{t('missingSupplies')}</h4>
                {!!liveDetail.missingSupplies?.length && (
                  <ul style={{ margin: 0, paddingLeft: 18 }}>
                    {liveDetail.missingSupplies.map((item, index) => (
                      <li key={index}>{item.quantity ? `${item.name} × ${item.quantity}` : item.name}</li>
                    ))}
                  </ul>
                )}
                {canMoveTask(liveDetail, currentUser?.id, state.workers, capability) && (
                  <form
                    style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}
                    onSubmit={(e) => {
                      e.preventDefault()
                      const message = addMissingSupply(liveDetail.id, blockedDraft.name, blockedDraft.quantity)
                      setBlockedError(message ? t(message) : '')
                      if (!message) setBlockedDraft({ name: '', quantity: '' })
                    }}
                  >
                    <input className="field" style={{ flex: '1 1 160px' }} placeholder={t('supplyName')} value={blockedDraft.name} onChange={(e) => setBlockedDraft({ ...blockedDraft, name: e.target.value })} />
                    <input className="field" style={{ width: 120 }} placeholder={t('supplyQty')} value={blockedDraft.quantity} onChange={(e) => setBlockedDraft({ ...blockedDraft, quantity: e.target.value })} />
                    <button type="submit" className="btn btn-primary btn-sm" disabled={!blockedDraft.name.trim()}>{t('addSupply')}</button>
                  </form>
                )}
                {blockedError && <p className="alert-banner" style={{ margin: 0 }}>{blockedError}</p>}
                <p className="muted" style={{ margin: 0 }}>{t('blockedSupplyHint')}</p>
              </section>
            )}
            {liveDetail.reward && rewardDecisions(liveDetail).length > 0 && (
              <section className="td-card">
                <h4 className="td-title">{t('reward')}</h4>
                {rewardDecisions(liveDetail).map((decision) => (
                  <div key={decision.workerId} className="td-decision">
                    <span className="person-cell">
                      <span className="avatar" aria-hidden="true">{workerNameOf(decision.workerId).trim().charAt(0).toUpperCase()}</span>
                      <strong>{workerNameOf(decision.workerId)}</strong>
                    </span>
                    <span className={`badge ${decision.status === 'pending' ? 'warn' : decision.status === 'rejected' ? 'neutral' : (decision.kind ?? liveDetail.reward!.kind) === 'bonus' ? 'ok' : 'danger'}`}>
                      {decision.status === 'pending' ? decision.status : `${decision.kind ?? liveDetail.reward!.kind} · ${state.settings.currency} ${decision.amount ?? liveDetail.reward!.amount} · ${decision.status}`}
                    </span>
                    {isAdmin && decision.status !== 'pending' && (
                      <span style={{ display: 'inline-flex', gap: 8, marginInlineStart: 'auto' }}>
                        {decision.status === 'approved' && (
                          <button
                            type="button"
                            className="btn btn-danger btn-sm"
                            onClick={() => {
                              if (!window.confirm(t('rwConfirmRemove'))) return
                              const message = undoReward(liveDetail.id, decision.workerId, 'rejected')
                              setUndoError(message ? t(message) : '')
                            }}
                          >
                            {t('rwRemove')}
                          </button>
                        )}
                        <button
                          type="button"
                          className="btn btn-ghost btn-sm"
                          onClick={() => {
                            const message = undoReward(liveDetail.id, decision.workerId, 'pending')
                            setUndoError(message ? t(message) : '')
                          }}
                        >
                          {t('rwReopen')}
                        </button>
                      </span>
                    )}
                  </div>
                ))}
                {undoError && <p className="alert-banner" style={{ margin: 0 }}>{undoError}</p>}
              </section>
            )}
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12, alignItems: 'flex-start' }}>
              {taskPhotos(liveDetail).map((src, index) => (
                <button key={index} type="button" onClick={() => setPhotoView(src)} style={{ padding: 0, border: 0, background: 'none', cursor: 'pointer' }}>
                  <img src={src} alt="" style={{ width: 160, height: 120, objectFit: 'cover', borderRadius: 12 }} />
                </button>
              ))}
              {canMoveTask(liveDetail, currentUser?.id, state.workers, capability) && (
                <>
                <PhotoPick
                  label={t('addPhoto')}
                  onFiles={(files) => {
                    const file = files[0]
                    if (file) readImage(file, (url) => { if (url) addTaskAttachment(liveDetail.id, url) })
                  }}
                />
                <PdfPick
                  label={pdfBusy ? t('pdfUploading') : t('addPdf')}
                  busy={pdfBusy}
                  onFile={(file) => pickPdf(file, (saved) => addTaskFile(liveDetail.id, saved))}
                />
                </>
              )}
            </div>
            {!!liveDetail.files?.length && <div className="pdf-list">{pdfChips(liveDetail.files)}</div>}
            {pdfError && <p className="alert-banner" style={{ margin: 0 }}>{pdfError}</p>}
            {taskVoices(liveDetail).length > 0 && (
              <div className="stack">
                {taskVoices(liveDetail).map((src, index) => (
                  <audio key={index} controls src={src} />
                ))}
              </div>
            )}
            {/* Hidden for now until tasks are integrated with the BOM: recipe.
            {state.recipes.find((recipe) => recipe.id === liveDetail.recipeId) && (
              <div>
                <h4 style={{ margin: '0 0 8px' }}>
                  Recipe · {state.recipes.find((recipe) => recipe.id === liveDetail.recipeId)!.name}
                </h4>
                <RecipeTable recipe={state.recipes.find((recipe) => recipe.id === liveDetail.recipeId)!} />
              </div>
            )}
            */}
            {(liveDetail.followUps?.length ?? 0) > 0 && (
              <section className="td-card">
                <h4 className="td-title">{t('followUps')}</h4>
                <ol className="td-steps">
                  {liveDetail.followUps!.map((step, index) => (
                    <li key={index}>
                      {step.title}
                      {step.dueDate ? ` · ${t('due')} ${format(new Date(step.dueDate), 'dd MMM yyyy HH:mm')}` : ''}
                      {/* Hidden for now until tasks are integrated with the BOM: recipe.
                      {step.recipeId ? ` · ${state.recipes.find((recipe) => recipe.id === step.recipeId)?.name ?? 'recipe'}` : ''}
                      */}
                      {step.subtasks?.length ? ` · ${t('checklist')} ${step.subtasks.length}` : ''}
                      {index === 0 ? ' · drops into To Do when this task is done' : ' · drops into To Do after the step before it'}
                      {canCreate && (
                        <button type="button" className="btn btn-ghost btn-sm" onClick={() => removeFollowUp(liveDetail.id, index)}>
                          {t('removeStep')}
                        </button>
                      )}
                    </li>
                  ))}
                </ol>
              </section>
            )}
            {children.length > 0 && (
              <div className="muted">
                {children.map((child) => child.title).join(' → ')}
              </div>
            )}
            {canMoveTask(liveDetail, currentUser?.id, state.workers, capability) ? (
            <div className="td-moves" role="group" aria-label={t('status')}>
              {columns.map((status) => (
                <button
                  key={status}
                  type="button"
                  className={`td-move status-${status}${liveDetail.status === status || moveStatus === status ? ' active' : ''}`}
                  onClick={() => {
                    if (status === liveDetail.status) return
                    if (recording === 'move') {
                      recorder.current?.stop()
                      setRecording(null)
                    }
                    setMoveStatus(status)
                    setMoveNote('')
                    setMovePhotos([])
                    setMoveVoices([])
                    setMoveSupplies([])
                    setSupplyDraft({ name: '', quantity: '' })
                    setStatusNote('')
                  }}
                >
                  {statusLabel(status, lang)}
                </button>
              ))}
            </div>
            ) : taskManagers(liveDetail).length > 0 ? (
              <p className="muted" style={{ margin: 0 }}>{t('managerOnly')}</p>
            ) : null}
            {moveStatus && canMoveTask(liveDetail, currentUser?.id, state.workers, capability) && (
              <div className="stack">
                <label className="label">{t('moveComment')} · {statusLabel(moveStatus, lang)}</label>
                <textarea className="textarea" value={moveNote} onChange={(e) => setMoveNote(e.target.value)} placeholder={t('moveComment')} />
                {moveStatus === 'blocked' && (
                  <div className="stack">
                    <label className="label">{t('missingSupplies')}</label>
                    <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
                      <input
                        className="field"
                        style={{ flex: '1 1 160px' }}
                        placeholder={t('supplyName')}
                        value={supplyDraft.name}
                        onChange={(e) => setSupplyDraft({ ...supplyDraft, name: e.target.value })}
                      />
                      <input
                        className="field"
                        style={{ width: 120 }}
                        placeholder={t('supplyQty')}
                        value={supplyDraft.quantity}
                        onChange={(e) => setSupplyDraft({ ...supplyDraft, quantity: e.target.value })}
                      />
                      <button
                        type="button"
                        className="btn btn-ghost btn-sm"
                        onClick={() => {
                          const name = supplyDraft.name.trim()
                          if (!name) return
                          setMoveSupplies((current) => [...current, { name, quantity: supplyDraft.quantity.trim() }])
                          setSupplyDraft({ name: '', quantity: '' })
                        }}
                      >
                        {t('addSupply')}
                      </button>
                    </div>
                    {moveSupplies.length > 0 && (
                      <div className="stack">
                        {moveSupplies.map((item, index) => (
                          <div key={`${item.name}-${index}`} style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                            <span>{item.quantity ? `${item.name} × ${item.quantity}` : item.name}</span>
                            <button type="button" className="btn btn-ghost btn-sm" onClick={() => setMoveSupplies(moveSupplies.filter((_, itemIndex) => itemIndex !== index))}>
                              {t('remove')}
                            </button>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                  <PhotoPick
                    label={t('addPhotos')}
                    multiple
                    onFiles={(files) => {
                      files.forEach((file) =>
                        readImage(file, (url) => {
                          if (url) setMovePhotos((current) => [...current, url])
                        }),
                      )
                    }}
                  />
                  <button type="button" className="btn btn-ghost btn-sm" onClick={() => toggleRecord('move')}>
                    {recording === 'move' ? <Square size={14} /> : <Mic size={14} />} {recording === 'move' ? t('stop') : t('voice')}
                  </button>
                </div>
                {movePhotos.length > 0 && (
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12 }}>
                    {movePhotos.map((src, index) => (
                      <div key={`${index}-${src.slice(0, 24)}`}>
                        <button type="button" onClick={() => setPhotoView(src)} style={{ padding: 0, border: 0, background: 'none', cursor: 'pointer' }}>
                          <img src={src} alt="" style={{ display: 'block', width: 120, height: 90, objectFit: 'cover', borderRadius: 8 }} />
                        </button>
                        <button type="button" className="btn btn-ghost btn-sm" style={{ marginTop: 8 }} onClick={() => setMovePhotos(movePhotos.filter((_, item) => item !== index))}>
                          {t('remove')}
                        </button>
                      </div>
                    ))}
                  </div>
                )}
                {moveVoices.length > 0 && (
                  <div className="stack">
                    {moveVoices.map((src, index) => (
                      <div key={`${index}-${src.slice(0, 24)}`} style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
                        <audio controls src={src} />
                        <button type="button" className="btn btn-ghost btn-sm" onClick={() => setMoveVoices(moveVoices.filter((_, item) => item !== index))}>
                          {t('remove')}
                        </button>
                      </div>
                    ))}
                  </div>
                )}
                <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
                  <button
                    type="button"
                    className="btn btn-ghost btn-sm"
                    onClick={() => {
                      if (recording === 'move') {
                        recorder.current?.stop()
                        setRecording(null)
                      }
                      setMoveStatus(null)
                      setMoveSupplies([])
                      setSupplyDraft({ name: '', quantity: '' })
                    }}
                  >
                    {t('cancel')}
                  </button>
                  <button
                    type="button"
                    className="btn btn-primary btn-sm"
                    disabled={recording === 'move'}
                    onClick={() => {
                      const typed = supplyDraft.name.trim()
                      const supplies = moveStatus === 'blocked'
                        ? [...moveSupplies, ...(typed ? [{ name: typed, quantity: supplyDraft.quantity.trim() }] : [])]
                        : []
                      const message = updateTaskStatus(liveDetail.id, moveStatus, moveNote, {
                        attachments: movePhotos,
                        voiceMemos: moveVoices,
                        supplies,
                      })
                      setStatusNote(message ?? '')
                      if (!message) {
                        setMoveStatus(null)
                        setMoveNote('')
                        setMovePhotos([])
                        setMoveVoices([])
                        setMoveSupplies([])
                        setSupplyDraft({ name: '', quantity: '' })
                      }
                    }}
                  >
                    {t('saveMove')}
                  </button>
                </div>
              </div>
            )}
            {statusNote && <p className="alert-banner">{statusNote}</p>}
            <section className="td-card">
              <h4 className="td-title">{t('history')}</h4>
              <div className="timeline">
                {liveDetail.history.map((entry, idx) => (
                  <div className="timeline-item" key={idx}>
                    <div className="timeline-dot" />
                    <div>
                      <div>{historyText(entry.text, lang)}</div>
                      {!!entry.supplies?.length && (
                        <ul style={{ margin: '8px 0 0', paddingLeft: 18 }}>
                          {entry.supplies.map((item, supplyIndex) => (
                            <li key={supplyIndex}>{item.quantity ? `${item.name} × ${item.quantity}` : item.name}</li>
                          ))}
                        </ul>
                      )}
                      {!!entry.attachments?.length && (
                        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginTop: 8 }}>
                          {entry.attachments.map((src, photoIndex) => (
                            <button key={photoIndex} type="button" onClick={() => setPhotoView(src)} style={{ padding: 0, border: 0, background: 'none', cursor: 'pointer' }}>
                              <img src={src} alt="" style={{ width: 120, height: 90, objectFit: 'cover', borderRadius: 8 }} />
                            </button>
                          ))}
                        </div>
                      )}
                      {!!entry.voiceMemos?.length && (
                        <div className="stack" style={{ marginTop: 8 }}>
                          {entry.voiceMemos.map((src, voiceIndex) => (
                            <audio key={voiceIndex} controls src={src} />
                          ))}
                        </div>
                      )}
                      <div className="muted" style={{ fontSize: '0.75rem' }}>
                        {state.users.find((user) => user.id === entry.userId)?.name} · {format(new Date(entry.at), 'dd MMM HH:mm')}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </section>
          </div>
        )}
      </Modal>
      {photoView && (
        <div className="modal-backdrop" style={{ zIndex: 80, background: 'rgba(0,0,0,0.82)' }} onClick={() => setPhotoView(null)}>
          <img src={photoView} alt="" style={{ maxWidth: '100%', maxHeight: '100%', objectFit: 'contain' }} onClick={(e) => e.stopPropagation()} />
        </div>
      )}
    </div>
  )
}
