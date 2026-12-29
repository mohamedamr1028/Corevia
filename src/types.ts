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

/** One note on a person's to-do list. Private to the owner and to whoever wrote it for them. */
export interface TodoNote {
  id: string
  /** Whose list it is on. */
  userId: string
  /** Who wrote it. Different from userId when an admin leaves a note for someone. */
  createdBy: string
  text: string
  done: boolean
  createdAt: string
  doneAt?: string
}

export interface User {
  id: string
  name: string
  email: string
  role: string
  password: string
  active: boolean
  avatarColor: string
  /** WhatsApp number of a CEO (an admin-like login). Told about advance, supply and expense requests. */
  phone?: string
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

export interface MissingSupply {
  name: string
  quantity?: string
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
  /** What the admin chose for this person. Missing means the kind the deadline raised. */
  kind?: 'bonus' | 'penalty'
  /** This person's amount. Older rewards used the single amount on the task. */
  amount?: number
  decidedBy?: string
  decidedAt?: string
}

export interface PersonAmount {
  workerId: string
  amount: number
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
  type?: TaskType
  relatedItemId?: string
  recipeId?: string
  templateId?: string
  /** This step's own due time. Its bonus or penalty is judged from this, not the task before it. */
  dueDate?: string
  /** Set only when this step has more than one assignee. Only these people can move it. */
  managerIds?: string[]
  /** Legacy single manager. Read through taskManagers. */
  managerId?: string
  bonuses?: PersonAmount[]
  penalties?: PersonAmount[]
  /** Checklist this step starts with when it opens. Lines are never ticked while the step waits. */
  subtasks?: Subtask[]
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

export interface PayrollAdjustment {
  taskId: string
  title: string
  kind: 'bonus' | 'penalty'
  status: 'approved' | 'rejected'
  /** Reward amount. Rejected lines stay visible but are not added to the totals. */
  amount: number
  decidedAt?: string
}

/** A bonus or penalty the admin gives directly, without a task. */
export interface PayAdjustment {
  id: string
  workerId: string
  kind: 'bonus' | 'penalty'
  amount: number
  date: string
  reason: string
  createdBy: string
  createdAt: string
  updatedAt: string
  /** Set when a payroll run includes it. */
  payrollRunId?: string
}

export interface WorkerExpense {
  id: string
  workerId: string
  amount: number
  /** The day the worker paid. Payroll collects it in this month. */
  date: string
  note: string
  status: 'pending' | 'approved' | 'rejected'
  /** Set when the admin paid it back directly, outside payroll. */
  paidAt?: string
  paidBy?: string
  decidedBy?: string
  decidedAt?: string
  /** Set when a payroll run settles this expense (paid back or closed as rejected). */
  payrollRunId?: string
  createdAt: string
  updatedAt: string
}

export interface PayrollExpense {
  expenseId: string
  date: string
  note: string
  status: 'approved' | 'rejected'
  amount: number
}

export interface PayrollLine {
  workerId: string
  days: number
  wage: number
  bonus: number
  penalty: number
  advance: number
  /** Approved, unpaid expenses added back to the worker. */
  expenses?: number
  net: number
  /** Expenses behind the reimbursement, including rejected ones. */
  expenseItems?: PayrollExpense[]
  /** Tasks behind the bonus and penalty, including ones that were rejected. */
  adjustments?: PayrollAdjustment[]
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
  /** A worker's request waits for the admin. Missing means the admin recorded it directly. */
  status?: 'pending' | 'approved' | 'rejected'
  requestedBy?: string
  decidedBy?: string
  decidedAt?: string
  updatedAt?: string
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
  /** Map link for the visit, such as a Google Maps URL. */
  locationUrl?: string
  service: ServiceKind
  appointmentAt: string
  workerId?: string
  status: LeadStatus
  /** Older leads stored a single photo here. New leads use attachments. */
  photoDataUrl?: string
  attachments?: string[]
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
  /** Checklist every task made from this fixed task starts with. */
  subtasks?: Subtask[]
  /** Next steps every task made from this fixed task starts with. They carry no people, dates or pay. */
  followUps?: TaskFollowUp[]
}

/** A PDF added to a task. The file itself is kept on the server; the task only holds this pointer. */
export interface TaskFile {
  id: string
  name: string
  size: number
}

/** One line of a task's checklist. Ticking every line finishes the task. */
export interface Subtask {
  id: string
  title: string
  /** Optional: who this line is for. */
  workerId?: string
  done: boolean
  doneAt?: string
  doneBy?: string
}

export interface Task extends MediaNote {
  id: string
  title: string
  /** Older tasks stored one photo and one voice memo. New tasks use these lists. */
  attachments?: string[]
  voiceMemos?: string[]
  /** PDFs added to this task. */
  files?: TaskFile[]
  description: string
  type: TaskType
  status: TaskStatus
  /** Legacy single assignee. Prefer assigneeIds. */
  assigneeId?: string
  assigneeIds?: string[]
  /** Set only when more than one person is assigned. Only these people can move the task. */
  managerIds?: string[]
  /** Legacy single manager. Read through taskManagers. */
  managerId?: string
  /** Blank means this task has no bonus. Each assigned person can have a different amount. */
  bonuses?: PersonAmount[]
  /** Blank means this task has no penalty. Each assigned person can have a different amount. */
  penalties?: PersonAmount[]
  activity?: TaskActivity
  creatorId: string
  /** Hidden from assigned workers until this time. Empty means it shows immediately. */
  startDate?: string
  dueDate?: string
  relatedItemId?: string
  parentTaskId?: string
  followUps?: TaskFollowUp[]
  /** Checklist of a big task. Empty or missing means a plain task. */
  subtasks?: Subtask[]
  templateId?: string
  recipeId?: string
  reward?: TaskReward
  /** Set once, when this task opens the next step, so Done cannot open it again. */
  spawnedTaskId?: string
  /** When this task was last marked done. */
  completedAt?: string
  /** Set when a done task leaves the board at the start of a later week. */
  archivedAt?: string
  /** What was missing the last time this task was moved to Blocked. */
  missingSupplies?: MissingSupply[]
  comments: TaskComment[]
  history: { at: string; text: string; userId: string; attachments?: string[]; voiceMemos?: string[]; supplies?: MissingSupply[] }[]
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
  /** Send each assigned worker a WhatsApp message about their task. On unless this is false. */
  notifyTasks?: boolean
  /** The WhatsApp numbers, separated by commas, told about salary advance, supply and expense requests. */
  ceoPhone?: string
  /** Set once the advances screen has been added to saved role permissions. */
  advancesScreenAdded?: boolean
  /** Paths each role may open. Missing means every screen. The built-in admin always has every screen. */
  screenAccess?: Partial<Record<string, string[]>>
}

export interface SupplyRequest {
  id: string
  /** Missing on a need added from the supplies screen, outside any task. */
  taskId?: string
  taskTitle: string
  note?: string
  name: string
  quantity?: string
  reportedBy: string
  reportedAt: string
  status: 'pending' | 'approved' | 'rejected'
  assigneeId?: string
  assignedTaskId?: string
  decidedBy?: string
  decidedAt?: string
  updatedAt: string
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
  payAdjustments: PayAdjustment[]
  expenses: WorkerExpense[]
  serials: SerialUnit[]
  leads: Lead[]
  supplyRequests: SupplyRequest[]
  todos: TodoNote[]
  alerts: Alert[]
  audit: AuditEntry[]
  settings: AppSettings
  currentUserId: string | null
}
