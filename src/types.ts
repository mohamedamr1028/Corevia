export type Role =
  | 'admin'
  | 'supervisor'
  | 'storekeeper'
  | 'worker'
  | 'viewer'

export type TaskType = 'production' | 'inventory' | 'general'
export type TaskStatus = 'todo' | 'in_progress' | 'blocked' | 'done'
export type TaskPriority = 'low' | 'medium' | 'high' | 'urgent'
export type StockTxnType = 'receipt' | 'issue' | 'return' | 'adjustment'
export type AlertSeverity = 'low' | 'medium' | 'high'

export interface User {
  id: string
  name: string
  email: string
  role: Role
  password: string
  active: boolean
  avatarColor: string
}

export interface Worker {
  id: string
  name: string
  department: string
  team: string
  active: boolean
  userId?: string
  phone?: string
  skills: string[]
}

export interface InventoryItem {
  id: string
  sku: string
  name: string
  unit: string
  category: string
  cost: number
  minStock: number
  supplier?: string
  location?: string
  notes?: string
  createdAt: string
  updatedAt: string
}

export interface StockTransaction {
  id: string
  itemId: string
  type: StockTxnType
  quantity: number
  balanceAfter: number
  reason?: string
  reference?: string
  taskId?: string
  userId: string
  createdAt: string
}

export interface TaskComment {
  id: string
  userId: string
  text: string
  createdAt: string
}

export interface Task {
  id: string
  title: string
  description: string
  type: TaskType
  status: TaskStatus
  priority: TaskPriority
  assigneeId?: string
  creatorId: string
  dueDate?: string
  relatedItemId?: string
  comments: TaskComment[]
  history: { at: string; text: string; userId: string }[]
  createdAt: string
  updatedAt: string
}

export interface Alert {
  id: string
  severity: AlertSeverity
  title: string
  message: string
  module: string
  resolved: boolean
  createdAt: string
}

export interface AuditEntry {
  id: string
  userId: string
  action: string
  module: string
  details: string
  createdAt: string
}

export interface AppSettings {
  companyName: string
  currency: string
  timezone: string
  language: 'en' | 'ar'
  allowNegativeStock: boolean
}

export interface AppState {
  users: User[]
  workers: Worker[]
  items: InventoryItem[]
  transactions: StockTransaction[]
  tasks: Task[]
  alerts: Alert[]
  audit: AuditEntry[]
  settings: AppSettings
  currentUserId: string | null
}
