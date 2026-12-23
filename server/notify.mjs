// WhatsApp messages to workers when a task is assigned or reassigned. The message is sent through
// Corevia-Bot, which owns the WhatsApp connection. Nothing here waits for a reply.
//
// Railway variables on this service:
//   WHATSAPP_NOTIFY_URL  e.g. https://your-bot.up.railway.app/api/notify
//   WHATSAPP_NOTIFY_KEY  the same value as NOTIFY_API_KEY on Corevia-Bot
//   PUBLIC_URL           (optional) this app's address, added to the message as a link

import { actsAs } from './privacy.mjs'
/** Keep this in step with src/lib/phone.ts. */
export function normalizePhone(raw) {
  let digits = String(raw ?? '').replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d))).replace(/\D/g, '')
  if (!digits) return ''
  if (digits.startsWith('00')) digits = digits.slice(2)
  if (/^01[0125]\d{8}$/.test(digits)) return `2${digits}`
  if (/^1[0125]\d{8}$/.test(digits)) return `20${digits}`
  if (/^201[0125]\d{8}$/.test(digits)) return digits
  if (digits.length >= 8 && digits.length <= 15 && !digits.startsWith('0')) return digits
  return null
}

const assigneesOf = (task) => (task.assigneeIds?.length ? task.assigneeIds : task.assigneeId ? [task.assigneeId] : [])

/** Everyone who manages a task. Older tasks kept a single managerId. Managers only count when two or more people share it. */
function managersOf(task) {
  const assigned = assigneesOf(task)
  if (assigned.length < 2) return []
  const ids = Array.isArray(task.managerIds) ? task.managerIds : task.managerId ? [task.managerId] : []
  return ids.filter((id) => assigned.includes(id))
}

/** Arabic for "Sara is the one who", or "one of the managers (Sara, Omar) is the one who". */
function whoMoves(managerNames) {
  return managerNames.length > 1 ? `أحد المسؤولين (${managerNames.join('، ')}) هو من` : `${managerNames[0] || 'المسؤول'} هو من`
}
const amountFor = (lines, workerId) => lines?.find((line) => line.workerId === workerId)?.amount ?? 0
const isOpen = (task) => task.status !== 'done' && !task.archivedAt

function currencyWord(code) {
  return !code || code === 'EGP' ? 'جنيه' : code
}

function formatWhen(iso, timeZone) {
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return ''
  try {
    return new Intl.DateTimeFormat('ar-EG', { timeZone: timeZone || 'Africa/Cairo', weekday: 'long', day: 'numeric', month: 'long', hour: 'numeric', minute: '2-digit' }).format(date)
  } catch {
    return date.toLocaleString('ar-EG')
  }
}

const money = (value) => Number(value).toLocaleString('ar-EG', { maximumFractionDigits: 2 })

