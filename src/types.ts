export type Role =
  | 'admin'
  | 'supervisor'
  | 'storekeeper'
  | 'worker'
  | 'viewer'

export interface CustomRole {
  id: string
  name: string
  /** Which built-in role decides create, edit, and approve actions. */
  actsAs: Role
}

export type TaskType = 'production' | 'inventory' | 'general'
export type TaskStatus = 'todo' | 'in_progress' | 'blocked' | 'done'
export type TaskActivity = 'general' | 'inventory' | 'testing'
export type StockTxnType = 'receipt' | 'issue' | 'return' | 'adjustment'
export type AlertSeverity = 'low' | 'medium' | 'high'

export interface User {
  id: string
  name: string
  email: string
  role: string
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
  dailyWage?: number
  monthlySalary?: number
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

export interface MediaNote {
  imageDataUrl?: string
  voiceDataUrl?: string
}

export interface TaskComment extends MediaNote {
  id: string
  userId: string
  text: string
  createdAt: string
}

export interface RewardDecision {
  workerId: string
  status: 'pending' | 'approved' | 'rejected'
  decidedBy?: string
  decidedAt?: string
}

export interface TaskReward {
  kind: 'bonus' | 'penalty'
  status: 'pending' | 'approved' | 'rejected'
  amount: number
  raisedAt: string
  decidedBy?: string
  decidedAt?: string
  decisions?: RewardDecision[]
}

export interface TaskFollowUp {
  title: string
  description: string
  assigneeIds: string[]
  activity: TaskActivity
  relatedItemId?: string
  recipeId?: string
  templateId?: string
}

export interface RecipeLine {
  itemId: string
  quantity: number
}

export interface Recipe {
  id: string
  name: string
  outputName: string
  notes?: string
  lines: RecipeLine[]
}

export interface ProductionOrder {
  id: string
  recipeId: string
  quantity: number
  status: 'planned' | 'released' | 'done'
  taskId?: string
  createdAt: string
}

export interface QcCheck {
  id: string
  taskId: string
  result: 'pass' | 'fail'
  notes: string
  createdAt: string
}

export interface QuoteLine {
  recipeId?: string
  itemId?: string
  quantity: number
  unitPrice: number
}

export interface Quotation {
  id: string
  customer: string
  status: 'draft' | 'accepted' | 'delivered' | 'cancelled'
  lines: QuoteLine[]
  orderIds: string[]
  invoiceId?: string
  createdAt: string
}

export interface Invoice {
  id: string
  quotationId: string
  customer: string
  amount: number
  paid: number
  createdAt: string
}

export interface AttendanceMark {
  id: string
  workerId: string
  day: string
  present: boolean
}

export interface PayrollLine {
  workerId: string
  days: number
  wage: number
  bonus: number
  penalty: number
  advance: number
  net: number
}

export interface SalaryAdvance {
  id: string
  workerId: string
  amount: number
  date: string
  note: string
  createdAt: string
  /** Set when a payroll run deducts this advance. */
  payrollRunId?: string
}

export interface PayrollRun {
  id: string
  period: string
  lines: PayrollLine[]
  createdAt: string
}

export type ServiceKind = 'battery_change' | 'service' | 'inspection'
export type LeadStatus = 'scheduled' | 'on_site' | 'done' | 'cancelled'

export interface LeadNote {
  id: string
  userId: string
  text: string
  createdAt: string
}

export interface Lead {
  id: string
  firstName: string
  lastName: string
  phone: string
  email?: string
  street: string
  city: string
  area: string
  service: ServiceKind
  appointmentAt: string
  workerId?: string
  status: LeadStatus
  photoDataUrl?: string
  notes: LeadNote[]
  taskId?: string
  createdAt: string
}

export interface SerialUnit {
  id: string
  code: string
  recipeId: string
  taskId?: string
  orderId?: string
  createdAt: string
}

export interface PurchaseRequest {
  id: string
  itemId: string
  quantity: number
  status: 'open' | 'ordered'
  createdAt: string
}

export interface TaskTemplate {
  id: string
  title: string
  description: string
  type: TaskType
  activity: TaskActivity
  recipeId?: string
  relatedItemId?: string
}

export interface Task extends MediaNote {
  id: string
  title: string
  description: string
  type: TaskType
  status: TaskStatus
  /** Legacy single assignee. Prefer assigneeIds. */
  assigneeId?: string
  assigneeIds?: string[]
  activity?: TaskActivity
  creatorId: string
  dueDate?: string
  relatedItemId?: string
  parentTaskId?: string
  followUps?: TaskFollowUp[]
  templateId?: string
  recipeId?: string
  reward?: TaskReward
  /** Set once, when this task opens the next step, so Done cannot open it again. */
  spawnedTaskId?: string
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
  bonusAmount: number
  penaltyAmount: number
  /** Paths each role may open. Missing means every screen. The built-in admin always has every screen. */
  screenAccess?: Partial<Record<string, string[]>>
}

export interface AppState {
  users: User[]
  customRoles: CustomRole[]
  workers: Worker[]
  items: InventoryItem[]
  transactions: StockTransaction[]
  tasks: Task[]
  taskTemplates: TaskTemplate[]
  recipes: Recipe[]
  productionOrders: ProductionOrder[]
  qcChecks: QcCheck[]
  purchaseRequests: PurchaseRequest[]
  quotations: Quotation[]
  invoices: Invoice[]
  attendance: AttendanceMark[]
  payrollRuns: PayrollRun[]
  advances: SalaryAdvance[]
  serials: SerialUnit[]
  leads: Lead[]
  alerts: Alert[]
  audit: AuditEntry[]
  settings: AppSettings
  currentUserId: string | null
}
