import type { AppSettings, CustomRole, Role } from '../types'
import { roleLabel } from './utils'

export const ROLES: Role[] = ['admin', 'supervisor', 'storekeeper', 'worker', 'viewer']

/** Screens an admin can show or hide for other roles. */
export const SCREENS: { path: string; label: string }[] = [
  { path: '/', label: 'Dashboard' },
  { path: '/inventory', label: 'Inventory' },
  { path: '/tasks', label: 'Tasks' },
  { path: '/supplies', label: 'Missing supplies' },
  { path: '/alerts', label: 'Alerts' },
  { path: '/recipes', label: 'Recipes' },
  { path: '/production', label: 'Production orders' },
  { path: '/reservations', label: 'Reservations' },
  { path: '/quality', label: 'Quality' },
  { path: '/purchasing', label: 'Purchasing' },
  { path: '/sales', label: 'Sales' },
  { path: '/finance', label: 'Finance' },
  { path: '/payroll', label: 'Payroll' },
  { path: '/expenses', label: 'Expenses' },
  { path: '/advances', label: 'Salary advances' },
  { path: '/bonuses', label: 'Bonuses & penalties' },
  { path: '/trace', label: 'Serial / QR Traceability' },
  { path: '/reports', label: 'Advanced Reporting' },
  { path: '/leads', label: 'Leads' },
  { path: '/calendar', label: 'Calendar' },
  { path: '/workers', label: 'Workers' },
  { path: '/audit', label: 'Audit log' },
  { path: '/settings', label: 'Settings' },
]

const ALL = SCREENS.map((s) => s.path)

export function actsAs(customRoles: CustomRole[] | undefined, role: string | undefined): Role {
  if (!role) return 'viewer'
  if ((ROLES as string[]).includes(role)) return role as Role
  return customRoles?.find((item) => item.id === role)?.actsAs ?? 'viewer'
}

/** True for the built-in admin and for any custom role set up to do what an admin can do, such as a CEO role. */
export function actsAsAdmin(customRoles: CustomRole[] | undefined, role: string | undefined): boolean {
  return actsAs(customRoles, role) === 'admin'
}

/** CEOs can be given tasks but are not paid through payroll. */
export function onPayroll(
  customRoles: CustomRole[] | undefined,
  users: { id: string; role: string }[],
  worker: { userId?: string },
): boolean {
  const user = worker.userId ? users.find((item) => item.id === worker.userId) : undefined
  return !user || !actsAsAdmin(customRoles, user.role)
}

export function roleName(customRoles: CustomRole[] | undefined, role: string, lang: 'en' | 'ar' = 'en'): string {
  return customRoles?.find((item) => item.id === role)?.name ?? roleLabel(role, lang)
}

function screenPath(path: string) {
  return path === '/users' ? '/workers' : path
}

export function pathsFor(settings: AppSettings, role: string | undefined): string[] {
  if (!role || role === 'admin') return ALL
  const saved = settings.screenAccess?.[role]
  if (!saved) return ALL
  const list = [...new Set(saved.map(screenPath).filter((path) => ALL.includes(path)))]
  return list.length ? list : ['/']
}

export function canOpen(settings: AppSettings, role: string | undefined, path: string): boolean {
  if (path === '/permissions') return role === 'admin'
  // Everyone has their own to-do list.
  if (path === '/todo') return true
  if (role === 'admin') return true
  return pathsFor(settings, role).includes(screenPath(path))
}

/** Anyone who can work the visits screens may edit a lead. Viewers stay read-only. */
export function canEditVisits(capability: Role | undefined): boolean {
  return !!capability && capability !== 'viewer'
}
