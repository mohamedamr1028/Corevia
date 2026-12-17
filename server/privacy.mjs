// Who may read and write what. The browser only ever receives a view of the data that its
// signed-in person is allowed to see, and what it sends back is merged into the full data here,
// so hidden records can never be lost or overwritten from a restricted browser.
import { randomBytes, scryptSync, timingSafeEqual } from 'node:crypto'

const BUILT_IN_ROLES = ['admin', 'supervisor', 'storekeeper', 'worker', 'viewer']

export function actsAs(customRoles, role) {
  if (!role) return 'viewer'
  if (BUILT_IN_ROLES.includes(role)) return role
  return (customRoles || []).find((item) => item.id === role)?.actsAs ?? 'viewer'
}

// ---------- passwords

export function isHashed(value) {
  return typeof value === 'string' && value.startsWith('scrypt$')
}

export function hashPassword(plain) {
  const salt = randomBytes(16).toString('hex')
  const hash = scryptSync(String(plain), salt, 32).toString('hex')
  return `scrypt$${salt}$${hash}`
}

export function checkPassword(stored, given) {
  if (typeof stored !== 'string' || !stored) return false
  if (!isHashed(stored)) {
    // Older records kept the password as plain text. They are hashed on the next save.
    return stored === given
  }
  const [, salt, hash] = stored.split('$')
  const expected = Buffer.from(hash, 'hex')
  const actual = scryptSync(String(given), salt, expected.length)
  return expected.length === actual.length && timingSafeEqual(expected, actual)
}

/** Hash any password that is still plain text. */
export function hashPasswords(state) {
  let changed = false
  const users = (state.users || []).map((user) => {
    if (user.password && !isHashed(user.password)) {
      changed = true
      return { ...user, password: hashPassword(user.password) }
    }
    return user
  })
  return { state: changed ? { ...state, users } : state, changed }
}

// ---------- helpers

function assigneesOf(task) {
  if (task.assigneeIds?.length) return task.assigneeIds
  return task.assigneeId ? [task.assigneeId] : []
}

function workerOf(state, user) {
  return (state.workers || []).find((worker) => worker.userId === user.id)?.id
}

const MONEY_AUDIT = ['payroll', 'expenses']
const hiddenAudit = (entry, userId) => MONEY_AUDIT.includes(entry.module) && entry.userId !== userId

// ---------- what a person may read

export function viewFor(state, user) {
  const cap = actsAs(state.customRoles, user.role)
  // Nobody receives anyone's password or hash.
  const users = (state.users || []).map((item) => ({ ...item, password: '' }))
  const base = { ...state, users, currentUserId: null }
  if (cap === 'admin' || cap === 'supervisor') return base

  const me = workerOf(state, user)
  const mine = (item) => !!me && item.workerId === me
  return {
    ...base,
    // Other people's pay stays on the server.
    workers: (state.workers || []).map((worker) => {
      if (worker.id === me) return worker
      const { dailyWage: _d, monthlySalary: _m, ...rest } = worker
      return rest
    }),
    advances: (state.advances || []).filter(mine),
    expenses: (state.expenses || []).filter(mine),
    attendance: (state.attendance || []).filter(mine),
    payrollRuns: (state.payrollRuns || [])
      .map((run) => ({ ...run, lines: (run.lines || []).filter(mine) }))
      .filter((run) => run.lines.length),
    audit: (state.audit || []).filter((entry) => !hiddenAudit(entry, user.id)),
    // Bonus and penalty plans of tasks that are not theirs.
    tasks: (state.tasks || []).map((task) => {
      if (me && assigneesOf(task).includes(me)) return task
      const { bonuses: _b, penalties: _p, reward: _r, ...rest } = task
      return {
        ...rest,
        followUps: task.followUps?.map(({ bonuses: _fb, penalties: _fp, ...step }) => step),
      }
    }),
  }
}

// ---------- what a person may write

const DECISION_FIELDS = ['status', 'paidAt', 'paidBy', 'decidedBy', 'decidedAt', 'payrollRunId']

function mergeExpenses(server, client, cap, me) {
  const full = cap === 'supervisor'
  const clientById = new Map(client.map((item) => [item.id, item]))
  const serverIds = new Set(server.map((item) => item.id))
  const out = []
  for (const item of server) {
    const visible = full || item.workerId === me
    const sent = clientById.get(item.id)
    if (!visible || sent) {
      out.push(item)
      continue
    }
    // The browser dropped it. Only the person's own waiting, unpaid request can be taken back.
    const takeBack = item.workerId === me && item.status === 'pending' && !item.paidAt && !item.payrollRunId
    if (!takeBack) out.push(item)
  }
  for (const item of client) {
    if (serverIds.has(item.id)) continue
    if (!(item.workerId === me || full)) continue
    const fresh = { ...item }
    for (const field of DECISION_FIELDS) delete fresh[field]
    out.push({ ...fresh, status: 'pending' })
  }
  return out
}

function mergeTasks(server, client, me) {
  const serverById = new Map(server.map((task) => [task.id, task]))
  return client.map((task) => {
    const before = serverById.get(task.id)
    if (!before) return task
    if (me && assigneesOf(before).includes(me)) return task
    // Not their task: its bonus and penalty plan is not theirs to change.
    return {
      ...task,
      bonuses: before.bonuses,
      penalties: before.penalties,
      reward: before.reward,
      followUps: before.followUps,
    }
  })
}

function mergeUsers(server, client, cap) {
  const clientById = new Map(client.map((user) => [user.id, user]))
  return server.map((user) => {
    const sent = clientById.get(user.id)
    if (!sent) return user
    if (cap === 'admin') {
      const next = { ...sent }
      if (!next.password) next.password = user.password
      else if (!isHashed(next.password)) next.password = hashPassword(next.password)
      return next
    }
    if (cap === 'supervisor') return { ...user, name: sent.name, active: sent.active }
    return user
  })
}

/** Put what a browser sent into the full data, keeping everything it was not allowed to see or change. */
export function mergeFor(server, client, user) {
  const cap = actsAs(server.customRoles, user.role)
  const me = workerOf(server, user)

  if (cap === 'admin') {
    const known = new Set((server.users || []).map((item) => item.id))
    const sentUsers = client.users || []
    const kept = mergeUsers(server.users || [], sentUsers, cap)
    const sentIds = new Set(sentUsers.map((item) => item.id))
    const added = sentUsers
      .filter((item) => !known.has(item.id))
      .map((item) => ({ ...item, password: item.password ? (isHashed(item.password) ? item.password : hashPassword(item.password)) : hashPassword(randomBytes(9).toString('base64url')) }))
    // An admin may remove a login, but never their own.
    const users = [...added, ...kept.filter((item) => sentIds.has(item.id) || item.id === user.id)]
    return { ...client, users, currentUserId: null }
  }

  const merged = {
    ...client,
    currentUserId: null,
    users: mergeUsers(server.users || [], client.users || [], cap),
    customRoles: server.customRoles,
    settings: server.settings,
    payrollRuns: server.payrollRuns,
    expenses: mergeExpenses(server.expenses || [], client.expenses || [], cap, me),
    tasks: cap === 'supervisor' ? client.tasks : mergeTasks(server.tasks || [], client.tasks || [], me),
  }
  if (cap !== 'supervisor') {
    merged.workers = server.workers
    merged.advances = server.advances
    merged.attendance = server.attendance
    const hidden = (server.audit || []).filter((entry) => hiddenAudit(entry, user.id))
    merged.audit = [...(client.audit || []), ...hidden]
      .sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)))
      .slice(0, 200)
  }
  return merged
}
