// WhatsApp messages to workers when a task is assigned or reassigned. The message is sent through
// Corevia-Bot, which owns the WhatsApp connection. Nothing here waits for a reply.
//
// Railway variables on this service:
//   WHATSAPP_NOTIFY_URL  e.g. https://your-bot.up.railway.app/api/notify
//   WHATSAPP_NOTIFY_KEY  the same value as NOTIFY_API_KEY on Corevia-Bot
//   PUBLIC_URL           (optional) this app's address, added to the message as a link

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
  const managerId = assigned.length > 1 ? task.managerId : undefined
  const iAmManager = !!managerId && managerId === worker.id
  const headline =
    kind === 'manager' ? 'أصبحت أنت المسؤول عن هذه المهمة' : kind === 'moved' ? 'تم تحويل مهمة إليك' : 'تم إسناد مهمة جديدة إليك'

  const lines = [`مرحباً ${worker.name} 👋`, `${headline}:`, '', `📋 المهمة: ${task.title}`]
  const details = String(task.description || '').trim()
  if (details) lines.push(`📝 التفاصيل: ${details.length > 200 ? `${details.slice(0, 200)}…` : details}`)
  if (others.length) lines.push(`👥 يعمل معك: ${others.join('، ')}`)
  if (iAmManager) lines.push('👑 أنت المسؤول عن هذه المهمة')
  else if (managerId && names.get(managerId)) lines.push(`👑 المسؤول عن المهمة: ${names.get(managerId)}`)

  const startsLater = task.startDate && new Date(task.startDate).getTime() > Date.now()
  if (startsLater) lines.push(`🕘 تبدأ: ${formatWhen(task.startDate, timeZone)}`)
  if (task.dueDate) lines.push(`⏰ موعد التسليم: ${formatWhen(task.dueDate, timeZone)}`)

  const bonus = amountFor(task.bonuses, worker.id)
  const penalty = amountFor(task.penalties, worker.id)
  if (bonus > 0) lines.push(`🎁 مكافأتك: ${money(bonus)} ${currency}${task.dueDate ? ' إذا أنجزتها قبل موعد التسليم' : ''}`)
  if (penalty > 0) lines.push(`⚠️ خصم: ${money(penalty)} ${currency}${task.dueDate ? ' إذا تأخرت عن موعد التسليم' : ''}`)

  lines.push('')
  if (startsLater) lines.push('ستظهر لك المهمة في الموقع عند موعد البدء.')
  if (managerId && !iAmManager) {
    lines.push(`▶️ ${names.get(managerId) || 'المسؤول'} هو من يغيّر حالة المهمة، وسيحوّلها إلى «قيد التنفيذ» عند البدء.`)
  } else if (iAmManager) {
    lines.push('▶️ أنت الوحيد الذي يمكنه تغيير حالتها. عند البدء في العمل افتح الموقع وحوّل حالة المهمة إلى «قيد التنفيذ».')
  } else {
    lines.push('▶️ عند البدء في العمل افتح الموقع وحوّل حالة المهمة إلى «قيد التنفيذ».')
  }
  if (task.dueDate && (bonus > 0 || penalty > 0)) {
    const who = managerId && !iAmManager ? `${names.get(managerId) || 'المسؤول'} ` : ''
    lines.push(`✅ ${who ? `${who}هو من يحوّل` : 'وعند الانتهاء حوّل'} المهمة إلى «تم» قبل موعد التسليم${bonus > 0 ? ' لتحصل على المكافأة' : ''}${penalty > 0 ? `${bonus > 0 ? '، وحتى لا يُطبَّق الخصم' : ' حتى لا يُطبَّق الخصم'}` : ''}.`)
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
  const managerId = assigned.length > 1 ? task.managerId : undefined
  const iAmManager = !!managerId && managerId === worker.id
  const minutes = Math.max(1, Math.round((new Date(task.dueDate).getTime() - Date.now()) / 60000))
  const left = minutes >= 90 ? (Math.round(minutes / 60) === 2 ? 'ساعتين' : `${Math.round(minutes / 60).toLocaleString('ar-EG')} ساعات`) : `${minutes.toLocaleString('ar-EG')} دقيقة`

  const lines = [`تذكير ⏰ ${worker.name}`, `اقترب موعد تسليم المهمة «${task.title}»`, `⏳ المتبقي: حوالي ${left} (${formatWhen(task.dueDate, timeZone)})`]
  if (task.status === 'todo') {
    lines.push(managerId && !iAmManager ? `▶️ المهمة لم تبدأ بعد. ${names.get(managerId) || 'المسؤول'} هو من يحوّلها إلى «قيد التنفيذ».` : '▶️ المهمة لم تبدأ بعد، حوّلها إلى «قيد التنفيذ» عند البدء.')
  } else if (task.status === 'blocked') {
    lines.push('⛔ المهمة متوقفة حالياً. أبلغ الإدارة إن كنت تحتاج مساعدة.')
  }
  const bonus = amountFor(task.bonuses, worker.id)
  const penalty = amountFor(task.penalties, worker.id)
  if (bonus > 0) lines.push(`🎁 مكافأتك: ${money(bonus)} ${currency} إذا أنجزتها قبل الموعد`)
  if (penalty > 0) lines.push(`⚠️ خصم: ${money(penalty)} ${currency} إذا تأخرت`)
  const who = managerId && !iAmManager ? `${names.get(managerId) || 'المسؤول'} هو من يحوّل` : 'حوّل'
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
      jobs.push({ phone, workerId: id, taskId: task.id, message: buildReminder({ worker, task, state }) })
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
    const phone = normalizePhone(worker.phone)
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
    const manager = now.length > 1 ? task.managerId : undefined
    const oldManager = was.length > 1 ? prev?.managerId : undefined
    if (prev && manager && manager !== oldManager && was.includes(manager) && now.includes(manager)) tell(task, manager, 'manager')
  }

  if (jobs.length > MAX_PER_SAVE) {
    console.warn(`WhatsApp: ${jobs.length} task messages in one save looks like an import or a reset, so none were sent`)
    return []
  }
  return jobs
}

