import type { AppState } from '../types'

const lists = [
  'users',
  'customRoles',
  'workers',
  'items',
  'transactions',
  'tasks',
  'taskTemplates',
  'recipes',
  'productionOrders',
  'qcChecks',
  'purchaseRequests',
  'quotations',
  'invoices',
  'attendance',
  'payrollRuns',
  'advances',
  'payAdjustments',
  'expenses',
  'serials',
  'leads',
  'supplyRequests',
  'alerts',
  'audit',
] as const

type ListKey = (typeof lists)[number]
type RecordItem = { id: string; updatedAt?: string }

function pickRecord(local: RecordItem, remote: RecordItem) {
  const localTime = local.updatedAt ? Date.parse(local.updatedAt) : 0
  const remoteTime = remote.updatedAt ? Date.parse(remote.updatedAt) : 0
  if (localTime === 0 && remoteTime === 0) return local
  return localTime >= remoteTime ? local : remote
}

function mergeList<T extends RecordItem>(local: T[], remote: T[]) {
  const localById = new Map(local.map((item) => [item.id, item]))
  const remoteIds = new Set(remote.map((item) => item.id))
  const kept = remote.map((item) => {
    const mine = localById.get(item.id)
    return mine ? (pickRecord(mine, item) as T) : item
  })
  const added = local.filter((item) => !remoteIds.has(item.id))
  return [...added, ...kept]
}

/** Keep this browser's sign-in, and keep records the other person just created. */
export function mergeLiveState(local: AppState, remote: AppState): AppState {
  const next: AppState = { ...remote, currentUserId: local.currentUserId }
  const bag = next as unknown as Record<ListKey, RecordItem[]>
  for (const key of lists) {
    bag[key] = mergeList(local[key] as RecordItem[], remote[key] as RecordItem[])
  }
  return next
}