/** The Arabic message one worker receives. Only that worker's own bonus and penalty appear in it. */
export function buildMessage({ kind, worker, task, state, actorName }) {
  const names = new Map((state.workers || []).map((item) => [item.id, item.name]))
  const timeZone = state.settings?.timezone
  const currency = currencyWord(state.settings?.currency)
  const appUrl = (process.env.PUBLIC_URL || '').replace(/\/+$/, '')
  const link = appUrl ? `\n🔗 ${appUrl}/tasks` : ''

  if (kind === 'removed') {
    return `مرحباً ${worker.name} 👋\nتم سحب المهمة «${task.title}» منك، ولا داعي لتنفيذها.${actorName ? `\n— ${actorName}` : ''}`
  }

  const assigned = assigneesOf(task)
  const others = assigned.filter((id) => id !== worker.id).map((id) => names.get(id)).filter(Boolean)
  const managers = managersOf(task)
  const iAmManager = managers.includes(worker.id)
  const managerNames = managers.map((id) => names.get(id)).filter(Boolean)
  const otherManagers = managers.filter((id) => id !== worker.id).map((id) => names.get(id)).filter(Boolean)
  const mover = whoMoves(managerNames)
  const headline =
    kind === 'manager' ? 'أصبحت أنت المسؤول عن هذه المهمة' : kind === 'moved' ? 'تم تحويل مهمة إليك' : 'تم إسناد مهمة جديدة إليك'

  const lines = [`مرحباً ${worker.name} 👋`, `${headline}:`, '', `📋 المهمة: ${task.title}`]
  const details = String(task.description || '').trim()
  if (details) lines.push(`📝 التفاصيل: ${details.length > 200 ? `${details.slice(0, 200)}…` : details}`)
  if (others.length) lines.push(`👥 يعمل معك: ${others.join('، ')}`)
  if (iAmManager) lines.push(otherManagers.length ? `👑 أنت مسؤول عن هذه المهمة مع: ${otherManagers.join('، ')}` : '👑 أنت المسؤول عن هذه المهمة')
  else if (managerNames.length) lines.push(`👑 ${managerNames.length > 1 ? 'المسؤولون عن المهمة' : 'المسؤول عن المهمة'}: ${managerNames.join('، ')}`)

  const startsLater = task.startDate && new Date(task.startDate).getTime() > Date.now()
  if (startsLater) lines.push(`🕘 تبدأ: ${formatWhen(task.startDate, timeZone)}`)
  if (task.dueDate) lines.push(`⏰ موعد التسليم: ${formatWhen(task.dueDate, timeZone)}`)

  const bonus = amountFor(task.bonuses, worker.id)
  const penalty = amountFor(task.penalties, worker.id)
  if (bonus > 0) lines.push(`🎁 مكافأتك: ${money(bonus)} ${currency}${task.dueDate ? ' إذا أنجزتها قبل موعد التسليم' : ''}`)
  if (penalty > 0) lines.push(`⚠️ خصم: ${money(penalty)} ${currency}${task.dueDate ? ' إذا تأخرت عن موعد التسليم' : ''}`)

  lines.push('')
  if (startsLater) lines.push('ستظهر لك المهمة في الموقع عند موعد البدء.')
  if (managers.length && !iAmManager) {
    lines.push(`▶️ ${mover} يغيّر حالة المهمة، وسيحوّلها إلى «قيد التنفيذ» عند البدء.`)
  } else if (iAmManager) {
    lines.push(otherManagers.length
      ? `▶️ أنت ومعك ${otherManagers.join('، ')} فقط من يمكنه تغيير حالتها. عند البدء في العمل افتح الموقع وحوّل حالة المهمة إلى «قيد التنفيذ».`
      : '▶️ أنت الوحيد الذي يمكنه تغيير حالتها. عند البدء في العمل افتح الموقع وحوّل حالة المهمة إلى «قيد التنفيذ».')
  } else {
    lines.push('▶️ عند البدء في العمل افتح الموقع وحوّل حالة المهمة إلى «قيد التنفيذ».')
  }
  if (task.dueDate && (bonus > 0 || penalty > 0)) {
    lines.push(`✅ ${managers.length && !iAmManager ? `${mover} يحوّل` : 'وعند الانتهاء حوّل'} المهمة إلى «تم» قبل موعد التسليم${bonus > 0 ? ' لتحصل على المكافأة' : ''}${penalty > 0 ? `${bonus > 0 ? '، وحتى لا يُطبَّق الخصم' : ' حتى لا يُطبَّق الخصم'}` : ''}.`)
  } else if (task.dueDate) {
    lines.push('✅ لا تنسَ تحويل المهمة إلى «تم» قبل موعد التسليم.')
  }
  if (link) lines.push(link.trim())
  if (actorName) lines.push(`— ${actorName}`)
  return lines.join('\n')
}

// ---------- reminder shortly before the due date

/** How long before the due date the reminder goes out. */
export const REMINDER_HOURS = 3

