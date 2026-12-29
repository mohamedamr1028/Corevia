import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react'
import { SEED } from '../data/seed'
import { mergeLiveState } from '../lib/sync'
import { archiveWeeklyDone, canMoveTask, getBalance, keptAmounts, keptManagers, personAmount, recipeShortages, rewardDecisions, rewardFromPlan, rewardWaiting, taskAssignees, taskFinishedAt, taskManagers, uid, workerPayrollAdjustments, workerPayrollExpenses,
  advancesDue,
  directAdjustments,
} from '../lib/utils'
import { actsAs, canEditVisits, onPayroll } from '../lib/permissions'
import type {
  Alert,
  AppSettings,
  AppState,
  InventoryItem,
  MediaNote,
  Role,
  StockTxnType,
  Task,
  RewardDecision,
  TaskReward,
  TaskActivity,
  TaskFollowUp,
  TaskStatus,
  TaskTemplate,
  TaskType,
  Quotation,
  QuoteLine,
  Invoice,
  PayrollRun,
  SerialUnit,
  SupplyRequest,
  Lead,
  LeadStatus,
  User,
  Worker,
  Recipe,
  QcCheck,
  PurchaseRequest,
  ProductionOrder,
  TodoNote,
  Subtask,
  TaskFile,
} from '../types'

type StockInput = {
  itemId: string
  type: StockTxnType
  quantity: number
  reason?: string
  reference?: string
  taskId?: string
}

type TaskInput = {
  title: string
  description: string
  type: TaskType
  assigneeIds: string[]
  activity: TaskActivity
  startDate?: string
  dueDate?: string
  relatedItemId?: string
  followUps: TaskFollowUp[]
  subtasks?: Subtask[]
  templateId?: string
  recipeId?: string
  managerIds?: string[]
  bonuses?: { workerId: string; amount: number }[]
  penalties?: { workerId: string; amount: number }[]
  attachments?: string[]
  voiceMemos?: string[]
  files?: TaskFile[]
} & MediaNote

type AppContextValue = {
  state: AppState
  currentUser: User | null
  login: (email: string, password: string) => Promise<string | null>
  logout: () => void
  resetDemo: () => void
  upsertItem: (item: Omit<InventoryItem, 'id' | 'createdAt' | 'updatedAt'> & { id?: string }) => void
  recordStock: (input: StockInput) => string | null
  createTask: (input: TaskInput) => void
  updateTask: (taskId: string, input: TaskInput) => void
  saveTaskTemplate: (input: Omit<TaskTemplate, 'id'> & { id?: string }) => void
  updateTaskStatus: (
    taskId: string,
    status: TaskStatus,
    note?: string,
    media?: { attachments?: string[]; voiceMemos?: string[]; supplies?: { name: string; quantity?: string }[] },
  ) => string | null
  decideSupply: (requestId: string, status: 'approved' | 'rejected', workerId?: string) => string | null
  addTaskAttachment: (taskId: string, dataUrl: string) => void
  addTaskFile: (taskId: string, file: TaskFile) => void
  raiseOverduePenalties: () => void
  extendDeadline: (taskId: string, dueIso: string) => string | null
  archiveWeeklyDoneTasks: () => void
  decideReward: (taskId: string, status: 'approved' | 'rejected', workerId?: string, kind?: 'bonus' | 'penalty', amount?: number) => void
  undoReward: (taskId: string, workerId: string, to: 'rejected' | 'pending') => string | null
  /** Admin gives a bonus to someone who helped but was not assigned. Returns a text key on failure. */
  addHelperBonus: (taskId: string, workerId: string, amount: number) => string | null
  upsertRecipe: (recipe: Omit<Recipe, 'id'> & { id?: string }) => void
  releaseOrder: (orderId: string) => void
  createOrder: (recipeId: string, quantity: number) => void
  addQcCheck: (taskId: string, result: 'pass' | 'fail', notes: string) => void
  createPurchaseRequest: (itemId: string, quantity: number) => void
  markPurchaseOrdered: (id: string) => void
  saveQuote: (customer: string, lines: QuoteLine[]) => void
  acceptQuote: (id: string) => void
  deliverQuote: (id: string) => string | null
  payInvoice: (id: string, amount: number) => void
  markAttendance: (workerId: string, day: string, present: boolean) => void
  giveAdvance: (workerId: string, amount: number, date: string, note: string) => void
  requestAdvance: (amount: number, note: string) => string | null
  decideAdvance: (id: string, status: 'approved' | 'rejected') => void
  removeAdvance: (id: string) => void
  addPayAdjustment: (input: { workerId: string; kind: 'bonus' | 'penalty'; amount: number; date: string; reason: string }) => void
  removePayAdjustment: (id: string) => void
  requestSupply: (input: { name: string; quantity: string; note: string }) => string | null
  /** Adds one more missing item to a task that is already blocked, and asks for it on the supplies screen. */
  addMissingSupply: (taskId: string, name: string, quantity: string) => string | null
  removeSupply: (id: string) => void
  addTodo: (text: string, forUserId?: string) => string | null
  toggleTodo: (id: string) => void
  removeTodo: (id: string) => void
  addExpense: (input: { workerId?: string; amount: number; date: string; note: string }) => string | null
  decideExpense: (id: string, status: 'approved' | 'rejected') => void
  payExpense: (id: string) => void
  removeExpense: (id: string) => void
  runPayroll: (period: string) => void
  removePayrollRun: (id: string) => void
  registerSerials: (orderId: string) => string | null
  createLead: (input: Omit<Lead, 'id' | 'notes' | 'taskId' | 'createdAt' | 'status'> & { note?: string }) => void
  updateLead: (
    id: string,
    input: Omit<Lead, 'id' | 'notes' | 'taskId' | 'createdAt' | 'status'> & { status?: LeadStatus; note?: string },
  ) => void
  addLeadNote: (leadId: string, text: string) => void
  updateLeadStatus: (leadId: string, status: LeadStatus) => void
  rescheduleLead: (leadId: string, appointmentAt: string) => void
  removeFollowUp: (taskId: string, index: number) => void
  addTaskComment: (taskId: string, text: string, media?: MediaNote) => void
  /** Ticks or unticks one checklist line. Returns the status the task should move to now, or null. */
  toggleSubtask: (taskId: string, subtaskId: string) => TaskStatus | null
  upsertWorker: (worker: Omit<Worker, 'id'> & { id?: string; email?: string; password?: string; role?: string }) => void
  upsertUser: (user: Omit<User, 'id' | 'avatarColor'> & { id?: string; avatarColor?: string }) => void
  savePerson: (input: {
    userId?: string
    workerId?: string
    name: string
    email: string
    password?: string
    role: string
    active: boolean
    department: string
    team: string
    phone?: string
    skills?: string[]
    monthlySalary: number
  }) => string | null
  removePerson: (input: { userId?: string; workerId?: string }) => string | null
  resolveAlert: (alertId: string) => void
  updateSettings: (patch: Partial<AppSettings>) => void
  addRole: (name: string, actsAs: Role) => void
  removeRole: (id: string) => string | null
  balanceOf: (itemId: string) => number
  capability: Role
  language: 'en' | 'ar'
  setLanguage: (language: 'en' | 'ar') => void
}

const AppContext = createContext<AppContextValue | null>(null)

/** Checklist lines as saved: blank lines dropped, and a line's done state always comes from the saved task. */
function cleanSubtasks(input: Subtask[] | undefined, saved: Subtask[] | undefined, assigneeIds: string[]): Subtask[] | undefined {
  const lines = (input ?? [])
    .map((line): Subtask | null => {
      const title = line.title.trim().slice(0, 200)
      if (!title) return null
      const before = saved?.find((item) => item.id === line.id)
      return {
        id: before?.id ?? line.id ?? uid('sub'),
        title,
        workerId: line.workerId && assigneeIds.includes(line.workerId) ? line.workerId : undefined,
        done: before?.done ?? false,
        doneAt: before?.doneAt,
        doneBy: before?.doneBy,
      }
    })
    .filter((line): line is Subtask => !!line)
  return lines.length ? lines : undefined
}

function syncWorkerForUser(workers: Worker[], user: User): Worker[] {
  // Only the built-in admin has no work record. A CEO can be given tasks like anyone else.
  if (user.role === 'admin') return workers
  const linked = workers.find((worker) => worker.userId === user.id)
  if (linked) {
    return workers.map((worker) =>
      worker.id === linked.id ? { ...worker, name: user.name, active: user.active } : worker,
    )
  }
  return [
    {
      id: uid('w'),
      name: user.name,
      department: 'Assembly',
      team: 'Line',
      userId: user.id,
      active: user.active,
      skills: [],
          dailyWage: 0,
          monthlySalary: 0,
    },
    ...workers,
  ]
}

function withWorkerLogins(state: AppState): AppState {
  let workers = state.workers
  for (const user of state.users) workers = syncWorkerForUser(workers, user)
  return { ...state, workers }
}

function assignVisit(state: AppState, raw?: string) {
  if (!raw) return { workerId: undefined as string | undefined, workers: state.workers }
  if (!raw.startsWith('user:')) return { workerId: raw, workers: state.workers }
  const userId = raw.slice(5)
  const existing = state.workers.find((worker) => worker.userId === userId)
  if (existing) return { workerId: existing.id, workers: state.workers }
  const user = state.users.find((item) => item.id === userId)
  if (!user) return { workerId: undefined, workers: state.workers }
  const worker: Worker = {
    id: uid('w'),
    name: user.name,
    phone: '',
    department: 'Visits',
    team: 'Visits',
    userId: user.id,
    active: true,
    skills: [],
    dailyWage: 0,
    monthlySalary: 0,
  }
  return { workerId: worker.id, workers: [worker, ...state.workers] }
}

function hydrate(parsed: AppState): AppState {
  const base: AppState = {
    ...structuredClone(SEED),
    ...parsed,
    settings: { ...structuredClone(SEED.settings), ...(parsed.settings ?? {}) },
    users: parsed.users?.length ? parsed.users : structuredClone(SEED.users),
    customRoles: parsed.customRoles ?? [],
    workers: parsed.workers ?? [],
    items: parsed.items ?? [],
    transactions: parsed.transactions ?? [],
    tasks: (parsed.tasks ?? []).map((task) => {
      if (!task.reward || task.reward.decisions?.length) return task
      const decisions = rewardDecisions(task)
      return decisions.length ? { ...task, reward: { ...task.reward, decisions } } : task
    }),
    taskTemplates: parsed.taskTemplates ?? [],
    recipes: parsed.recipes ?? [],
    productionOrders: parsed.productionOrders ?? [],
    qcChecks: parsed.qcChecks ?? [],
    purchaseRequests: parsed.purchaseRequests ?? [],
    quotations: parsed.quotations ?? [],
    invoices: parsed.invoices ?? [],
    attendance: parsed.attendance ?? [],
    payrollRuns: parsed.payrollRuns ?? [],
    advances: parsed.advances ?? [],
    payAdjustments: parsed.payAdjustments ?? [],
    expenses: parsed.expenses ?? [],
    serials: parsed.serials ?? [],
    leads: parsed.leads ?? [],
    supplyRequests: parsed.supplyRequests ?? [],
    todos: parsed.todos ?? [],
    alerts: parsed.alerts ?? [],
    audit: parsed.audit ?? [],
    currentUserId: null,
  }
  return withWorkerLogins(base)
}

