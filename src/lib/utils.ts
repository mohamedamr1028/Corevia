import type { InventoryItem, PayrollAdjustment, PayrollExpense, PersonAmount, RewardDecision, StockTransaction, Task, TaskReward, WorkerExpense } from '../types'

/** No start date means the task is visible as soon as it is created. */
export function taskHasStarted(task: { startDate?: string }, now = Date.now()) {
  if (!task.startDate) return true
  const start = new Date(task.startDate).getTime()
  return Number.isNaN(start) || start <= now
}

export function taskAssignees(task: Pick<Task, 'assigneeIds' | 'assigneeId'>) {
  if (task.assigneeIds?.length) return task.assigneeIds
  return task.assigneeId ? [task.assigneeId] : []
}

export function rewardDecisions(task: Pick<Task, 'assigneeIds' | 'assigneeId' | 'reward'>): RewardDecision[] {
  if (!task.reward) return []
  if (task.reward.decisions?.length) return task.reward.decisions
  return taskAssignees(task).map((workerId) => ({
    workerId,
    status: task.reward!.status,
    decidedBy: task.reward!.decidedBy,
    decidedAt: task.reward!.decidedAt,
  }))
}

export function rewardWaiting(task: Pick<Task, 'assigneeIds' | 'assigneeId' | 'reward'>) {
  if (!task.reward) return false
  const decisions = rewardDecisions(task)
  if (!decisions.length) return task.reward.status === 'pending'
  return decisions.some((item) => item.status === 'pending')
}

export function workerRewardApproved(task: Pick<Task, 'assigneeIds' | 'assigneeId' | 'reward'>, workerId: string) {
  return rewardDecisions(task).some((item) => item.workerId === workerId && item.status === 'approved')
}

export function workerRewardInPeriod(
  task: Pick<Task, 'id' | 'title' | 'assigneeIds' | 'assigneeId' | 'reward'>,
  workerId: string,
  period: string,
) {
  const line = payrollAdjustment(task, workerId, period)
  return !!line && line.status === 'approved'
}

export function payrollAdjustment(
  task: Pick<Task, 'id' | 'title' | 'assigneeIds' | 'assigneeId' | 'reward'>,
  workerId: string,
  period: string,
): PayrollAdjustment | null {
  if (!task.reward) return null
  const decision = rewardDecisions(task).find((item) => item.workerId === workerId)
  if (!decision || decision.status === 'pending') return null
  const when = decision.decidedAt || task.reward.decidedAt || task.reward.raisedAt
  if (!when?.startsWith(period)) return null
  const amount = decision.amount ?? task.reward.amount
  if (amount <= 0) return null
  return {
    taskId: task.id,
    title: task.title,
    kind: decision.kind ?? task.reward.kind,
    status: decision.status,
    amount,
    decidedAt: when,
  }
}

export function workerPayrollAdjustments(
  tasks: Pick<Task, 'id' | 'title' | 'assigneeIds' | 'assigneeId' | 'reward'>[],
  workerId: string,
  period: string,
) {
  return tasks
    .flatMap((task) => {
      const line = payrollAdjustment(task, workerId, period)
      return line ? [line] : []
    })
    .sort((a, b) => (a.decidedAt ?? '').localeCompare(b.decidedAt ?? ''))
}

/**
 * Expenses payroll collects for a month: the ones the admin did not pay directly and has not
 * settled in an earlier run. Approved ones are added to the worker, rejected ones stay listed
 * but are not counted. Expenses still waiting for a decision are left out and carry over.
 * Older months count too, so an expense decided after its month's payroll is collected in the next run.
 */
export function workerPayrollExpenses(
  expenses: Pick<WorkerExpense, 'id' | 'workerId' | 'amount' | 'date' | 'note' | 'status' | 'paidAt' | 'payrollRunId'>[],
  workerId: string,
  period: string,
): PayrollExpense[] {
  return expenses
    .filter(
      (item) =>
        item.workerId === workerId &&
        !item.paidAt &&
        !item.payrollRunId &&
        item.status !== 'pending' &&
        // Anything dated up to this month that was never settled, so a late decision is not stranded.
        item.date.slice(0, 7) <= period,
    )
    .map((item) => ({
      expenseId: item.id,
      date: item.date,
      note: item.note,
      status: item.status as 'approved' | 'rejected',
      amount: item.amount,
    }))
    .sort((a, b) => a.date.localeCompare(b.date))
}

export function rewardLabel(task: Pick<Task, 'assigneeIds' | 'assigneeId' | 'reward'>) {
  if (!task.reward) return ''
  const decisions = rewardDecisions(task)
  if (!decisions.length) return task.reward.status
  const waiting = decisions.filter((item) => item.status === 'pending').length
  if (waiting) return `${waiting} waiting`
  const approved = decisions.filter((item) => item.status === 'approved').length
  if (approved === decisions.length) return 'approved'
  if (!approved) return 'rejected'
  return `${approved} of ${decisions.length} approved`
}

export function personAmount(lines: PersonAmount[] | undefined, workerId: string) {
  return lines?.find((line) => line.workerId === workerId)?.amount ?? 0
}