/** The reminder one worker receives for a task that is still open and close to its due date. */
export function buildReminder({ worker, task, state }) {
  const names = new Map((state.workers || []).map((item) => [item.id, item.name]))
  const timeZone = state.settings?.timezone
  const currency = currencyWord(state.settings?.currency)
  const appUrl = (process.env.PUBLIC_URL || '').replace(/\/+$/, '')
  const assigned = assigneesOf(task)
  const managers = managersOf(task)
  const iAmManager = managers.includes(worker.id)
  const mover = whoMoves(managers.map((id) => names.get(id)).filter(Boolean))
  const minutes = Math.max(1, Math.round((new Date(task.dueDate).getTime() - Date.now()) / 60000))
  const left = minutes >= 90 ? (Math.round(minutes / 60) === 2 ? 'ساعتين' : `${Math.round(minutes / 60).toLocaleString('ar-EG')} ساعات`) : `${minutes.toLocaleString('ar-EG')} دقيقة`

  const lines = [`تذكير ⏰ ${worker.name}`, `اقترب موعد تسليم المهمة «${task.title}»`, `⏳ المتبقي: حوالي ${left} (${formatWhen(task.dueDate, timeZone)})`]
  if (task.status === 'todo') {
    lines.push(managers.length && !iAmManager ? `▶️ المهمة لم تبدأ بعد. ${mover} يحوّلها إلى «قيد التنفيذ».` : '▶️ المهمة لم تبدأ بعد، حوّلها إلى «قيد التنفيذ» عند البدء.')
  } else if (task.status === 'blocked') {
    lines.push('⛔ المهمة متوقفة حالياً. أبلغ الإدارة إن كنت تحتاج مساعدة.')
  }
  const bonus = amountFor(task.bonuses, worker.id)
  const penalty = amountFor(task.penalties, worker.id)
  if (bonus > 0) lines.push(`🎁 مكافأتك: ${money(bonus)} ${currency} إذا أنجزتها قبل الموعد`)
  if (penalty > 0) lines.push(`⚠️ خصم: ${money(penalty)} ${currency} إذا تأخرت`)
  const who = managers.length && !iAmManager ? `${mover} يحوّل` : 'حوّل'
  lines.push(`✅ ${who} المهمة إلى «تم» قبل الموعد${bonus > 0 || penalty > 0 ? ' حتى تُحسب المكافأة ولا يُطبَّق الخصم' : ''}.`)
  if (appUrl) lines.push(`🔗 ${appUrl}/tasks`)
  return lines.join('\n')
}

/**
 * Reminders that are due now. `sent` is a Set of "taskId|dueDate" keys already handled; new keys are added to it,
 * so moving a due date sends a fresh reminder. A task assigned only just before its deadline is marked without a message.
 */
export function planReminders(state, sent, now = Date.now()) {
  if (!state || state.settings?.notifyTasks === false) return []
  const workers = new Map((state.workers || []).map((worker) => [worker.id, worker]))
  const jobs = []
  for (const task of state.tasks || []) {
    if (!isOpen(task) || !task.dueDate) continue
    const due = new Date(task.dueDate).getTime()
    if (Number.isNaN(due) || due <= now || due - now > REMINDER_HOURS * 3600000) continue
    if (task.startDate && new Date(task.startDate).getTime() > now) continue
    const key = `${task.id}|${task.dueDate}`
    if (sent.has(key)) continue
    sent.add(key)
    const created = new Date(task.createdAt).getTime()
    if (!Number.isNaN(created) && now - created < 30 * 60000) continue
    for (const id of assigneesOf(task)) {
      const worker = workers.get(id)
      const phone = worker && worker.active !== false ? normalizePhone(worker.phone) : ''
      if (!phone) continue
      jobs.push({ phone, workerId: id, taskId: task.id, expiresAt: due, message: buildReminder({ worker, task, state }) })
    }
  }
  return jobs
}

const MAX_PER_SAVE = 15