// ---------- salary advance requests

/** Every CEO number in the setting, which may hold several separated by commas. */
function ceoPhones(settings) {
  const parts = String(settings?.ceoPhone ?? '').split(/[,،;\n]/)
  return [...new Set(parts.map(normalizePhone).filter(Boolean))]
}

/** Tell the CEO about each advance a worker has just asked for. */
export function planAdvanceRequests(before, after) {
  if (!before || !after) return []
  const phones = ceoPhones(after.settings)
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
  if (!before || !after || actor?.role === 'admin') return []
  const phones = ceoPhones(after.settings)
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
  if (!before || !after || actor?.role === 'admin') return []
  const phones = ceoPhones(after.settings)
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

// ---------- sending: one at a time, a short gap between messages, a few retries, never blocks a save

const queue = []
let running = false
let warned = false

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

async function deliver(job, settings) {
  const res = await fetch(settings.url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-notify-key': settings.key },
    body: JSON.stringify({ phone: job.phone, message: job.message }),
    signal: AbortSignal.timeout(30000),
  })
  if (!res.ok) throw new Error(`bot answered ${res.status}`)
}

async function drain() {
  if (running) return
  running = true
  try {
    while (queue.length) {
      const job = queue.shift()
      const settings = configured()
      if (!settings) continue
      for (const wait of [0, 3000, 15000, 60000]) {
        if (wait) await pause(wait)
        try {
          await deliver(job, settings)
          console.log(`WhatsApp: message sent about worker ${job.workerId}`)
          break
        } catch (error) {
          if (wait === 60000) console.warn(`WhatsApp: gave up on worker ${job.workerId}: ${error.message}`)
        }
      }
      await pause(1500)
    }
  } finally {
    running = false
  }
}

export function notifyTaskChanges(before, after, actor) {
  try {
    const jobs = [...planNotifications(before, after, actor), ...planAdvanceRequests(before, after), ...planSupplyRequests(before, after, actor), ...planExpenseRequests(before, after, actor)]
    if (!jobs.length || !configured()) return jobs.length
    queue.push(...jobs)
    void drain()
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
    if (jobs.length && configured()) {
      queue.push(...jobs)
      void drain()
    }
    return jobs.length
  } catch (error) {
    console.warn(`WhatsApp: could not prepare reminders: ${error.message}`)
    return 0
  }
}