/**
 * What the admin reviews once a task is finished in time or runs late, for the people who have an amount on it.
 * A late task is reviewed even with only a bonus planned, so the admin can still choose to give it.
 */
export function rewardFromPlan(
  task: Pick<Task, 'assigneeIds' | 'assigneeId' | 'bonuses' | 'penalties'>,
  kind: TaskReward['kind'],
  raisedAt: string,
): TaskReward | null {
  const lines = kind === 'bonus' ? task.bonuses : task.penalties
  const decisions = taskAssignees(task).flatMap((workerId) => {
    const amount = personAmount(lines, workerId)
    const late = kind === 'penalty'
    if (amount <= 0 && !(late && personAmount(task.bonuses, workerId) > 0)) return []
    return [{ workerId, status: 'pending' as const, amount }]
  })
  if (!decisions.length) return null
  return {
    kind,
    status: 'pending',
    amount: decisions[0].amount,
    raisedAt,
    decisions,
  }
}

export function keptAmounts(assigneeIds: string[], lines?: PersonAmount[]) {
  return (lines ?? []).filter((line) => assigneeIds.includes(line.workerId) && line.amount > 0)
}

/** Managers only exist when two or more people share a task, and each must be one of them. */
export function keptManagers(assigneeIds: string[], managerIds?: string[]) {
  if (assigneeIds.length < 2) return undefined
  const kept = [...new Set(managerIds ?? [])].filter((id) => assigneeIds.includes(id))
  return kept.length ? kept : undefined
}

/** Everyone who manages a task. Older tasks kept a single managerId. */
export function taskManagers(task: Pick<Task, 'assigneeIds' | 'assigneeId' | 'managerId' | 'managerIds'>) {
  const assigned = taskAssignees(task)
  if (assigned.length < 2) return []
  const ids = task.managerIds ?? (task.managerId ? [task.managerId] : [])
  return ids.filter((id) => assigned.includes(id))
}

export function canMoveTask(
  task: Pick<Task, 'assigneeIds' | 'assigneeId' | 'managerId' | 'managerIds'>,
  userId: string | undefined,
  workers: { id: string; userId?: string }[],
  capability: string,
) {
  if (!userId) return false
  if (capability === 'admin' || capability === 'supervisor') return true
  if (capability !== 'worker') return false
  const mine = workers.find((worker) => worker.userId === userId)
  if (!mine) return false
  const assigned = taskAssignees(task)
  if (assigned.length && !assigned.includes(mine.id)) return false
  const managers = taskManagers(task)
  if (managers.length) return managers.includes(mine.id)
  return true
}

export function openReward(
  task: Pick<Task, 'assigneeIds' | 'assigneeId'>,
  kind: TaskReward['kind'],
  amount: number,
  raisedAt: string,
): TaskReward {
  return {
    kind,
    status: 'pending',
    amount,
    raisedAt,
    decisions: taskAssignees(task).map((workerId) => ({ workerId, status: 'pending' })),
  }
}

export function uid(prefix = 'id') {
  return `${prefix}-${Math.random().toString(36).slice(2, 9)}-${Date.now().toString(36)}`
}

export function formatEGP(value: number, currency = 'EGP') {
  return `${currency} ${value.toLocaleString('en-EG', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`
}

export function getBalance(itemId: string, transactions: StockTransaction[]) {
  const related = transactions
    .filter((t) => t.itemId === itemId)
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt))
  if (!related.length) return 0
  return related[related.length - 1].balanceAfter
}

export function inventoryValue(items: InventoryItem[], transactions: StockTransaction[]) {
  return items.reduce((sum, item) => sum + getBalance(item.id, transactions) * item.cost, 0)
}

export function isLowStock(item: InventoryItem, transactions: StockTransaction[]) {
  return getBalance(item.id, transactions) <= item.minStock
}

/** Parts still short for these recipe steps. Steps without a recipe are ignored. */
export function recipeShortages(
  steps: { title: string; recipeId?: string }[],
  recipes: { id: string; lines: { itemId: string; quantity: number }[] }[],
  items: { id: string; name: string }[],
  transactions: StockTransaction[],
) {
  const need = new Map<string, { qty: number; steps: string[] }>()
  for (const step of steps) {
    if (!step.recipeId) continue
    const recipe = recipes.find((item) => item.id === step.recipeId)
    if (!recipe) continue
    for (const line of recipe.lines) {
      const current = need.get(line.itemId) ?? { qty: 0, steps: [] }
      current.qty += line.quantity
      if (!current.steps.includes(step.title)) current.steps.push(step.title)
      need.set(line.itemId, current)
    }
  }
  const shortages: string[] = []
  for (const [itemId, info] of need) {
    const onHand = getBalance(itemId, transactions)
    if (onHand < info.qty) {
      const name = items.find((item) => item.id === itemId)?.name ?? itemId
      shortages.push(`${name}: need ${info.qty}, on hand ${onHand} (${info.steps.join(', ')})`)
    }
  }
  return shortages
}

export function initials(name: string) {
  return name
    .split(' ')
    .map((p) => p[0])
    .join('')
    .slice(0, 2)
    .toUpperCase()
}