/** Who should be told, and what, after one save. `before` and `after` are the full data. */
export function planNotifications(before, after, actor) {
  if (!before || !after || after.settings?.notifyTasks === false) return []
  const workers = new Map((after.workers || []).map((worker) => [worker.id, worker]))
  const beforeTasks = new Map((before.tasks || []).map((task) => [task.id, task]))
  const jobs = []

  const tell = (task, workerId, kind) => {
    const worker = workers.get(workerId)
    if (!worker || worker.active === false || worker.userId === actor?.id) return
    const phone = normalizePhone(worker.phone) || normalizePhone((after.users || []).find((item) => item.id === worker.userId)?.phone)
    if (!phone) return
    jobs.push({ phone, workerId, taskId: task.id, message: buildMessage({ kind, worker, task, state: after, actorName: actor?.name }) })
  }

  for (const task of after.tasks || []) {
    if (!isOpen(task)) continue
    const prev = beforeTasks.get(task.id)
    const now = assigneesOf(task)
    const was = prev ? assigneesOf(prev) : []
    for (const id of now.filter((item) => !was.includes(item))) tell(task, id, prev ? 'moved' : 'new')
    for (const id of was.filter((item) => !now.includes(item))) if (prev && isOpen(prev)) tell(task, id, 'removed')
    const managers = managersOf(task)
    const oldManagers = prev ? managersOf(prev) : []
    if (prev) for (const id of managers.filter((item) => !oldManagers.includes(item) && was.includes(item))) tell(task, id, 'manager')
  }

  // A note written on a blocked task goes to the people who work on it.
  const appUrl = (process.env.PUBLIC_URL || '').replace(/\/+$/, '')
  for (const task of after.tasks || []) {
    const prev = beforeTasks.get(task.id)
    if (!prev || task.status !== 'blocked') continue
    const seen = new Set((prev.comments || []).map((item) => item.id))
    for (const note of (task.comments || []).filter((item) => !seen.has(item.id) && (String(item.text || '').trim() || item.voiceDataUrl))) {
      const author = (after.users || []).find((item) => item.id === note.userId)?.name ?? actor?.name ?? ''
      for (const id of assigneesOf(task)) {
        const worker = workers.get(id)
        if (!worker || worker.active === false || worker.userId === note.userId) continue
        const phone = normalizePhone(worker.phone)
        if (!phone) continue
        const lines = [`مرحباً ${worker.name} 👋`, `📝 ملاحظة على المهمة المتوقفة «${task.title}»`, '', String(note.text || '').trim() ? String(note.text).slice(0, 600) : '🎤 ملاحظة صوتية، افتح الموقع للاستماع إليها']
        if (author) lines.push('', `— ${author}`)
        if (appUrl) lines.push(`🔗 ${appUrl}/tasks`)
        jobs.push({ phone, workerId: id, taskId: task.id, message: lines.join('\n') })
      }
    }
  }

  if (jobs.length > MAX_PER_SAVE) {
    console.warn(`WhatsApp: ${jobs.length} task messages in one save looks like an import or a reset, so none were sent`)
    return []
  }
  return jobs
}

// ---------- salary advance requests

/**
 * Every CEO number: the phone saved on each active admin-like login (Workers screen).
 * The old Settings list is only used while no login has a number yet, so nothing goes quiet during the change.
 */
function ceoPhones(state) {
  const own = (state?.users || [])
    .filter((user) => user.active !== false && actsAs(state.customRoles, user.role) === 'admin')
    .map((user) => normalizePhone(user.phone) || normalizePhone((state.workers || []).find((worker) => worker.userId === user.id)?.phone))
    .filter(Boolean)
  if (own.length) return [...new Set(own)]
  const parts = String(state?.settings?.ceoPhone ?? '').split(/[,،;\n]/)
  return [...new Set(parts.map(normalizePhone).filter(Boolean))]
}

/** Tell the CEO about each advance a worker has just asked for. */
export function planAdvanceRequests(before, after) {
  if (!before || !after) return []
  const phones = ceoPhones(after)
  if (!phones.length) return []
  const known = new Set((before.advances || []).map((item) => item.id))
  const fresh = (after.advances || []).filter((item) => item.status === 'pending' && !known.has(item.id))
  if (fresh.length > MAX_PER_SAVE) return []
  const currency = currencyWord(after.settings?.currency)
  const appUrl = (process.env.PUBLIC_URL || '').replace(/\/+$/, '')
  return fresh.flatMap((item) => {
    const worker = (after.workers || []).find((entry) => entry.id === item.workerId)
    const lines = ['💰 طلب سلفة جديد', `👤 ${worker?.name ?? '—'}`, `المبلغ: ${money(item.amount)} ${currency}`]
    if (worker?.monthlySalary) lines.push(`الراتب الشهري: ${money(worker.monthlySalary)} ${currency}`)
    if (item.note) lines.push(`📝 السبب: ${String(item.note).slice(0, 200)}`)
    lines.push('', 'للموافقة أو الرفض افتح الموقع.')
    if (appUrl) lines.push(`🔗 ${appUrl}/advances`)
    return phones.map((phone) => ({ phone, workerId: item.workerId, message: lines.join('\n') }))
  })
}

// ---------- supply requests

