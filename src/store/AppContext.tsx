import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react'
import { SEED } from '../data/seed'
import { getBalance, uid } from '../lib/utils'
import type {
  Alert,
  AppSettings,
  AppState,
  InventoryItem,
  Role,
  StockTxnType,
  Task,
  TaskPriority,
  TaskStatus,
  TaskType,
  User,
  Worker,
} from '../types'

const STORAGE_KEY = 'wattops-next-state-v1'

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
  priority: TaskPriority
  assigneeId?: string
  dueDate?: string
  relatedItemId?: string
}

type AppContextValue = {
  state: AppState
  currentUser: User | null
  login: (email: string, password: string) => string | null
  logout: () => void
  resetDemo: () => void
  upsertItem: (item: Omit<InventoryItem, 'id' | 'createdAt' | 'updatedAt'> & { id?: string }) => void
  recordStock: (input: StockInput) => string | null
  createTask: (input: TaskInput) => void
  updateTaskStatus: (taskId: string, status: TaskStatus) => void
  addTaskComment: (taskId: string, text: string) => void
  upsertWorker: (worker: Omit<Worker, 'id'> & { id?: string }) => void
  upsertUser: (user: Omit<User, 'id' | 'avatarColor'> & { id?: string; avatarColor?: string }) => void
  resolveAlert: (alertId: string) => void
  updateSettings: (patch: Partial<AppSettings>) => void
  balanceOf: (itemId: string) => number
}

const AppContext = createContext<AppContextValue | null>(null)

function loadState(): AppState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) return structuredClone(SEED)
    return { ...structuredClone(SEED), ...JSON.parse(raw), currentUserId: null }
  } catch {
    return structuredClone(SEED)
  }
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

export function AppProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<AppState>(() => loadState())

  useEffect(() => {
    const { currentUserId: _uid, ...persistable } = state
    localStorage.setItem(STORAGE_KEY, JSON.stringify(persistable))
  }, [state])

  const currentUser = useMemo(
    () => state.users.find((u) => u.id === state.currentUserId) ?? null,
    [state.users, state.currentUserId],
  )

  const api: AppContextValue = {
    state,
    currentUser,
    balanceOf: (itemId) => getBalance(itemId, state.transactions),

    login(email, password) {
      const user = state.users.find(
        (u) => u.email.toLowerCase() === email.toLowerCase() && u.password === password && u.active,
      )
      if (!user) return 'Invalid email or password'
      setState((s) =>
        pushAudit({ ...s, currentUserId: user.id }, user.id, 'LOGIN', 'auth', `${user.name} signed in`),
      )
      return null
    },

    logout() {
      if (!state.currentUserId) return
      setState((s) => {
        const next = pushAudit(s, s.currentUserId!, 'LOGOUT', 'auth', 'User signed out')
        return { ...next, currentUserId: null }
      })
    },

    resetDemo() {
      localStorage.removeItem(STORAGE_KEY)
      setState(structuredClone(SEED))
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
      if (!['admin', 'supervisor'].includes(currentUser.role)) return
      setState((s) => {
        const task: Task = {
          id: uid('task'),
          title: input.title,
          description: input.description,
          type: input.type,
          status: 'todo',
          priority: input.priority,
          assigneeId: input.assigneeId,
          creatorId: currentUser.id,
          dueDate: input.dueDate,
          relatedItemId: input.relatedItemId,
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

    updateTaskStatus(taskId, status) {
      if (!currentUser) return
      setState((s) => {
        const tasks = s.tasks.map((t) => {
          if (t.id !== taskId) return t
          if (
            currentUser.role === 'worker' &&
            t.assigneeId &&
            s.workers.find((w) => w.id === t.assigneeId)?.userId !== currentUser.id
          ) {
            return t
          }
          return {
            ...t,
            status,
            updatedAt: new Date().toISOString(),
            history: [
              ...t.history,
              {
                at: new Date().toISOString(),
                text: `Status → ${status}`,
                userId: currentUser.id,
              },
            ],
          }
        })
        return pushAudit(
          { ...s, tasks },
          currentUser.id,
          'TASK_STATUS',
          'tasks',
          `Updated task ${taskId} → ${status}`,
        )
      })
    },

    addTaskComment(taskId, text) {
      if (!currentUser || !text.trim()) return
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
                    createdAt: new Date().toISOString(),
                  },
                ],
                updatedAt: new Date().toISOString(),
              }
            : t,
        ),
      }))
    },

    upsertWorker(input) {
      if (!currentUser || !['admin', 'supervisor'].includes(currentUser.role)) return
      setState((s) => {
        const existing = input.id ? s.workers.find((w) => w.id === input.id) : null
        const worker: Worker = {
          id: existing?.id ?? uid('w'),
          name: input.name,
          department: input.department,
          team: input.team,
          active: input.active,
          userId: input.userId,
          phone: input.phone,
          skills: input.skills,
        }
        const workers = existing
          ? s.workers.map((w) => (w.id === existing.id ? worker : w))
          : [worker, ...s.workers]
        return pushAudit(
          { ...s, workers },
          currentUser.id,
          existing ? 'WORKER_UPDATE' : 'WORKER_CREATE',
          'workers',
          `${existing ? 'Updated' : 'Created'} worker ${worker.name}`,
        )
      })
    },

    upsertUser(input) {
      if (!currentUser || currentUser.role !== 'admin') return
      setState((s) => {
        const existing = input.id ? s.users.find((u) => u.id === input.id) : null
        const user: User = {
          id: existing?.id ?? uid('u'),
          name: input.name,
          email: input.email,
          role: input.role as Role,
          password: input.password || existing?.password || 'changeme',
          active: input.active,
          avatarColor: input.avatarColor || existing?.avatarColor || '#0F766E',
        }
        const users = existing
          ? s.users.map((u) => (u.id === existing.id ? user : u))
          : [user, ...s.users]
        return pushAudit(
          { ...s, users },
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
      if (!currentUser || currentUser.role !== 'admin') return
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
  }

  return <AppContext.Provider value={api}>{children}</AppContext.Provider>
}

export function useApp() {
  const ctx = useContext(AppContext)
  if (!ctx) throw new Error('useApp must be used within AppProvider')
  return ctx
}