export function roleLabel(role: string, lang: 'en' | 'ar' = 'en') {
  const map: Record<string, string> =
    lang === 'ar'
      ? {
          admin: 'مدير النظام',
          supervisor: 'مشرف التشغيل',
          storekeeper: 'أمين المخزن',
          worker: 'عامل',
          viewer: 'مشاهد',
        }
      : {
          admin: 'System Administrator',
          supervisor: 'Operations Supervisor',
          storekeeper: 'Warehouse Storekeeper',
          worker: 'Worker / Technician',
          viewer: 'Manager / Viewer',
        }
  return map[role] ?? role
}

/**
 * Friday 00:00 after the Thursday that ends this work week.
 * The week runs Sunday through Thursday. A task finished Friday or Saturday
 * stays until the following Thursday ends.
 */
export function workWeekArchiveAt(date: Date) {
  const end = new Date(date)
  end.setHours(0, 0, 0, 0)
  const day = end.getDay()
  const daysUntilThursday = day <= 4 ? 4 - day : 11 - day
  end.setDate(end.getDate() + daysUntilThursday + 1)
  return end
}

export function taskFinishedAt(task: Pick<Task, 'completedAt' | 'updatedAt' | 'history'>) {
  if (task.completedAt) return task.completedAt
  const marked = [...(task.history ?? [])].reverse().find((entry) => entry.text.startsWith('Status → done'))
  return marked?.at || task.updatedAt
}

export function isWeeklyArchived(
  task: Pick<Task, 'status' | 'archivedAt' | 'completedAt' | 'updatedAt' | 'history'>,
  now = new Date(),
) {
  if (task.status !== 'done') return false
  if (task.archivedAt) return true
  const finished = taskFinishedAt(task)
  if (!finished) return false
  return now.getTime() >= workWeekArchiveAt(new Date(finished)).getTime()
}

export function archiveWeeklyDone(tasks: Task[], now = new Date()) {
  const at = now.toISOString()
  let changed = false
  const next = tasks.map((task) => {
    if (!isWeeklyArchived(task, now) || task.archivedAt) return task
    changed = true
    return {
      ...task,
      completedAt: task.completedAt || taskFinishedAt(task),
      archivedAt: at,
      history: [
        ...task.history,
        { at, text: 'Archived after Thursday, the end of the work week', userId: task.creatorId },
      ],
    }
  })
  return changed ? next : tasks
}

export function inProgressOpenedAt(task: Pick<Task, 'status' | 'history'>) {
  if (task.status !== 'in_progress') return null
  const marked = [...(task.history ?? [])].reverse().find((entry) => entry.text.startsWith('Status → in_progress'))
  return marked?.at ?? null
}

export function openDuration(from: string, now = Date.now()) {
  const start = new Date(from).getTime()
  if (Number.isNaN(start)) return ''
  const total = Math.max(0, Math.floor((now - start) / 1000))
  const hours = Math.floor(total / 3600)
  const minutes = Math.floor((total % 3600) / 60)
  const seconds = total % 60
  if (hours) return `${hours}h ${minutes}m`
  if (minutes) return `${minutes}m ${seconds}s`
  return `${seconds}s`
}

export function statusLabel(status: string, lang: 'en' | 'ar' = 'en') {
  const map: Record<string, string> =
    lang === 'ar'
      ? { todo: 'للتنفيذ', in_progress: 'قيد التنفيذ', blocked: 'متوقفة', done: 'منجزة' }
      : { todo: 'To Do', in_progress: 'In Progress', blocked: 'Blocked', done: 'Done' }
  return map[status] ?? status
}

export function isApprovedAdvance(advance: { status?: string }) {
  return !advance.status || advance.status === 'approved'
}

/** Advances this month's payroll still has to deduct. A request approved after its month was saved moves to the next one. */
export function advancesDue<T extends { workerId: string; date: string; status?: string; requestedBy?: string; payrollRunId?: string }>(
  advances: T[],
  runs: { period: string }[],
  workerId: string,
  period: string,
): T[] {
  return advances.filter((item) => {
    if (item.workerId !== workerId || item.payrollRunId || !isApprovedAdvance(item)) return false
    const month = item.date.slice(0, 7)
    return month === period || (!!item.requestedBy && month < period && runs.some((run) => run.period === month))
  })
}

/**
 * Direct bonuses and penalties a month shows, as payroll lines. Anything from an earlier month that no
 * saved payroll has included is carried into this one, so a late entry is never lost.
 */
export function directAdjustments(
  list: { id: string; workerId: string; kind: 'bonus' | 'penalty'; amount: number; date: string; reason: string; payrollRunId?: string }[],
  workerId: string,
  period: string,
  onlyUnpaid = false,
): PayrollAdjustment[] {
  return list
    .filter((item) => {
      if (item.workerId !== workerId) return false
      const month = item.date.slice(0, 7)
      if (item.payrollRunId) return !onlyUnpaid && month === period
      return month <= period
    })
    .map((item) => ({ taskId: item.id, title: item.reason, kind: item.kind, status: 'approved' as const, amount: item.amount, decidedAt: item.date }))
}