/** Tell the CEO about newly asked supplies, all from one save in one message. */
export function planSupplyRequests(before, after, actor) {
  if (!before || !after || actsAs(after.customRoles, actor?.role) === 'admin') return []
  const phones = ceoPhones(after)
  if (!phones.length) return []
  const known = new Set((before.supplyRequests || []).map((item) => item.id))
  const fresh = (after.supplyRequests || []).filter((item) => item.status === 'pending' && !known.has(item.id))
  if (!fresh.length || fresh.length > MAX_PER_SAVE) return []
  const appUrl = (process.env.PUBLIC_URL || '').replace(/\/+$/, '')
  const lines = ['📦 طلب خامات جديد', `👤 ${actor?.name ?? '—'}`]
  for (const item of fresh) {
    lines.push('', `• ${String(item.name).slice(0, 100)}${item.quantity ? ` — الكمية: ${String(item.quantity).slice(0, 40)}` : ''}`)
    if (item.taskTitle) lines.push(`📋 من المهمة: ${String(item.taskTitle).slice(0, 100)}`)
    if (item.note) lines.push(`📝 ${String(item.note).slice(0, 100)}`)
  }
  lines.push('', 'للموافقة أو الرفض افتح الموقع.')
  if (appUrl) lines.push(`🔗 ${appUrl}/supplies`)
  return phones.map((phone) => ({ phone, workerId: actor?.id, message: lines.join('\n').slice(0, 3000) }))
}

// ---------- expenses

/** Tell the CEO about each newly added expense that waits for a decision. */
export function planExpenseRequests(before, after, actor) {
  if (!before || !after || actsAs(after.customRoles, actor?.role) === 'admin') return []
  const phones = ceoPhones(after)
  if (!phones.length) return []
  const known = new Set((before.expenses || []).map((item) => item.id))
  const fresh = (after.expenses || []).filter((item) => item.status === 'pending' && !known.has(item.id))
  if (fresh.length > MAX_PER_SAVE) return []
  const currency = currencyWord(after.settings?.currency)
  const appUrl = (process.env.PUBLIC_URL || '').replace(/\/+$/, '')
  return fresh.flatMap((item) => {
    const worker = (after.workers || []).find((entry) => entry.id === item.workerId)
    const lines = ['🧾 مصروف جديد', `👤 ${worker?.name ?? '—'}`, `المبلغ: ${money(item.amount)} ${currency}`, `📅 التاريخ: ${item.date}`]
    if (item.note) lines.push(`📝 البيان: ${String(item.note).slice(0, 200)}`)
    lines.push('', 'للموافقة أو الرفض افتح الموقع.')
    if (appUrl) lines.push(`🔗 ${appUrl}/expenses`)
    return phones.map((phone) => ({ phone, workerId: item.workerId, message: lines.join('\n') }))
  })
}

// ---------- to-do notes

/** Tell a person when someone else leaves a note on their to-do list. Notes a person writes for themselves send nothing. */
export function planTodoNotes(before, after, actor) {
  if (!before || !after || after.settings?.notifyTasks === false) return []
  const known = new Set((before.todos || []).map((note) => note.id))
  const fresh = (after.todos || []).filter((note) => !known.has(note.id) && !note.done && note.userId !== note.createdBy)
  if (!fresh.length) return []
  const byPerson = new Map()
  for (const note of fresh) byPerson.set(note.userId, [...(byPerson.get(note.userId) || []), note])
  const appUrl = (process.env.PUBLIC_URL || '').replace(/\/+$/, '')
  const jobs = []
  for (const [userId, notes] of byPerson) {
    const user = (after.users || []).find((item) => item.id === userId)
    if (!user || user.active === false) continue
    const worker = (after.workers || []).find((item) => item.userId === userId)
    const phone = normalizePhone(worker?.phone) || normalizePhone(user.phone)
    if (!phone) continue
    const author = (after.users || []).find((item) => item.id === notes[0].createdBy)?.name ?? actor?.name ?? '—'
    const lines = [notes.length > 1 ? '📝 ملاحظات جديدة في قائمتك' : '📝 ملاحظة جديدة في قائمتك', `👤 من: ${author}`]
    for (const note of notes.slice(0, 5)) lines.push('', `• ${String(note.text).slice(0, 300)}`)
    lines.push('', 'افتح الموقع وعلّمها منجزة عند الانتهاء.')
    if (appUrl) lines.push(`🔗 ${appUrl}/todo`)
    jobs.push({ phone, workerId: worker?.id ?? userId, message: lines.join('\n').slice(0, 3000) })
  }
  return jobs.length > MAX_PER_SAVE ? [] : jobs
}

// ---------- sending: saved to an outbox first, so a sender that is offline delays a message instead of losing it

