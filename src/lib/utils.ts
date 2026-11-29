import type { InventoryItem, StockTransaction } from '../types'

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