function pushAudit(
  state: AppState,
  userId: string,
  action: string,
  module: string,
  details: string,
): AppState {
  return {
    ...state,
    audit: [
      {
        id: uid('au'),
        userId,
        action,
        module,
        details,
        createdAt: new Date().toISOString(),
      },
      ...state.audit,
    ].slice(0, 200),
  }
}

function refreshStockAlerts(state: AppState): AppState {
  const lowAlerts: Alert[] = state.items
    .map((item) => {
      const bal = getBalance(item.id, state.transactions)
      if (bal > item.minStock) return null
      return {
        id: `low-${item.id}`,
        severity: 'high' as const,
        title: `Low stock: ${item.name}`,
        message: `Balance ${bal} is at or below minimum ${item.minStock}.`,
        module: 'inventory',
        resolved: false,
        createdAt: new Date().toISOString(),
      }
    })
    .filter(Boolean) as Alert[]

  const other = state.alerts.filter((a) => !a.id.startsWith('low-'))
  return { ...state, alerts: [...lowAlerts, ...other] }
}

function persistableJson(next: AppState) {
  const { currentUserId: _uid, ...persistable } = next
  return { persistable, json: JSON.stringify(persistable) }
}

export function AppProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<AppState>(() => structuredClone(SEED))
  const [ready, setReady] = useState(false)
  const [language, setLanguageState] = useState<'en' | 'ar'>(() => {
    const saved = localStorage.getItem('corevia-language')
    return saved === 'ar' || saved === 'en' ? saved : 'en'
  })
  const revisionRef = useRef(0)
  const lastServerJson = useRef('')
  const stateRef = useRef(state)
  const writeGen = useRef(0)
  const pendingRef = useRef(false)
  const savingRef = useRef(false)
  stateRef.current = state

  // Kept on this device so closing the browser does not sign the person out. The server ends it after 7 days.
  const tokenRef = useRef<string | null>(localStorage.getItem('corevia-token'))

  /** Every call to the server carries the sign-in token. A 401 means the sign-in is over. */
  function authed(url: string, init: RequestInit = {}) {
    return fetch(url, {
      ...init,
      headers: { ...(init.headers as Record<string, string> | undefined), Authorization: `Bearer ${tokenRef.current ?? ''}` },
    }).then((res) => {
      if (res.status === 401) signedOut()
      return res
    })
  }

  function signedOut() {
    tokenRef.current = null
    localStorage.removeItem('corevia-token')
    const seed = structuredClone(SEED)
    lastServerJson.current = persistableJson(seed).json
    pendingRef.current = false
    writeGen.current++
    setState(seed)
  }

  // Signing out in one tab signs out the other tabs of this browser too.
  useEffect(() => {
    const onStorage = (event: StorageEvent) => {
      if (event.key === 'corevia-token' && !event.newValue && tokenRef.current) signedOut()
    }
    window.addEventListener('storage', onStorage)
    return () => window.removeEventListener('storage', onStorage)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  useEffect(() => {
    let ignore = false
    ;(async () => {
      try {
        // Without a sign-in there is nothing to load. The login screen fetches the data once you are in.
        if (!tokenRef.current) return
        const res = await authed('/api/state')
        if (!res.ok) return
        const body = (await res.json()) as { state: AppState | null; revision?: number; me?: string }
        if (ignore || !body.state) return
        const hydrated = hydrate(body.state)
        revisionRef.current = body.revision ?? 0
        lastServerJson.current = persistableJson(hydrated).json
        setState({ ...hydrated, currentUserId: body.me ?? null })
      } catch {
        /* stay on the login screen */
      } finally {
        if (!ignore) setReady(true)
      }
    })()
    return () => {
      ignore = true
    }
  }, [])

  useEffect(() => {
    if (!ready || !tokenRef.current) return
    const { persistable, json } = persistableJson(state)
    if (json === lastServerJson.current) {
      pendingRef.current = false
      return
    }
    const gen = ++writeGen.current
    pendingRef.current = true
    const handle = setTimeout(() => {
      void (async () => {
        if (gen !== writeGen.current) return
        savingRef.current = true
        try {
          const res = await authed('/api/state', {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ revision: revisionRef.current, state: persistable }),
          })
          if (gen !== writeGen.current) return
          if (res.status === 409) {
            const body = (await res.json()) as { state: AppState; revision: number }
            revisionRef.current = body.revision
            const merged = mergeLiveState(stateRef.current, hydrate(body.state))
            setState(merged)
            return
          }
          if (!res.ok) return
          const body = (await res.json()) as { revision: number }
          revisionRef.current = body.revision
          lastServerJson.current = json
          if (gen === writeGen.current) pendingRef.current = false
        } catch {
          /* keep the local copy and try again on the next change */
        } finally {
          if (gen === writeGen.current) savingRef.current = false
        }
      })()
    }, 250)
    return () => clearTimeout(handle)
  }, [state, ready])

  useEffect(() => {
    if (!ready) return
    let cancel = false
    async function pull() {
      if (cancel || document.hidden || pendingRef.current || savingRef.current || !tokenRef.current) return
      try {
        const res = await authed(`/api/state?since=${revisionRef.current}`)
        if (cancel || res.status === 204 || !res.ok) return
        const body = (await res.json()) as { state: AppState | null; revision: number }
        if (!body.state || body.revision === revisionRef.current) return
        if (pendingRef.current || savingRef.current) return
        const hydrated = hydrate(body.state)
        revisionRef.current = body.revision
        lastServerJson.current = persistableJson(hydrated).json
        setState((current) => ({ ...hydrated, currentUserId: current.currentUserId }))
      } catch {
        /* the next poll retries */
      }
    }
    const timer = window.setInterval(pull, 1500)
    window.addEventListener('focus', pull)
    document.addEventListener('visibilitychange', pull)
    return () => {
      cancel = true
      window.clearInterval(timer)
      window.removeEventListener('focus', pull)
      document.removeEventListener('visibilitychange', pull)
    }
  }, [ready])

  useEffect(() => {
    if (!ready) return
    if (localStorage.getItem('corevia-language')) return
    setLanguageState(state.settings.language)
  }, [ready, state.settings.language])

  useEffect(() => {
    document.documentElement.lang = language
    document.documentElement.dir = language === 'ar' ? 'rtl' : 'ltr'
  }, [language])

  function setLanguage(next: 'en' | 'ar') {
    localStorage.setItem('corevia-language', next)
    setLanguageState(next)
  }

  const currentUser = useMemo(
    () => state.users.find((u) => u.id === state.currentUserId) ?? null,
    [state.users, state.currentUserId],
  )

  const cap = actsAs(state.customRoles, currentUser?.role)

  const api: AppContextValue = {
    state,
    currentUser,
    capability: cap,
    language,
    setLanguage,
    balanceOf: (itemId) => getBalance(itemId, state.transactions),

    async login(email, password) {
      try {
        const attempt = () =>
          fetch('/api/login', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ email, password }),
          })
        let res = await attempt()
        if (res.status === 409) {
          // A brand new database: plant the starting data once, then sign in.
          await fetch('/api/state', {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ revision: 0, state: { ...structuredClone(SEED), currentUserId: null } }),
          })
          res = await attempt()
        }
        if (res.status === 429) return 'Too many attempts. Wait a few minutes.'
        if (!res.ok) return 'Invalid email or password'
        const body = (await res.json()) as { token: string; me: string; revision: number; state: AppState }
        tokenRef.current = body.token
        localStorage.setItem('corevia-token', body.token)
        const hydrated = hydrate(body.state)
        revisionRef.current = body.revision
        lastServerJson.current = persistableJson(hydrated).json
        setState({ ...hydrated, currentUserId: body.me })
        return null
      } catch {
        return 'Could not reach the server'
      }
    },

    logout() {
      if (!tokenRef.current) return
      void authed('/api/logout', { method: 'POST' }).catch(() => undefined)
      signedOut()
    },

    resetDemo() {
      const seed = structuredClone(SEED)
      setState(seed)
    },

    upsertItem(input) {
      if (!currentUser) return
      setState((s) => {
        const existing = input.id ? s.items.find((i) => i.id === input.id) : null
        const item: InventoryItem = {
          id: existing?.id ?? input.id ?? uid('item'),
          sku: input.sku,
          name: input.name,
          unit: input.unit,
          category: input.category,
          cost: input.cost,
          minStock: input.minStock,
          supplier: input.supplier,
          location: input.location,
          notes: input.notes,
          createdAt: existing?.createdAt ?? new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        }
        const items = existing
          ? s.items.map((i) => (i.id === existing.id ? item : i))
          : [item, ...s.items]
        let next = pushAudit(
          { ...s, items },
          currentUser.id,
          existing ? 'ITEM_UPDATE' : 'ITEM_CREATE',
          'inventory',
          `${existing ? 'Updated' : 'Created'} item ${item.sku} — ${item.name}`,
        )
        next = refreshStockAlerts(next)
        return next
      })
    },

    recordStock(input) {
      if (!currentUser) return 'Not authenticated'
      const qty = Math.abs(input.quantity)
      if (!qty) return 'Quantity must be greater than zero'
      if (
        (input.type === 'adjustment' || input.type === 'return') &&
        !input.reason?.trim()
      ) {
        return 'Reason is required for returns and adjustments'
      }

      let error: string | null = null
      setState((s) => {
        const bal = getBalance(input.itemId, s.transactions)
        const signed =
          input.type === 'issue'
            ? -qty
            : input.type === 'adjustment'
              ? input.quantity
              : qty
        const nextBal = bal + signed
        if (nextBal < 0 && !s.settings.allowNegativeStock) {
          error = 'Insufficient stock for this movement'
          return s
        }
        const item = s.items.find((i) => i.id === input.itemId)
        const txn = {
          id: uid('txn'),
          itemId: input.itemId,
          type: input.type,
          quantity: Math.abs(signed),
          balanceAfter: nextBal,
          reason: input.reason,
          reference: input.reference,
          taskId: input.taskId,
          userId: currentUser.id,
          createdAt: new Date().toISOString(),
        }
        let next = pushAudit(
          { ...s, transactions: [txn, ...s.transactions] },
          currentUser.id,
          `STOCK_${input.type.toUpperCase()}`,
          'inventory',
          `${input.type} ${Math.abs(signed)} × ${item?.name ?? input.itemId}`,
        )
        next = refreshStockAlerts(next)
        return next
      })
      return error
    },

    createTask(input) {
      if (!currentUser) return
      if (!['admin', 'supervisor'].includes(cap)) return
      setState((s) => {
        const task: Task = {
          id: uid('task'),
          title: input.title,
          description: input.description,
          type: input.type,
          status: 'todo',
          assigneeIds: input.assigneeIds,
          managerIds: keptManagers(input.assigneeIds, input.managerIds), managerId: undefined,
          bonuses: keptAmounts(input.assigneeIds, input.bonuses),
          penalties: keptAmounts(input.assigneeIds, input.penalties),
          activity: input.activity,
          creatorId: currentUser.id,
          startDate: input.startDate,
          dueDate: input.dueDate,
          relatedItemId: input.activity === 'inventory' ? input.relatedItemId : undefined,
          followUps: input.followUps.map((step) => ({
            ...step,
            managerIds: keptManagers(step.assigneeIds, step.managerIds), managerId: undefined,
            bonuses: keptAmounts(step.assigneeIds, step.bonuses),
            penalties: keptAmounts(step.assigneeIds, step.penalties),
            subtasks: cleanSubtasks(step.subtasks, undefined, step.assigneeIds),
          })),
          subtasks: cleanSubtasks(input.subtasks, undefined, input.assigneeIds),
          files: input.files?.length ? input.files : undefined,
          templateId: input.templateId,
          recipeId: input.recipeId,
          attachments: input.attachments?.length ? input.attachments : input.imageDataUrl ? [input.imageDataUrl] : [],
          voiceMemos: input.voiceMemos?.length ? input.voiceMemos : input.voiceDataUrl ? [input.voiceDataUrl] : [],
          imageDataUrl: input.attachments?.[0] || input.imageDataUrl,
          voiceDataUrl: input.voiceMemos?.[0] || input.voiceDataUrl,
          comments: [],
          history: [
            {
              at: new Date().toISOString(),
              text: 'Task created',
              userId: currentUser.id,
            },
          ],
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        }
        return pushAudit(
          { ...s, tasks: [task, ...s.tasks] },
          currentUser.id,
          'TASK_CREATE',
          'tasks',
          `Created task: ${task.title}`,
        )
      })
    },

    updateTask(taskId, input) {
      if (!currentUser || cap !== 'admin') return
      setState((s) => {
        const current = s.tasks.find((task) => task.id === taskId)
        if (!current) return s
        const at = new Date().toISOString()
        const attachments = input.attachments ?? (input.imageDataUrl ? [input.imageDataUrl] : [])
        const voiceMemos = input.voiceMemos ?? (input.voiceDataUrl ? [input.voiceDataUrl] : [])
        return pushAudit(
          {
            ...s,
            tasks: s.tasks.map((task) =>
              task.id === taskId
                ? {
                    ...task,
                    title: input.title.trim(),
                    description: input.description.trim(),
                    type: input.type,
                    assigneeIds: input.assigneeIds,
                    managerIds: keptManagers(input.assigneeIds, input.managerIds), managerId: undefined,
                    bonuses: keptAmounts(input.assigneeIds, input.bonuses),
                    penalties: keptAmounts(input.assigneeIds, input.penalties),
                    activity: input.activity,
                    startDate: input.startDate,
                    dueDate: input.dueDate,
                    relatedItemId: input.activity === 'inventory' ? input.relatedItemId : undefined,
                    followUps: input.followUps.map((step) => ({
                      ...step,
                      managerIds: keptManagers(step.assigneeIds, step.managerIds), managerId: undefined,
                      bonuses: keptAmounts(step.assigneeIds, step.bonuses),
                      penalties: keptAmounts(step.assigneeIds, step.penalties),
                      subtasks: cleanSubtasks(step.subtasks, undefined, step.assigneeIds),
                    })),
                    subtasks: cleanSubtasks(input.subtasks, task.subtasks, input.assigneeIds),
                    files: input.files ? (input.files.length ? input.files : undefined) : task.files,
                    templateId: input.templateId,
                    recipeId: input.recipeId,
                    attachments,
                    voiceMemos,
                    imageDataUrl: attachments[0],
                    voiceDataUrl: voiceMemos[0],
                    updatedAt: at,
                    // Editing saves by itself, so edits in a row by the same person are one line in the history.
                    history: (() => {
                      const last = task.history[task.history.length - 1]
                      return last && last.text === 'Task edited' && last.userId === currentUser.id && Date.parse(at) - Date.parse(last.at) < 10 * 60000
                        ? task.history
                        : [...task.history, { at, text: 'Task edited', userId: currentUser.id }]
                    })(),
                  }
                : task,
            ),
          },
          currentUser.id,
          'TASK_EDIT',
          'tasks',
          `Edited task: ${input.title.trim()}`,
        )
      })
    },

    saveTaskTemplate(input) {
      if (!currentUser || !['admin', 'supervisor'].includes(cap)) return
      setState((s) => {
        const existing = input.id ? s.taskTemplates.find((t) => t.id === input.id) : undefined
        const template: TaskTemplate = {
          id: existing?.id ?? uid('tpl'),
          title: input.title,
          description: input.description,
          type: input.type,
          activity: input.activity,
          recipeId: input.recipeId,
          relatedItemId: input.relatedItemId,
          subtasks: cleanSubtasks(input.subtasks, undefined, []),
          followUps: (input.followUps ?? [])
            .filter((step) => step.title.trim())
            .map((step) => ({
              title: step.title.trim(),
              description: step.description ?? '',
              assigneeIds: [],
              activity: step.activity ?? 'general',
              type: step.type,
              subtasks: cleanSubtasks(step.subtasks, undefined, []),
            })),
        }
        const taskTemplates = existing
          ? s.taskTemplates.map((t) => (t.id === existing.id ? template : t))
          : [template, ...s.taskTemplates]
        return pushAudit(
          { ...s, taskTemplates },
          currentUser.id,
          'TASK_TEMPLATE',
          'tasks',
          `Saved fixed task: ${template.title}`,
        )
      })
    },

    updateTaskStatus(taskId, status, note, media) {
      if (!currentUser) return 'Not signed in'
      const current = state.tasks.find((t) => t.id === taskId)
      if (!current) return null
      if (!canMoveTask(current, currentUser.id, state.workers, cap)) {
        const assigned = taskAssignees(current)
        const mine = state.workers.some((w) => assigned.includes(w.id) && w.userId === currentUser.id)
        if (cap === 'worker' && assigned.length && !mine) return 'This task is not assigned to you'
        if (taskManagers(current).length) return 'Only a manager can move this task'
        return 'You cannot move this task'
      }
      const followUps = current.followUps ?? []
      const [next, ...rest] = followUps
      if (status === 'in_progress' && current.status !== 'in_progress' && current.status !== 'done') {
        const short = recipeShortages(
          [
            { title: current.title, recipeId: current.recipeId },
            ...followUps.map((step) => ({ title: step.title, recipeId: step.recipeId })),
          ],
          state.recipes,
          state.items,
          state.transactions,
        )
        if (short.length) return `Not enough stock to start this chain. ${short.join('; ')}`
      }
      const alreadyOpened =
        !!current.spawnedTaskId ||
        (!!next &&
          state.tasks.some(
            (task) =>
              task.parentTaskId === current.id &&
              task.title === next.title &&
              (task.recipeId ?? '') === (next.recipeId ?? ''),
          ))
      if (status === 'done' && current.status !== 'done' && followUps.length && !alreadyOpened && next) {
        const short = recipeShortages(
          [
            { title: next.title, recipeId: next.recipeId },
            ...rest.map((step) => ({ title: step.title, recipeId: step.recipeId })),
          ],
          state.recipes,
          state.items,
          state.transactions,
        )
        if (short.length) return `Cannot open the next step. ${short.join('; ')}`
      }
      setState((s) => {
        const current = s.tasks.find((t) => t.id === taskId)
        if (!current) return s
        if (!canMoveTask(current, currentUser.id, s.workers, cap)) return s
        const followUps = current.followUps ?? []
        const chain = [
          { title: current.title, recipeId: current.recipeId },
          ...followUps.map((step) => ({ title: step.title, recipeId: step.recipeId })),
        ]
        if (status === 'in_progress' && current.status !== 'in_progress' && current.status !== 'done') {
          const short = recipeShortages(chain, s.recipes, s.items, s.transactions)
          if (short.length) return s
        }
        const [next, ...rest] = followUps
        const alreadyOpened =
          !!current.spawnedTaskId ||
          (!!next &&
            s.tasks.some(
              (task) =>
                task.parentTaskId === current.id &&
                task.title === next.title &&
                (task.recipeId ?? '') === (next.recipeId ?? ''),
            ))
        if (status === 'done' && current.status !== 'done' && followUps.length && !alreadyOpened) {
          const remaining = [
            { title: next.title, recipeId: next.recipeId },
            ...rest.map((step) => ({ title: step.title, recipeId: step.recipeId })),
          ]
          const short = recipeShortages(remaining, s.recipes, s.items, s.transactions)
          if (short.length) return s
        }
        const completedAt = new Date()
        let spawned: Task | null = null
        if (status === 'done' && current.status !== 'done' && followUps.length && !alreadyOpened && next) {
          spawned = {
            id: uid('task'),
            title: next.title,
            description: next.description,
            type: next.type ?? current.type,
            status: 'todo',
            assigneeIds: next.assigneeIds,
            managerIds: keptManagers(next.assigneeIds, next.managerIds ?? (next.managerId ? [next.managerId] : undefined)), managerId: undefined,
            bonuses: keptAmounts(next.assigneeIds, next.bonuses),
            penalties: keptAmounts(next.assigneeIds, next.penalties),
            activity: next.activity,
            dueDate: next.dueDate,
            recipeId: next.recipeId,
            templateId: next.templateId,
            creatorId: currentUser.id,
            relatedItemId: next.activity === 'inventory' ? next.relatedItemId : undefined,
            parentTaskId: current.id,
            followUps: rest,
            subtasks: cleanSubtasks(next.subtasks, undefined, next.assigneeIds),
            comments: [],
            history: [
              {
                at: completedAt.toISOString(),
                text: `Opened automatically after “${current.title}” was completed`,
                userId: currentUser.id,
              },
            ],
            createdAt: completedAt.toISOString(),
            updatedAt: completedAt.toISOString(),
          }
        }
        let tasks = s.tasks.map((t) => {
          if (t.id !== taskId) return t
          let reward = t.reward
          if (!reward && t.dueDate && status === 'done' && current.status !== 'done') {
            const early = completedAt.getTime() < new Date(t.dueDate).getTime()
            reward = rewardFromPlan(t, early ? 'bonus' : 'penalty', completedAt.toISOString()) ?? undefined
          }
          const consumeChain = status === 'done' && current.status !== 'done' && followUps.length > 0
          const becomingDone = status === 'done' && current.status !== 'done'
          const leavingDone = status !== 'done' && current.status === 'done'
          const statusLine = reward && reward !== t.reward
            ? `Status → ${status} · ${reward.kind} pending admin review`
            : `Status → ${status}`
          const cleanNote = note?.trim()
          const attachments = media?.attachments?.filter(Boolean) ?? []
          const voiceMemos = media?.voiceMemos?.filter(Boolean) ?? []
          const supplies = status === 'blocked'
            ? (media?.supplies ?? [])
                .map((item) => ({ name: item.name.trim(), quantity: item.quantity?.trim() || undefined }))
                .filter((item) => item.name)
            : []
          return {
            ...t,
            status,
            missingSupplies: status === 'blocked' ? supplies : undefined,
            completedAt: becomingDone ? completedAt.toISOString() : leavingDone ? undefined : t.completedAt,
            archivedAt: leavingDone ? undefined : t.archivedAt,
            reward,
            followUps: consumeChain ? [] : t.followUps,
            spawnedTaskId: spawned?.id ?? t.spawnedTaskId,
            updatedAt: completedAt.toISOString(),
            history: [
              ...t.history,
              {
                at: completedAt.toISOString(),
                text: cleanNote ? `${statusLine}. ${cleanNote}` : statusLine,
                userId: currentUser.id,
                attachments: attachments.length ? attachments : undefined,
                voiceMemos: voiceMemos.length ? voiceMemos : undefined,
                supplies: supplies.length ? supplies : undefined,
              },
            ],
          }
        })
        if (spawned) tasks = [spawned, ...tasks]
        const productionOrders = s.productionOrders.map((order) =>
          status === 'done' && order.taskId === taskId ? { ...order, status: 'done' as const } : order,
        )
        const reported = tasks.find((task) => task.id === taskId)
        const incoming: SupplyRequest[] = status === 'blocked'
          ? (reported?.missingSupplies ?? []).flatMap((item) => {
              const duplicate = (s.supplyRequests ?? []).some(
                (request) =>
                  request.status === 'pending' &&
                  request.taskId === taskId &&
                  request.name.toLowerCase() === item.name.toLowerCase() &&
                  (request.quantity ?? '') === (item.quantity ?? ''),
              )
              if (duplicate) return []
              const at = completedAt.toISOString()
              return [{
                id: uid('sup'),
                taskId,
                taskTitle: reported?.title ?? '',
                name: item.name,
                quantity: item.quantity,
                reportedBy: currentUser.id,
                reportedAt: at,
                status: 'pending' as const,
                updatedAt: at,
              }]
            })
          : []
        return pushAudit(
          { ...s, tasks, productionOrders, supplyRequests: [...incoming, ...(s.supplyRequests ?? [])] },
          currentUser.id,
          'TASK_STATUS',
          'tasks',
          `Updated task ${taskId} → ${status}`,
        )
      })
      return null
    },

    decideSupply(requestId, decision, workerId) {
      if (!currentUser || !['admin', 'supervisor'].includes(cap)) return 'Only an admin or supervisor can decide a supply'
      const request = state.supplyRequests.find((item) => item.id === requestId)
      if (!request || request.status !== 'pending') return 'This supply is already decided'
      if (cap !== 'admin' && request.reportedBy === currentUser.id) return 'Someone else has to decide your own request'
      const worker = state.workers.find((item) => item.id === workerId && item.active)
      if (decision === 'approved' && !worker) return 'Choose who will handle this supply'
      setState((s) => {
        const current = s.supplyRequests.find((item) => item.id === requestId)
        if (!current || current.status !== 'pending') return s
        const at = new Date().toISOString()
        let tasks = s.tasks
        let assignedTaskId: string | undefined
        if (decision === 'approved' && worker) {
          assignedTaskId = uid('task')
          const title = current.quantity ? `Supply: ${current.name} × ${current.quantity}` : `Supply: ${current.name}`
          tasks = [
            {
              id: assignedTaskId,
              title,
              description: [current.taskTitle ? `Missing from “${current.taskTitle}”.` : 'Asked for on the supplies screen.', current.note ?? ''].filter(Boolean).join(' '),
              type: 'general',
              status: 'todo',
              assigneeIds: [worker.id],
              activity: 'general',
              creatorId: currentUser.id,
              comments: [],
              history: [
                {
                  at,
                  text: current.taskTitle ? `Opened from missing supply on “${current.taskTitle}”` : 'Opened from a supply request',
                  userId: currentUser.id,
                },
              ],
              createdAt: at,
              updatedAt: at,
            },
            ...tasks,
          ]
        }
        const supplyRequests = s.supplyRequests.map((item) =>
          item.id === requestId
            ? {
                ...item,
                status: decision,
                assigneeId: worker?.id,
                assignedTaskId,
                decidedBy: currentUser.id,
                decidedAt: at,
                updatedAt: at,
              }
            : item,
        )
        return pushAudit(
          { ...s, tasks, supplyRequests },
          currentUser.id,
          decision === 'approved' ? 'SUPPLY_APPROVE' : 'SUPPLY_REJECT',
          'supplies',
          `${decision === 'approved' ? 'Assigned' : 'Rejected'} ${current.name}${current.taskTitle ? ` from “${current.taskTitle}”` : ''}`,
        )
      })
      return null
    },

    addTaskFile(taskId, file) {
      if (!currentUser || !file?.id || cap === 'viewer') return
      setState((s) => {
        const task = s.tasks.find((item) => item.id === taskId)
        if (!task || !canMoveTask(task, currentUser.id, s.workers, cap)) return s
        const at = new Date().toISOString()
        return {
          ...s,
          tasks: s.tasks.map((item) =>
            item.id === taskId
              ? { ...item, files: [...(item.files ?? []), file], updatedAt: at, history: [...item.history, { at, text: `Added a PDF: ${file.name}`, userId: currentUser.id }] }
              : item,
          ),
        }
      })
    },

    addTaskAttachment(taskId, dataUrl) {
      if (!currentUser || !dataUrl || cap === 'viewer') return
      setState((s) => {
        const task = s.tasks.find((item) => item.id === taskId)
        if (!task) return s
        if (!canMoveTask(task, currentUser.id, s.workers, cap)) return s
        const existing = task.attachments?.length ? task.attachments : task.imageDataUrl ? [task.imageDataUrl] : []
        const attachments = [...existing, dataUrl]
        const at = new Date().toISOString()
        return {
          ...s,
          tasks: s.tasks.map((item) =>
            item.id === taskId
              ? {
                  ...item,
                  attachments,
                  imageDataUrl: attachments[0],
                  updatedAt: at,
                  history: [...item.history, { at, text: 'Added a photo', userId: currentUser.id }],
                }
              : item,
          ),
        }
      })
    },

    raiseOverduePenalties() {
      setState((s) => {
        const now = Date.now()
        let changed = false
        const tasks = s.tasks.map((task) => {
          if (task.reward || task.status === 'done' || !task.dueDate) return task
          if (task.startDate && new Date(task.startDate).getTime() > now) return task
          if (new Date(task.dueDate).getTime() >= now) return task
          const reward = rewardFromPlan(task, 'penalty', new Date().toISOString())
          if (!reward) return task
          changed = true
          return {
            ...task,
            reward,
          }
        })
        return changed ? { ...s, tasks } : s
      })
    },

    /** Admin moves the due date of a task whose late flag is still waiting. Nothing decided is touched. */
    extendDeadline(taskId, dueIso) {
      if (!currentUser || cap !== 'admin') return 'Not allowed'
      const due = new Date(dueIso)
      if (Number.isNaN(due.getTime())) return 'rwExtendPast'
      const task = state.tasks.find((item) => item.id === taskId)
      if (!task?.reward || task.reward.kind !== 'penalty' || rewardDecisions(task).some((item) => item.status !== 'pending')) return 'Not allowed'
      const finished = task.status === 'done' ? new Date(taskFinishedAt(task)) : null
      if (finished ? due.getTime() < finished.getTime() : due.getTime() <= Date.now()) return finished ? 'rwExtendBeforeDone' : 'rwExtendPast'
      const at = new Date().toISOString()
      setState((s) => {
        const tasks = s.tasks.map((item): Task => {
          if (item.id !== taskId || !item.reward || item.reward.kind !== 'penalty') return item
          // Finished before the new deadline: it was on time after all, so a planned bonus replaces the late flag.
          const reward = finished ? (rewardFromPlan(item, 'bonus', finished.toISOString()) ?? undefined) : undefined
          return {
            ...item,
            dueDate: due.toISOString(),
            reward,
            updatedAt: at,
            history: [...item.history, { at, text: `Admin extended the deadline to ${due.toISOString()}`, userId: currentUser.id }],
          }
        })
        return pushAudit({ ...s, tasks }, currentUser.id, 'TASK_EXTEND', 'tasks', `extended the deadline of ${taskId}`)
      })
      return null
    },

    archiveWeeklyDoneTasks() {
      setState((s) => {
        const tasks = archiveWeeklyDone(s.tasks)
        return tasks === s.tasks ? s : { ...s, tasks }
      })
    },

    decideReward(taskId, status, workerId, kind, typed) {
      if (!currentUser || cap !== 'admin') return
      setState((s) => {
        const tasks: Task[] = s.tasks.map((task): Task => {
          if (task.id !== taskId || !task.reward) return task
          const decisions = rewardDecisions(task)
          const decidedAt = new Date().toISOString()
          if (workerId) {
            if (!decisions.some((item) => item.workerId === workerId && item.status === 'pending')) return task
            const raised = task.reward.kind
            const chosen = status === 'approved' ? (kind ?? raised) : raised
            const next = decisions.map((item) => {
              if (item.workerId !== workerId) return item
              const planned = personAmount(chosen === 'bonus' ? task.bonuses : task.penalties, workerId)
              // The admin may approve a different amount from the one planned on the task.
              const amount = status === 'approved' && typed && typed > 0 ? typed : chosen === raised ? (item.amount ?? task.reward!.amount) : planned
              return { ...item, status, kind: chosen, amount, decidedBy: currentUser.id, decidedAt }
            })
            const waiting = next.some((item) => item.status === 'pending')
            const anyApproved = next.some((item) => item.status === 'approved')
            const rewardStatus: TaskReward['status'] = waiting ? 'pending' : anyApproved ? 'approved' : 'rejected'
            const workerName = s.workers.find((worker) => worker.id === workerId)?.name ?? workerId
            return {
              ...task,
              reward: {
                ...task.reward,
                decisions: next,
                status: rewardStatus,
                decidedBy: waiting ? task.reward.decidedBy : currentUser.id,
                decidedAt: waiting ? task.reward.decidedAt : decidedAt,
              },
              history: [
                ...task.history,
                {
                  at: decidedAt,
                  text: `Admin ${status} the ${chosen} for ${workerName}${status === 'approved' ? ` · ${next.find((item) => item.workerId === workerId)?.amount}` : ''}`,
                  userId: currentUser.id,
                },
              ],
            }
          }
          if (decisions.length || task.reward.status !== 'pending') return task
          return {
            ...task,
            reward: {
              ...task.reward,
              status,
              decidedBy: currentUser.id,
              decidedAt,
            },
            history: [
              ...task.history,
              {
                at: decidedAt,
                text: `Admin ${status} the ${task.reward.kind}`,
                userId: currentUser.id,
              },
            ],
          }
        })
        const workerName = workerId ? s.workers.find((worker) => worker.id === workerId)?.name : ''
        return pushAudit(
          { ...s, tasks },
          currentUser.id,
          'TASK_REWARD',
          'tasks',
          workerName ? `${status} reward on ${taskId} for ${workerName}` : `${status} reward on ${taskId}`,
        )
      })
    },

    /** Admin rewards someone who helped on a task without being assigned to it. The bonus is approved on the spot. */
    addHelperBonus(taskId, workerId, amount) {
      if (!currentUser || cap !== 'admin') return 'Not allowed'
      const task = state.tasks.find((item) => item.id === taskId)
      if (!task?.reward || !rewardWaiting(task)) return 'Not allowed'
      const worker = state.workers.find((item) => item.id === workerId && item.active)
      if (!worker) return 'Not allowed'
      if (!(amount > 0)) return 'rwHelperAmount'
      if (rewardDecisions(task).some((item) => item.workerId === workerId)) return 'rwHelperExists'
      const at = new Date().toISOString()
      setState((s) => {
        const tasks = s.tasks.map((item): Task => {
          if (item.id !== taskId || !item.reward) return item
          const decision: RewardDecision = { workerId, status: 'approved', kind: 'bonus', amount, decidedBy: currentUser.id, decidedAt: at }
          return {
            ...item,
            reward: { ...item.reward, decisions: [...rewardDecisions(item), decision] },
            updatedAt: at,
            history: [...item.history, { at, text: `Admin gave a bonus to ${worker.name}, who helped without being assigned · ${amount}`, userId: currentUser.id }],
          }
        })
        return pushAudit({ ...s, tasks }, currentUser.id, 'TASK_REWARD_HELPER', 'tasks', `helper bonus on ${taskId} for ${worker.name}`)
      })
      return null
    },

    /** Admin takes back a decision on a bonus or penalty: remove it from pay, or send it back to review. */
    undoReward(taskId, workerId, to) {
      if (!currentUser || cap !== 'admin') return 'Not allowed'
      const task = state.tasks.find((item) => item.id === taskId)
      if (!task?.reward) return 'Not allowed'
      const decision = rewardDecisions(task).find((item) => item.workerId === workerId)
      if (!decision || decision.status === 'pending') return 'Not allowed'
      if (to === 'rejected' && decision.status === 'rejected') return 'Not allowed'
      const when = decision.decidedAt || task.reward.decidedAt || task.reward.raisedAt || ''
      // A month that is already saved in payroll is closed: changing it would not match what was paid.
      if (state.payrollRuns.some((run) => when.startsWith(run.period) && run.lines.some((line) => line.workerId === workerId))) return 'rwInPayroll'
      const at = new Date().toISOString()
      const workerName = state.workers.find((worker) => worker.id === workerId)?.name ?? workerId
      setState((s) => {
        const tasks = s.tasks.map((item): Task => {
          if (item.id !== taskId || !item.reward) return item
          const next = rewardDecisions(item).map((entry): RewardDecision => {
            if (entry.workerId !== workerId) return entry
            if (to === 'pending') return { workerId: entry.workerId, status: 'pending', kind: entry.kind, amount: entry.amount }
            return { ...entry, status: 'rejected', decidedBy: currentUser.id, decidedAt: at }
          })
          const waiting = next.some((entry) => entry.status === 'pending')
          const anyApproved = next.some((entry) => entry.status === 'approved')
          const status: TaskReward['status'] = waiting ? 'pending' : anyApproved ? 'approved' : 'rejected'
          const label = decision.kind ?? item.reward.kind
          return {
            ...item,
            reward: { ...item.reward, decisions: next, status, decidedBy: waiting ? item.reward.decidedBy : currentUser.id, decidedAt: waiting ? item.reward.decidedAt : at },
            updatedAt: at,
            history: [
              ...item.history,
              { at, text: to === 'pending' ? `Admin sent the ${label} for ${workerName} back to review` : `Admin removed the ${label} for ${workerName}`, userId: currentUser.id },
            ],
          }
        })
        return pushAudit({ ...s, tasks }, currentUser.id, 'TASK_REWARD_UNDO', 'tasks', `${to === 'pending' ? 'reopened' : 'removed'} reward on ${taskId} for ${workerName}`)
      })
      return null
    },

    removeFollowUp(taskId, index) {
      if (!currentUser || !['admin', 'supervisor'].includes(cap)) return
      setState((s) => ({
        ...s,
        tasks: s.tasks.map((task) =>
          task.id === taskId
            ? { ...task, followUps: (task.followUps ?? []).filter((_, i) => i !== index), updatedAt: new Date().toISOString() }
            : task,
        ),
      }))
    },

    toggleSubtask(taskId, subtaskId) {
      if (!currentUser) return null
      const task = state.tasks.find((item) => item.id === taskId)
      const line = task?.subtasks?.find((item) => item.id === subtaskId)
      if (!task || !line || !canMoveTask(task, currentUser.id, state.workers, cap)) return null
      const at = new Date().toISOString()
      const subtasks = (task.subtasks ?? []).map((item) =>
        item.id === subtaskId ? { ...item, done: !item.done, doneAt: item.done ? undefined : at, doneBy: item.done ? undefined : currentUser.id } : item,
      )
      setState((s) => ({
        ...s,
        tasks: s.tasks.map((item) =>
          item.id === taskId && item.subtasks?.some((sub) => sub.id === subtaskId)
            ? {
                ...item,
                subtasks: item.subtasks.map((sub) =>
                  sub.id === subtaskId ? { ...sub, done: !sub.done, doneAt: sub.done ? undefined : at, doneBy: sub.done ? undefined : currentUser.id } : sub,
                ),
                updatedAt: at,
                history: [...item.history, { at, text: `${line.done ? 'Unchecked' : 'Checked'}: ${line.title}`, userId: currentUser.id }],
              }
            : item,
        ),
      }))
      const all = subtasks.every((item) => item.done)
      const any = subtasks.some((item) => item.done)
      if (all && task.status !== 'done') return 'done'
      if (!all && task.status === 'done') return 'in_progress'
      if (any && task.status === 'todo') return 'in_progress'
      return null
    },

    addTaskComment(taskId, text, media) {
      if (!currentUser) return
      if (!text.trim() && !media?.imageDataUrl && !media?.voiceDataUrl) return
      setState((s) => ({
        ...s,
        tasks: s.tasks.map((t) =>
          t.id === taskId
            ? {
                ...t,
                comments: [
                  ...t.comments,
                  {
                    id: uid('c'),
                    userId: currentUser.id,
                    text: text.trim(),
                    imageDataUrl: media?.imageDataUrl,
                    voiceDataUrl: media?.voiceDataUrl,
                    createdAt: new Date().toISOString(),
                  },
                ],
                updatedAt: new Date().toISOString(),
              }
            : t,
        ),
      }))
    },

    upsertRecipe(input) {
      if (!currentUser || !['admin', 'supervisor'].includes(cap)) return
      setState((s) => {
        const existing = input.id ? s.recipes.find((recipe) => recipe.id === input.id) : undefined
        const recipe: Recipe = {
          id: existing?.id ?? uid('rcp'),
          name: input.name,
          outputName: input.outputName,
          notes: input.notes,
          lines: input.lines.filter((line) => line.itemId && line.quantity > 0),
        }
        const recipes = existing
          ? s.recipes.map((item) => (item.id === existing.id ? recipe : item))
          : [recipe, ...s.recipes]
        return pushAudit(
          { ...s, recipes },
          currentUser.id,
          'RECIPE_SAVE',
          'recipes',
          `Saved recipe ${recipe.name}`,
        )
      })
    },

    createOrder(recipeId, quantity) {
      if (!currentUser || !['admin', 'supervisor'].includes(cap) || quantity <= 0) return
      setState((s) => ({
        ...s,
        productionOrders: [
          {
            id: uid('po'),
            recipeId,
            quantity,
            status: 'planned',
            createdAt: new Date().toISOString(),
          },
          ...s.productionOrders,
        ],
      }))
    },

    releaseOrder(orderId) {
      if (!currentUser || !['admin', 'supervisor'].includes(cap)) return
      setState((s) => {
        const order = s.productionOrders.find((item) => item.id === orderId)
        const recipe = s.recipes.find((item) => item.id === order?.recipeId)
        if (!order || !recipe || order.taskId) return s
        const task: Task = {
          id: uid('task'),
          title: `Build ${order.quantity} × ${recipe.outputName}`,
          description: recipe.notes || `Production order ${order.id} from recipe ${recipe.name}.`,
          type: 'production',
          status: 'todo',
          assigneeIds: [],
          activity: 'inventory',
          recipeId: recipe.id,
          creatorId: currentUser.id,
          followUps: [],
          comments: [],
          history: [
            {
              at: new Date().toISOString(),
              text: `Released from production order ${order.id}`,
              userId: currentUser.id,
            },
          ],
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        }
        return pushAudit(
          {
            ...s,
            tasks: [task, ...s.tasks],
            productionOrders: s.productionOrders.map((item) =>
              item.id === order.id ? { ...item, status: 'released', taskId: task.id } : item,
            ),
          },
          currentUser.id,
          'ORDER_RELEASE',
          'production',
          `Released ${recipe.name} × ${order.quantity}`,
        )
      })
    },

    addQcCheck(taskId, result, notes) {
      if (!currentUser || !['admin', 'supervisor'].includes(cap)) return
      const check: QcCheck = {
        id: uid('qc'),
        taskId,
        result,
        notes,
        createdAt: new Date().toISOString(),
      }
      setState((s) =>
        pushAudit(
          { ...s, qcChecks: [check, ...s.qcChecks] },
          currentUser.id,
          'QC_CHECK',
          'quality',
          `${result} on ${taskId}`,
        ),
      )
    },

    createPurchaseRequest(itemId, quantity) {
      if (!currentUser || !['admin', 'supervisor', 'storekeeper'].includes(cap)) return
      const request: PurchaseRequest = {
        id: uid('pr'),
        itemId,
        quantity,
        status: 'open',
        createdAt: new Date().toISOString(),
      }
      setState((s) => ({ ...s, purchaseRequests: [request, ...s.purchaseRequests] }))
    },

    markPurchaseOrdered(id) {
      if (!currentUser || !['admin', 'supervisor', 'storekeeper'].includes(cap)) return
      setState((s) => ({
        ...s,
        purchaseRequests: s.purchaseRequests.map((request) =>
          request.id === id ? { ...request, status: 'ordered' } : request,
        ),
      }))
    },

    saveQuote(customer, lines) {
      if (!currentUser || !['admin', 'supervisor'].includes(cap)) return
      const quote: Quotation = {
        id: uid('qt'),
        customer,
        status: 'draft',
        lines: lines.filter((line) => line.quantity > 0 && (line.recipeId || line.itemId)),
        orderIds: [],
        createdAt: new Date().toISOString(),
      }
      setState((s) =>
        pushAudit({ ...s, quotations: [quote, ...s.quotations] }, currentUser.id, 'QUOTE', 'sales', `Quote for ${customer}`),
      )
    },

    acceptQuote(id) {
      if (!currentUser || !['admin', 'supervisor'].includes(cap)) return
      setState((s) => {
        const quote = s.quotations.find((item) => item.id === id)
        if (!quote || quote.status !== 'draft') return s
        const orders: ProductionOrder[] = []
        for (const line of quote.lines) {
          if (!line.recipeId) continue
          orders.push({
            id: uid('po'),
            recipeId: line.recipeId,
            quantity: line.quantity,
            status: 'planned',
            createdAt: new Date().toISOString(),
          })
        }
        return pushAudit(
          {
            ...s,
            productionOrders: [...orders, ...s.productionOrders],
            quotations: s.quotations.map((item) =>
              item.id === id ? { ...item, status: 'accepted', orderIds: orders.map((order) => order.id) } : item,
            ),
          },
          currentUser.id,
          'QUOTE_ACCEPT',
          'sales',
          `Accepted quote ${id}`,
        )
      })
    },

    deliverQuote(id) {
      if (!currentUser || !['admin', 'supervisor', 'storekeeper'].includes(cap)) return 'Not allowed'
      let error: string | null = null
      setState((s) => {
        const quote = s.quotations.find((item) => item.id === id)
        if (!quote || quote.status !== 'accepted') {
          error = 'Only an accepted quote can be delivered'
          return s
        }
        const orders = s.productionOrders.filter((order) => quote.orderIds.includes(order.id))
        if (orders.some((order) => order.status !== 'done')) {
          error = 'Finish the production orders for this quote first'
          return s
        }
        let transactions = s.transactions
        for (const line of quote.lines) {
          if (!line.itemId) continue
          const bal = getBalance(line.itemId, transactions)
          if (bal < line.quantity && !s.settings.allowNegativeStock) {
            error = 'Not enough stock to deliver this quote'
            return s
          }
          transactions = [
            {
              id: uid('txn'),
              itemId: line.itemId,
              type: 'issue',
              quantity: line.quantity,
              balanceAfter: bal - line.quantity,
              reference: quote.id,
              userId: currentUser.id,
              createdAt: new Date().toISOString(),
            },
            ...transactions,
          ]
        }
        const amount = quote.lines.reduce((sum, line) => sum + line.quantity * line.unitPrice, 0)
        const invoice: Invoice = {
          id: uid('inv'),
          quotationId: quote.id,
          customer: quote.customer,
          amount,
          paid: 0,
          createdAt: new Date().toISOString(),
        }
        return pushAudit(
          {
            ...s,
            transactions,
            invoices: [invoice, ...s.invoices],
            quotations: s.quotations.map((item) =>
              item.id === id ? { ...item, status: 'delivered', invoiceId: invoice.id } : item,
            ),
          },
          currentUser.id,
          'DELIVER',
          'sales',
          `Delivered ${quote.customer}`,
        )
      })
      return error
    },

    payInvoice(id, amount) {
      if (!currentUser || cap !== 'admin') return
      setState((s) => ({
        ...s,
        invoices: s.invoices.map((invoice) =>
          invoice.id === id ? { ...invoice, paid: Math.min(invoice.amount, invoice.paid + amount) } : invoice,
        ),
      }))
    },

    markAttendance(workerId, day, present) {
      if (!currentUser || !['admin', 'supervisor'].includes(cap)) return
      setState((s) => {
        const existing = s.attendance.find((mark) => mark.workerId === workerId && mark.day === day)
        const attendance = existing
          ? s.attendance.map((mark) => (mark.id === existing.id ? { ...mark, present } : mark))
          : [{ id: uid('att'), workerId, day, present }, ...s.attendance]
        return { ...s, attendance }
      })
    },

    giveAdvance(workerId, amount, date, note) {
      if (!currentUser || !['admin', 'supervisor'].includes(cap) || amount <= 0 || !date) return
      setState((s) =>
        pushAudit(
          {
            ...s,
            advances: [
              { id: uid('adv'), workerId, amount, date, note: note.trim(), status: 'approved', createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() },
              ...s.advances,
            ],
          },
          currentUser.id,
          'ADVANCE',
          'payroll',
          `Salary advance ${amount}`,
        ),
      )
    },

    addPayAdjustment({ workerId, kind, amount, date, reason }) {
      if (!currentUser || cap !== 'admin' || !workerId || !(amount > 0) || !date || !reason.trim()) return
      const now = new Date().toISOString()
      setState((s) =>
        pushAudit(
          {
            ...s,
            payAdjustments: [
              { id: uid('adj'), workerId, kind, amount, date, reason: reason.trim(), createdBy: currentUser.id, createdAt: now, updatedAt: now },
              ...s.payAdjustments,
            ],
          },
          currentUser.id,
          kind === 'bonus' ? 'BONUS' : 'PENALTY',
          'payroll',
          `${kind === 'bonus' ? 'Bonus' : 'Penalty'} ${amount} · ${reason.trim()}`,
        ),
      )
    },

    removePayAdjustment(id) {
      if (!currentUser || cap !== 'admin') return
      setState((s) => {
        const item = s.payAdjustments.find((entry) => entry.id === id)
        if (!item || item.payrollRunId) return s
        return pushAudit(
          { ...s, payAdjustments: s.payAdjustments.filter((entry) => entry.id !== id) },
          currentUser.id,
          'ADJUSTMENT_DELETE',
          'payroll',
          `Removed ${item.kind} ${item.amount}`,
        )
      })
    },

    requestAdvance(amount, note) {
      if (!currentUser || cap === 'viewer') return 'exErrNotAllowed'
      const own = state.workers.find((worker) => worker.userId === currentUser.id)
      if (!own) return 'exErrNoWorker'
      if (!(amount > 0)) return 'exErrAmount'
      if (state.advances.some((item) => item.workerId === own.id && item.status === 'pending')) return 'avErrWaiting'
      const now = new Date().toISOString()
      setState((s) =>
        pushAudit(
          {
            ...s,
            advances: [
              { id: uid('adv'), workerId: own.id, amount, date: now.slice(0, 10), note: note.trim(), status: 'pending', requestedBy: currentUser.id, createdAt: now, updatedAt: now },
              ...s.advances,
            ],
          },
          currentUser.id,
          'ADVANCE_REQUEST',
          'payroll',
          `Asked for a salary advance ${amount}`,
        ),
      )
      return null
    },

    decideAdvance(id, status) {
      if (!currentUser || !['admin', 'supervisor'].includes(cap)) return
      setState((s) => {
        const item = s.advances.find((advance) => advance.id === id)
        if (!item || item.status !== 'pending') return s
        if (cap !== 'admin' && s.workers.find((worker) => worker.id === item.workerId)?.userId === currentUser.id) return s
        const now = new Date().toISOString()
        return pushAudit(
          {
            ...s,
            advances: s.advances.map((advance) =>
              advance.id === id
                ? // The money is handed over when approved, so that day decides which month deducts it.
                  { ...advance, status, date: status === 'approved' ? now.slice(0, 10) : advance.date, decidedBy: currentUser.id, decidedAt: now, updatedAt: now }
                : advance,
            ),
          },
          currentUser.id,
          status === 'approved' ? 'ADVANCE_APPROVE' : 'ADVANCE_REJECT',
          'payroll',
          `Salary advance ${item.amount} ${status}`,
        )
      })
    },

    removeAdvance(id) {
      if (!currentUser) return
      setState((s) => {
        const item = s.advances.find((advance) => advance.id === id)
        const own = s.workers.find((worker) => worker.id === item?.workerId)?.userId === currentUser.id
        if (!item || item.status !== 'pending' || !(own || cap === 'admin')) return s
        return pushAudit(
          { ...s, advances: s.advances.filter((advance) => advance.id !== id) },
          currentUser.id,
          'ADVANCE_DELETE',
          'payroll',
          `Removed salary advance request ${item.amount}`,
        )
      })
    },

    addMissingSupply(taskId, name, quantity) {
      if (!currentUser) return 'exErrNotAllowed'
      const task = state.tasks.find((item) => item.id === taskId)
      if (!task || task.status !== 'blocked') return 'spErrNotBlocked'
      if (!canMoveTask(task, currentUser.id, state.workers, cap)) return 'exErrNotAllowed'
      const item = name.trim()
      if (!item) return 'spErrName'
      const qty = quantity.trim() || undefined
      if ((task.missingSupplies ?? []).some((entry) => entry.name.toLowerCase() === item.toLowerCase() && (entry.quantity ?? '') === (qty ?? ''))) return 'spErrDuplicate'
      const at = new Date().toISOString()
      setState((s) => {
        const tasks = s.tasks.map((entry): Task =>
          entry.id === taskId
            ? {
                ...entry,
                missingSupplies: [...(entry.missingSupplies ?? []), { name: item, quantity: qty }],
                updatedAt: at,
                history: [
                  ...entry.history,
                  { at, text: `Added a missing item: ${qty ? `${item} × ${qty}` : item}`, userId: currentUser.id, supplies: [{ name: item, quantity: qty }] },
                ],
              }
            : entry,
        )
        const request: SupplyRequest = {
          id: uid('sup'),
          taskId,
          taskTitle: task.title,
          name: item,
          quantity: qty,
          reportedBy: currentUser.id,
          reportedAt: at,
          status: 'pending',
          updatedAt: at,
        }
        return pushAudit({ ...s, tasks, supplyRequests: [request, ...(s.supplyRequests ?? [])] }, currentUser.id, 'SUPPLY_REQUEST', 'supplies', `Missing ${item} on task ${taskId}`)
      })
      return null
    },

    requestSupply({ name, quantity, note }) {
      if (!currentUser || cap === 'viewer') return 'exErrNotAllowed'
      const item = name.trim()
      if (!item) return 'spErrName'
      const duplicate = state.supplyRequests.some(
        (request) => request.status === 'pending' && request.reportedBy === currentUser.id && request.name.toLowerCase() === item.toLowerCase(),
      )
      if (duplicate) return 'spErrDuplicate'
      const now = new Date().toISOString()
      setState((s) =>
        pushAudit(
          {
            ...s,
            supplyRequests: [
              {
                id: uid('sup'),
                taskTitle: '',
                name: item,
                quantity: quantity.trim() || undefined,
                note: note.trim() || undefined,
                reportedBy: currentUser.id,
                reportedAt: now,
                status: 'pending',
                updatedAt: now,
              },
              ...s.supplyRequests,
            ],
          },
          currentUser.id,
          'SUPPLY_REQUEST',
          'supplies',
          `Asked for ${item}`,
        ),
      )
      return null
    },

    addTodo(text, forUserId) {
      if (!currentUser) return 'Sign in first'
      const clean = text.trim().slice(0, 500)
      if (!clean) return 'Write the note first'
      const owner = forUserId || currentUser.id
      if (owner !== currentUser.id) {
        if (cap !== 'admin' && cap !== 'supervisor') return 'Not allowed'
        if (!state.users.some((item) => item.id === owner && item.active)) return 'Person not found'
      }
      const note: TodoNote = { id: uid('todo'), userId: owner, createdBy: currentUser.id, text: clean, done: false, createdAt: new Date().toISOString() }
      setState((s) => ({ ...s, todos: [note, ...(s.todos ?? [])] }))
      return null
    },

    toggleTodo(id) {
      if (!currentUser) return
      setState((s) => ({
        ...s,
        todos: (s.todos ?? []).map((item) =>
          item.id === id && item.userId === currentUser.id
            ? { ...item, done: !item.done, doneAt: item.done ? undefined : new Date().toISOString() }
            : item,
        ),
      }))
    },

    removeTodo(id) {
      if (!currentUser) return
      setState((s) => ({
        ...s,
        todos: (s.todos ?? []).filter((item) => !(item.id === id && (item.userId === currentUser.id || item.createdBy === currentUser.id))),
      }))
    },

    removeSupply(id) {
      if (!currentUser) return
      setState((s) => {
        const request = s.supplyRequests.find((item) => item.id === id)
        if (!request || request.status !== 'pending' || !(cap === 'admin' || request.reportedBy === currentUser.id)) return s
        return pushAudit(
          { ...s, supplyRequests: s.supplyRequests.filter((item) => item.id !== id) },
          currentUser.id,
          'SUPPLY_DELETE',
          'supplies',
          `Removed supply request ${request.name}`,
        )
      })
    },

    addExpense({ workerId, amount, date, note }) {
      if (!currentUser || cap === 'viewer') return 'exErrNotAllowed'
      const own = state.workers.find((worker) => worker.userId === currentUser.id)
      const canChoose = cap === 'admin' || cap === 'supervisor'
      const target = canChoose && workerId ? workerId : own?.id
      if (!target) return 'exErrNoWorker'
      if (!(amount > 0)) return 'exErrAmount'
      if (!date) return 'exErrDate'
      if (!note.trim()) return 'exErrNote'
      const now = new Date().toISOString()
      setState((s) =>
        pushAudit(
          {
            ...s,
            expenses: [
              { id: uid('exp'), workerId: target, amount, date, note: note.trim(), status: 'pending', createdAt: now, updatedAt: now },
              ...s.expenses,
            ],
          },
          currentUser.id,
          'EXPENSE',
          'expenses',
          `Expense ${amount} · ${note.trim()}`,
        ),
      )
      return null
    },

    decideExpense(id, status) {
      if (!currentUser || !['admin', 'supervisor'].includes(cap)) return
      setState((s) => {
        const item = s.expenses.find((expense) => expense.id === id)
        // Once it is paid or settled in a payroll, the decision is final.
        if (!item || item.paidAt || item.payrollRunId) return s
        // A supervisor only answers a waiting expense of someone else. Changing a decision stays with the admin.
        if (cap !== 'admin' && (item.status !== 'pending' || s.workers.find((worker) => worker.id === item.workerId)?.userId === currentUser.id)) return s
        const now = new Date().toISOString()
        return pushAudit(
          {
            ...s,
            expenses: s.expenses.map((expense) =>
              expense.id === id ? { ...expense, status, decidedBy: currentUser.id, decidedAt: now, updatedAt: now } : expense,
            ),
          },
          currentUser.id,
          status === 'approved' ? 'EXPENSE_APPROVE' : 'EXPENSE_REJECT',
          'expenses',
          `Expense ${item.amount} ${status}`,
        )
      })
    },

    payExpense(id) {
      if (!currentUser || cap !== 'admin') return
      setState((s) => {
        const item = s.expenses.find((expense) => expense.id === id)
        if (!item || item.paidAt || item.payrollRunId || item.status === 'rejected') return s
        const now = new Date().toISOString()
        return pushAudit(
          {
            ...s,
            expenses: s.expenses.map((expense) =>
              expense.id === id
                ? {
                    ...expense,
                    // Paying a waiting expense approves it at the same time.
                    status: 'approved' as const,
                    decidedBy: expense.decidedBy ?? currentUser.id,
                    decidedAt: expense.decidedAt ?? now,
                    paidAt: now,
                    paidBy: currentUser.id,
                    updatedAt: now,
                  }
                : expense,
            ),
          },
          currentUser.id,
          'EXPENSE_PAY',
          'expenses',
          `Paid expense ${item.amount}`,
        )
      })
    },

    removeExpense(id) {
      if (!currentUser) return
      setState((s) => {
        const item = s.expenses.find((expense) => expense.id === id)
        if (!item || item.paidAt || item.payrollRunId) return s
        const own = s.workers.find((worker) => worker.id === item.workerId)?.userId === currentUser.id
        // The worker can take back their own request while it still waits. The admin can remove any open one.
        if (!(cap === 'admin' || (own && item.status === 'pending'))) return s
        return pushAudit(
          { ...s, expenses: s.expenses.filter((expense) => expense.id !== id) },
          currentUser.id,
          'EXPENSE_DELETE',
          'expenses',
          `Removed expense ${item.amount}`,
        )
      })
    },

    runPayroll(period) {
      if (!currentUser || cap !== 'admin') return
      setState((s) => {
        const appliedIds = new Set<string>()
        const expenseIds = new Set<string>()
        const directIds = new Set<string>()
        const lines = s.workers.filter((worker) => worker.active && onPayroll(s.customRoles, s.users, worker)).map((worker) => {
          const days = s.attendance.filter((mark) => mark.workerId === worker.id && mark.present && mark.day.startsWith(period)).length
          const wage = worker.monthlySalary ?? 0
          const direct = directAdjustments(s.payAdjustments, worker.id, period, true)
          direct.forEach((item) => directIds.add(item.taskId))
          const adjustments = [...workerPayrollAdjustments(s.tasks, worker.id, period), ...direct]
          const counted = adjustments.filter((item) => item.status === 'approved')
          const bonus = counted.filter((item) => item.kind === 'bonus').reduce((sum, item) => sum + item.amount, 0)
          const penalty = counted.filter((item) => item.kind === 'penalty').reduce((sum, item) => sum + item.amount, 0)
          const open = advancesDue(s.advances, s.payrollRuns, worker.id, period)
          open.forEach((advance) => appliedIds.add(advance.id))
          const advance = open.reduce((sum, item) => sum + item.amount, 0)
          const expenseItems = workerPayrollExpenses(s.expenses, worker.id, period)
          expenseItems.forEach((item) => expenseIds.add(item.expenseId))
          const expenses = expenseItems.filter((item) => item.status === 'approved').reduce((sum, item) => sum + item.amount, 0)
          return { workerId: worker.id, days, wage, bonus, penalty, advance, expenses, net: wage + bonus - penalty - advance + expenses, adjustments, expenseItems }
        })
        const run: PayrollRun = { id: uid('pay'), period, lines, createdAt: new Date().toISOString() }
        return pushAudit(
          {
            ...s,
            payrollRuns: [run, ...s.payrollRuns],
            payAdjustments: s.payAdjustments.map((item) => (directIds.has(item.id) ? { ...item, payrollRunId: run.id, updatedAt: new Date().toISOString() } : item)),
            advances: s.advances.map((item) => (appliedIds.has(item.id) ? { ...item, payrollRunId: run.id } : item)),
            expenses: s.expenses.map((item) => (expenseIds.has(item.id) ? { ...item, payrollRunId: run.id, updatedAt: new Date().toISOString() } : item)),
          },
          currentUser.id,
          'PAYROLL',
          'payroll',
          `Payroll ${period}`,
        )
      })
    },

    removePayrollRun(id) {
      if (!currentUser || cap !== 'admin') return
      setState((s) => {
        const run = s.payrollRuns.find((item) => item.id === id)
        if (!run) return s
        return pushAudit(
          {
            ...s,
            payrollRuns: s.payrollRuns.filter((item) => item.id !== id),
            payAdjustments: s.payAdjustments.map((item) => (item.payrollRunId === id ? { ...item, payrollRunId: undefined, updatedAt: new Date().toISOString() } : item)),
            advances: s.advances.map((item) => (item.payrollRunId === id ? { ...item, payrollRunId: undefined } : item)),
            expenses: s.expenses.map((item) => (item.payrollRunId === id ? { ...item, payrollRunId: undefined, updatedAt: new Date().toISOString() } : item)),
          },
          currentUser.id,
          'PAYROLL_DELETE',
          'payroll',
          `Removed payroll ${run.period}`,
        )
      })
    },

    registerSerials(orderId) {
      if (!currentUser || !['admin', 'supervisor'].includes(cap)) return 'Not allowed'
      let error: string | null = null
      setState((s) => {
        const order = s.productionOrders.find((item) => item.id === orderId)
        if (!order || order.status !== 'done') {
          error = 'The production order has to be finished first'
          return s
        }
        const passed = s.qcChecks.some((check) => check.taskId === order.taskId && check.result === 'pass')
        if (!passed) {
          error = 'Record a QC pass on the order task before printing serials'
          return s
        }
        if (s.serials.some((unit) => unit.orderId === order.id)) {
          error = 'Serials already exist for this order'
          return s
        }
        const serials: SerialUnit[] = Array.from({ length: order.quantity }, (_, index) => ({
          id: uid('sn'),
          code: `${order.recipeId.slice(-4).toUpperCase()}-${order.id.slice(-4).toUpperCase()}-${String(index + 1).padStart(3, '0')}`,
          recipeId: order.recipeId,
          taskId: order.taskId,
          orderId: order.id,
          createdAt: new Date().toISOString(),
        }))
        return pushAudit(
          { ...s, serials: [...serials, ...s.serials] },
          currentUser.id,
          'SERIALS',
          'trace',
          `Registered ${serials.length} serials for ${order.id}`,
        )
      })
      return error
    },

    createLead(input) {
      if (!currentUser || !['admin', 'supervisor'].includes(cap)) return
      setState((s) => {
        const assigned = assignVisit(s, input.workerId)
        const taskId = uid('task')
        const leadId = uid('lead')
        const serviceLabel =
          input.service === 'battery_change' ? 'Battery change' : input.service === 'service' ? 'Service visit' : 'Inspection'
        const address = [input.street, input.city, input.area].filter(Boolean).join(', ')
        const locationUrl = input.locationUrl?.trim() || undefined
        const attachments = input.attachments?.length ? input.attachments : input.photoDataUrl ? [input.photoDataUrl] : []
        const task: Task = {
          id: taskId,
          title: `${serviceLabel}: ${input.firstName} ${input.lastName}`,
          description: [address, input.phone, locationUrl, input.note].filter(Boolean).join('\n'),
          type: 'general',
          status: 'todo',
          assigneeIds: assigned.workerId ? [assigned.workerId] : [],
          activity: 'general',
          creatorId: currentUser.id,
          dueDate: new Date(input.appointmentAt).toISOString(),
          followUps: [],
          comments: [],
          history: [{ at: new Date().toISOString(), text: 'Opened from a service lead', userId: currentUser.id }],
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        }
        const lead: Lead = {
          id: leadId,
          firstName: input.firstName,
          lastName: input.lastName,
          phone: input.phone,
          street: input.street,
          city: input.city,
          area: input.area,
          locationUrl,
          service: input.service,
          appointmentAt: new Date(input.appointmentAt).toISOString(),
          workerId: assigned.workerId,
          status: 'scheduled',
          photoDataUrl: attachments[0],
          attachments,
          notes: input.note
            ? [{ id: uid('ln'), userId: currentUser.id, text: input.note, createdAt: new Date().toISOString() }]
            : [],
          taskId,
          createdAt: new Date().toISOString(),
        }
        return pushAudit(
          { ...s, workers: assigned.workers, leads: [lead, ...s.leads], tasks: [task, ...s.tasks] },
          currentUser.id,
          'LEAD',
          'leads',
          `Lead ${lead.firstName} ${lead.lastName}`,
        )
      })
    },

    updateLead(id, input) {
      if (!currentUser || !canEditVisits(cap)) return
      const parsed = new Date(input.appointmentAt)
      if (Number.isNaN(parsed.getTime())) return
      setState((s) => {
        const lead = s.leads.find((item) => item.id === id)
        if (!lead) return s
        const assigned = assignVisit(s, input.workerId)
        const appointmentAt = parsed.toISOString()
        const status = input.status ?? lead.status
        const note = input.note?.trim()
        const serviceLabel =
          input.service === 'battery_change' ? 'Battery change' : input.service === 'service' ? 'Service visit' : 'Inspection'
        const address = [input.street, input.city, input.area].filter(Boolean).join(', ')
        const locationUrl = input.locationUrl?.trim() || undefined
        const attachments = input.attachments?.length ? input.attachments : input.photoDataUrl ? [input.photoDataUrl] : []
        const taskStatus =
          status === 'done'
            ? ('done' as const)
            : status === 'cancelled'
              ? ('blocked' as const)
              : status === 'on_site'
                ? ('in_progress' as const)
                : ('todo' as const)
        return pushAudit(
          {
            ...s,
            workers: assigned.workers,
            leads: s.leads.map((item) =>
              item.id === id
                ? {
                    ...item,
                    firstName: input.firstName,
                    lastName: input.lastName,
                    phone: input.phone,
                    street: input.street,
                    city: input.city,
                    area: input.area,
                    locationUrl,
                    service: input.service,
                    appointmentAt,
                    workerId: assigned.workerId,
                    photoDataUrl: attachments[0],
                    attachments,
                    status,
                    notes: note
                      ? [...item.notes, { id: uid('ln'), userId: currentUser.id, text: note, createdAt: new Date().toISOString() }]
                      : item.notes,
                  }
                : item,
            ),
            tasks: s.tasks.map((task) =>
              task.id === lead.taskId
                ? {
                    ...task,
                    title: `${serviceLabel}: ${input.firstName} ${input.lastName}`,
                    description: [address, input.phone, locationUrl].filter(Boolean).join('\n'),
                    dueDate: appointmentAt,
                    assigneeIds: assigned.workerId ? [assigned.workerId] : [],
                    status: status !== lead.status ? taskStatus : task.status,
                    updatedAt: new Date().toISOString(),
                  }
                : task,
            ),
          },
          currentUser.id,
          'LEAD_UPDATE',
          'leads',
          `Updated ${input.firstName} ${input.lastName}`,
        )
      })
    },

    addLeadNote(leadId, text) {
      if (!currentUser || !text.trim()) return
      setState((s) => ({
        ...s,
        leads: s.leads.map((lead) =>
          lead.id === leadId
            ? {
                ...lead,
                notes: [...lead.notes, { id: uid('ln'), userId: currentUser.id, text: text.trim(), createdAt: new Date().toISOString() }],
              }
            : lead,
        ),
      }))
    },

    updateLeadStatus(leadId, status) {
      if (!currentUser || !canEditVisits(cap)) return
      setState((s) => {
        const lead = s.leads.find((item) => item.id === leadId)
        const tasks =
          lead?.taskId && (status === 'done' || status === 'cancelled')
            ? s.tasks.map((task) =>
                task.id === lead.taskId ? { ...task, status: status === 'done' ? 'done' as const : 'blocked' as const, updatedAt: new Date().toISOString() } : task,
              )
            : s.tasks
        return {
          ...s,
          tasks,
          leads: s.leads.map((item) => (item.id === leadId ? { ...item, status } : item)),
        }
      })
    },

    rescheduleLead(leadId, appointmentAt) {
      if (!currentUser || !canEditVisits(cap)) return
      const parsed = new Date(appointmentAt)
      if (Number.isNaN(parsed.getTime())) return
      const nextAt = parsed.toISOString()
      setState((s) => {
        const lead = s.leads.find((item) => item.id === leadId)
        if (!lead) return s
        return pushAudit(
          {
            ...s,
            leads: s.leads.map((item) => (item.id === leadId ? { ...item, appointmentAt: nextAt } : item)),
            tasks: s.tasks.map((task) =>
              task.id === lead.taskId ? { ...task, dueDate: nextAt, updatedAt: new Date().toISOString() } : task,
            ),
          },
          currentUser.id,
          'LEAD_RESCHEDULE',
          'leads',
          `Rescheduled ${lead.firstName} ${lead.lastName}`,
        )
      })
    },

    upsertWorker(input) {
      if (!currentUser || !['admin', 'supervisor'].includes(cap)) return
      setState((s) => {
        const existing = input.id ? s.workers.find((w) => w.id === input.id) : null
        let users = s.users
        let userId = input.userId || existing?.userId
        if (cap === 'admin' && input.email?.trim()) {
          const email = input.email.trim()
          const linked = userId ? users.find((user) => user.id === userId) : users.find((user) => user.email.toLowerCase() === email.toLowerCase())
          const user: User = {
            id: linked?.id ?? uid('u'),
            name: input.name,
            email,
            role: input.role || linked?.role || 'worker',
            password: input.password || (linked ? linked.password : 'changeme'),
            active: input.active,
            avatarColor: linked?.avatarColor || '#0F766E',
          }
          users = linked ? users.map((item) => (item.id === linked.id ? user : item)) : [user, ...users]
          userId = user.id
        }
        const worker: Worker = {
          id: existing?.id ?? uid('w'),
          name: input.name,
          department: input.department,
          team: input.team,
          active: input.active,
          userId,
          phone: input.phone,
          skills: input.skills,
          dailyWage: input.dailyWage,
          monthlySalary: input.monthlySalary,
        }
        const workers = existing
          ? s.workers.map((w) => (w.id === existing.id ? worker : w))
          : [worker, ...s.workers]
        return pushAudit(
          { ...s, users, workers },
          currentUser.id,
          existing ? 'WORKER_UPDATE' : 'WORKER_CREATE',
          'workers',
          `${existing ? 'Updated' : 'Created'} worker ${worker.name}`,
        )
      })
    },

    savePerson(input) {
      if (!currentUser) return 'Sign in first'
      const isAdmin = cap === 'admin'
      const canEdit = isAdmin || cap === 'supervisor'
      if (!canEdit) return 'Not allowed'
      const creating = !input.userId && !input.workerId
      if (creating && !isAdmin) return 'Only an admin can add a person'
      const name = input.name.trim()
      if (!name) return 'Name is required'
      const email = input.email.trim()
      const existingUser = input.userId
        ? state.users.find((user) => user.id === input.userId)
        : input.workerId
          ? state.users.find((user) => user.id === state.workers.find((worker) => worker.id === input.workerId)?.userId)
          : undefined
      if (isAdmin) {
        if (!email) return 'Login email is required'
        if (creating && !input.password) return 'Password is required'
        const clash = state.users.find((user) => user.email.toLowerCase() === email.toLowerCase() && user.id !== existingUser?.id)
        if (clash) return 'That email is already used'
      } else if (!existingUser && !input.workerId) {
        return 'Only an admin can add a login'
      }
      setState((s) => {
        let users = s.users
        let user = existingUser ? users.find((item) => item.id === existingUser.id) : undefined
        if (isAdmin) {
          const next: User = {
            id: user?.id ?? uid('u'),
            name,
            email,
            role: input.role || user?.role || 'worker',
            password: input.password || (user ? user.password : 'changeme'),
            active: input.active,
            avatarColor: user?.avatarColor || '#0F766E',
            // The built-in admin has no work record, so its WhatsApp number is kept on the login. Everyone else keeps it on their work record.
            phone: (input.role || user?.role) === 'admin' ? (input.phone?.trim() || undefined) : undefined,
          }
          users = user ? users.map((item) => (item.id === user!.id ? next : item)) : [next, ...users]
          user = next
        } else if (user) {
          user = { ...user, name, active: input.active }
          users = users.map((item) => (item.id === user!.id ? user! : item))
        }
        const role = user?.role ?? input.role
        let workers = s.workers
        const linked = (input.workerId ? workers.find((worker) => worker.id === input.workerId) : undefined)
          ?? (user ? workers.find((worker) => worker.userId === user.id) : undefined)
        if (role === 'admin') {
          if (linked) {
            workers = workers.map((worker) => (
              worker.id === linked.id ? { ...worker, name, active: false } : worker
            ))
          }
        } else {
          const worker: Worker = {
            id: linked?.id ?? uid('w'),
            name,
            department: input.department.trim() || linked?.department || 'Assembly',
            team: input.team.trim() || linked?.team || 'Line',
            active: user ? user.active : input.active,
            userId: user?.id ?? linked?.userId,
            phone: input.phone ?? linked?.phone,
            skills: input.skills ?? linked?.skills ?? [],
            dailyWage: linked?.dailyWage ?? 0,
            monthlySalary: input.monthlySalary,
          }
          workers = linked
            ? workers.map((item) => (item.id === linked.id ? worker : item))
            : [worker, ...workers]
        }
        return pushAudit(
          { ...s, users, workers },
          currentUser.id,
          creating ? 'PERSON_CREATE' : 'PERSON_UPDATE',
          'workers',
          `${creating ? 'Added' : 'Updated'} ${name}`,
        )
      })
      return null
    },

    removePerson(input) {
      if (!currentUser || cap !== 'admin') return 'Only an admin can delete a person'
      const user = input.userId ? state.users.find((item) => item.id === input.userId) : undefined
      const worker = input.workerId
        ? state.workers.find((item) => item.id === input.workerId)
        : user
          ? state.workers.find((item) => item.userId === user.id)
          : undefined
      if (!user && !worker) return 'Person not found'
      if (user?.id === currentUser.id) return 'You cannot delete your own login'
      if (user && actsAs(state.customRoles, user.role) === 'admin') {
        const otherAdmins = state.users.filter((item) => item.id !== user.id && item.active && actsAs(state.customRoles, item.role) === 'admin')
        if (!otherAdmins.length) return 'This is the only active admin. Add another admin first.'
      }
      // A person with records cannot disappear without breaking those records. They can be set Inactive instead.
      const ids = [user?.id, worker?.id].filter((id): id is string => !!id)
      const records: unknown[] = [
        state.tasks, state.taskTemplates, state.transactions, state.productionOrders, state.qcChecks,
        state.purchaseRequests, state.quotations, state.invoices, state.attendance, state.payrollRuns,
        state.advances, state.payAdjustments, state.expenses, state.serials, state.leads, state.supplyRequests,
      ]
      const text = JSON.stringify(records)
      if (ids.some((id) => text.includes(`"${id}"`))) return 'This person has tasks, money or other records. Set them to Inactive instead of deleting.'
      const label = user?.name ?? worker?.name ?? ''
      setState((s) =>
        pushAudit(
          {
            ...s,
            users: s.users.filter((item) => item.id !== user?.id),
            workers: s.workers.filter((item) => item.id !== worker?.id),
          },
          currentUser.id,
          'PERSON_DELETE',
          'workers',
          `Deleted ${label}`,
        ),
      )
      return null
    },

    upsertUser(input) {
      if (!currentUser || cap !== 'admin') return
      setState((s) => {
        const existing = input.id ? s.users.find((u) => u.id === input.id) : null
        const user: User = {
          id: existing?.id ?? uid('u'),
          name: input.name,
          email: input.email,
          role: input.role as Role,
          password: input.password || (existing ? existing.password : 'changeme'),
          active: input.active,
          avatarColor: input.avatarColor || existing?.avatarColor || '#0F766E',
        }
        const users = existing
          ? s.users.map((u) => (u.id === existing.id ? user : u))
          : [user, ...s.users]
        return pushAudit(
          { ...s, users, workers: syncWorkerForUser(s.workers, user) },
          currentUser.id,
          existing ? 'USER_UPDATE' : 'USER_CREATE',
          'users',
          `${existing ? 'Updated' : 'Created'} user ${user.email} (${user.role})`,
        )
      })
    },

    resolveAlert(alertId) {
      setState((s) => ({
        ...s,
        alerts: s.alerts.map((a) => (a.id === alertId ? { ...a, resolved: true } : a)),
      }))
    },

    updateSettings(patch) {
      if (!currentUser || cap !== 'admin') return
      setState((s) =>
        pushAudit(
          { ...s, settings: { ...s.settings, ...patch } },
          currentUser.id,
          'SETTINGS_UPDATE',
          'settings',
          'Updated system settings',
        ),
      )
    },

    addRole(name, like) {
      if (!currentUser || cap !== 'admin') return
      const trimmed = name.trim()
      if (!trimmed) return
      setState((s) => {
        const role = { id: uid('role'), name: trimmed, actsAs: like }
        const copied = s.settings.screenAccess?.[like]
        const settings = copied
          ? { ...s.settings, screenAccess: { ...s.settings.screenAccess, [role.id]: copied } }
          : s.settings
        return pushAudit(
          { ...s, settings, customRoles: [...s.customRoles, role] },
          currentUser.id,
          'ROLE_CREATE',
          'users',
          `Added role ${trimmed}`,
        )
      })
    },

    removeRole(id) {
      if (!currentUser || cap !== 'admin') return 'Not allowed'
      if (state.users.some((user) => user.role === id)) return 'A user still has this role'
      setState((s) => {
        const role = s.customRoles.find((item) => item.id === id)
        if (!role) return s
        const screenAccess = { ...s.settings.screenAccess }
        delete screenAccess[id]
        return pushAudit(
          {
            ...s,
            customRoles: s.customRoles.filter((item) => item.id !== id),
            settings: { ...s.settings, screenAccess },
          },
          currentUser.id,
          'ROLE_DELETE',
          'users',
          `Removed role ${role.name}`,
        )
      })
      return null
    },
  }

  if (!ready) {
    return <div className="empty" style={{ padding: 48 }}>Loading the workspace…</div>
  }

  return <AppContext.Provider value={api}>{children}</AppContext.Provider>
}

export function useApp() {
  const ctx = useContext(AppContext)
  if (!ctx) throw new Error('useApp must be used within AppProvider')
  return ctx
}