const KEEP_HOURS = 24
const WAITS = [3000, 15000, 60000, 300000]

let outbox = null
let running = false
let warned = false

/** Give the module the database. Messages still waiting from before a restart are picked up again. */
export function useOutbox(db, { every = 15000 } = {}) {
  db.exec(`CREATE TABLE IF NOT EXISTS outbox (
    id INTEGER PRIMARY KEY AUTOINCREMENT, phone TEXT NOT NULL, message TEXT NOT NULL, worker_id TEXT,
    expires_at INTEGER NOT NULL, next_at INTEGER NOT NULL DEFAULT 0, attempts INTEGER NOT NULL DEFAULT 0
  )`)
  outbox = {
    add: db.prepare('INSERT INTO outbox (phone, message, worker_id, expires_at) VALUES (?, ?, ?, ?)'),
    drop: db.prepare('DELETE FROM outbox WHERE id = ?'),
    expire: db.prepare('DELETE FROM outbox WHERE expires_at <= ?'),
    next: db.prepare('SELECT * FROM outbox WHERE next_at <= ? ORDER BY id LIMIT 1'),
    later: db.prepare('UPDATE outbox SET attempts = attempts + 1, next_at = ? WHERE id = ?'),
  }
  setInterval(() => void drain(), every).unref()
}

function configured() {
  const url = process.env.WHATSAPP_NOTIFY_URL
  const key = process.env.WHATSAPP_NOTIFY_KEY
  if (url && key) return { url, key }
  if (!warned) {
    warned = true
    console.log('WhatsApp task messages are off. Set WHATSAPP_NOTIFY_URL and WHATSAPP_NOTIFY_KEY to turn them on.')
  }
  return null
}

const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

function enqueue(jobs) {
  if (!outbox) return
  for (const job of jobs) {
    outbox.add.run(job.phone, job.message, job.workerId ?? null, job.expiresAt ?? Date.now() + KEEP_HOURS * 3600000)
  }
  void drain()
}

async function drain() {
  if (running || !outbox) return
  const settings = configured()
  if (!settings) return
  running = true
  try {
    for (;;) {
      outbox.expire.run(Date.now())
      const row = outbox.next.get(Date.now())
      if (!row) break
      let status = 0
      try {
        const res = await fetch(settings.url, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'x-notify-key': settings.key },
          body: JSON.stringify({ phone: row.phone, message: row.message }),
          signal: AbortSignal.timeout(30000),
        })
        status = res.status
      } catch {
        status = 0
      }
      if (status >= 200 && status < 300) {
        outbox.drop.run(row.id)
        console.log(`WhatsApp: message sent about worker ${row.worker_id}`)
      } else if (status === 400) {
        // The sender says this number or message can never go out, so trying again would not help.
        outbox.drop.run(row.id)
        console.warn(`WhatsApp: message about worker ${row.worker_id} was refused`)
      } else {
        outbox.later.run(Date.now() + WAITS[Math.min(row.attempts, WAITS.length - 1)], row.id)
        console.warn(`WhatsApp: sender not ready (${status || 'no answer'}), will retry`)
      }
      await pause(1500)
    }
  } finally {
    running = false
  }
}

export function notifyTaskChanges(before, after, actor) {
  try {
    const jobs = [...planNotifications(before, after, actor), ...planAdvanceRequests(before, after), ...planSupplyRequests(before, after, actor), ...planExpenseRequests(before, after, actor), ...planTodoNotes(before, after, actor)]
    if (!jobs.length || !configured()) return jobs.length
    enqueue(jobs)
    return jobs.length
  } catch (error) {
    console.warn(`WhatsApp: could not prepare task messages: ${error.message}`)
    return 0
  }
}

/** Called on a timer. Queues the reminders that are due; returns how many were queued. */
export function sendDueReminders(state, sent) {
  try {
    const jobs = planReminders(state, sent)
    if (jobs.length && configured()) enqueue(jobs)
    return jobs.length
  } catch (error) {
    console.warn(`WhatsApp: could not prepare reminders: ${error.message}`)
    return 0
  }
}

/** Every staff and CEO number, so the sales bot can tell them apart from customers. */
export function staffPhones(state) {
  const workers = (state?.workers || []).filter((worker) => worker.active !== false).map((worker) => normalizePhone(worker.phone))
  return [...new Set([...workers, ...ceoPhones(state)].filter(Boolean))]
}
