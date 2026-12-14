import type { InventoryItem, RewardDecision, StockTransaction, Task, TaskReward } from '../types'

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
  task: Pick<Task, 'assigneeIds' | 'assigneeId' | 'reward'>,
  workerId: string,
  period: string,
) {
  if (!task.reward || !workerRewardApproved(task, workerId)) return false
  const decision = rewardDecisions(task).find((item) => item.workerId === workerId)
  const when = decision?.decidedAt || task.reward.decidedAt || task.reward.raisedAt
  return when.startsWith(period)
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

export function roleLabel(role: string) {
  const map: Record<string, string> = {
    admin: 'System Administrator',
    supervisor: 'Operations Supervisor',
    storekeeper: 'Warehouse Storekeeper',
    worker: 'Worker / Technician',
    viewer: 'Manager / Viewer',
  }
  return map[role] ?? role
}

export function statusLabel(status: string) {
  const map: Record<string, string> = {
    todo: 'To Do',
    in_progress: 'In Progress',
    blocked: 'Blocked',
    done: 'Done',
  }
  return map[status] ?? status
}
