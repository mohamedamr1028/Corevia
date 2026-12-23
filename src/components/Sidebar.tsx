import { NavLink } from 'react-router-dom'
import {
  LayoutDashboard,
  Package,
  ListTodo,
  Users,
  Bell,
  ScrollText,
  Settings,
  Factory,
  ShoppingCart,
  BadgeDollarSign,
  ClipboardCheck,
  QrCode,
  BarChart3,
  CalendarDays,
  ClipboardList,
  MapPin,
  Receipt,
  Banknote,
  Award,
  ListChecks,
} from 'lucide-react'
import { Shield } from 'lucide-react'
import { useApp } from '../store/AppContext'
import { translate } from '../i18n'
import { canOpen } from '../lib/permissions'
import { Mark } from './Mark'

const groups = [
  {
    label: 'navOps',
    items: [
      { to: '/', label: 'dashboard', icon: LayoutDashboard, end: true },
      { to: '/inventory', label: 'inventory', icon: Package },
      { to: '/tasks', label: 'tasks', icon: ListTodo },
      { to: '/todo', label: 'todo', icon: ListChecks },
      { to: '/supplies', label: 'supplies', icon: ClipboardList },
      { to: '/alerts', label: 'alerts', icon: Bell },
    ],
  },
  {
    label: 'navProduction',
    items: [
      { to: '/recipes', label: 'recipes', icon: Factory },
      { to: '/production', label: 'productionOrders', icon: ClipboardCheck },
      { to: '/reservations', label: 'reservations', icon: Package },
      { to: '/quality', label: 'quality', icon: ClipboardCheck },
      { to: '/purchasing', label: 'purchasing', icon: ShoppingCart },
    ],
  },
  {
    label: 'navSales',
    items: [
      { to: '/sales', label: 'sales', icon: BadgeDollarSign },
      { to: '/finance', label: 'finance', icon: BadgeDollarSign },
      { to: '/payroll', label: 'payroll', icon: Users },
      { to: '/expenses', label: 'expenses', icon: Receipt },
      { to: '/advances', label: 'advances', icon: Banknote },
      { to: '/bonuses', label: 'bonuses', icon: Award },
      { to: '/trace', label: 'trace', icon: QrCode },
      { to: '/reports', label: 'reports', icon: BarChart3 },
    ],
  },
  {
    label: 'navVisits',
    items: [
      { to: '/leads', label: 'leads', icon: MapPin },
      { to: '/calendar', label: 'calendar', icon: CalendarDays },
    ],
  },
  {
    label: 'navAdmin',
    items: [
      { to: '/workers', label: 'workers', icon: Users },
      { to: '/permissions', label: 'permissions', icon: Shield },
      { to: '/audit', label: 'audit', icon: ScrollText },
      { to: '/settings', label: 'settings', icon: Settings },
    ],
  },
]

export function Sidebar({ open, onNavigate }: { open: boolean; onNavigate: () => void }) {
  const { state, currentUser, capability, language } = useApp()
  const lang = language
  const openAlerts = state.alerts.filter((a) => !a.resolved).length

  return (
    <aside className={`sidebar${open ? ' open' : ''}`}>
      <div className="brand">
        <Mark />
        <div className="brand-text">
          <strong>Corevia-Factory</strong>
          <span>Operations</span>
        </div>
      </div>

      <nav>
        {groups.map((group) => {
          const items = group.items.filter((item) => canOpen(state.settings, currentUser?.role, item.to))
          if (!items.length) return null
          return (
          <div key={group.label}>
            <div className="nav-section-label">{translate(lang, group.label)}</div>
            {items.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                end={'end' in item ? item.end : false}
                className={({ isActive }) => `nav-link${isActive ? ' active' : ''}`}
                onClick={onNavigate}
              >
                <item.icon size={18} />
                <span>{translate(lang, item.label)}</span>
                {item.to === '/supplies' && state.supplyRequests.filter((request) => request.status === 'pending').length > 0 && (
                  <span className="soon" style={{ color: '#9ec5ff' }}>
                    {state.supplyRequests.filter((request) => request.status === 'pending').length}
                  </span>
                )}
                {item.to === '/expenses' && state.expenses.filter((expense) => expense.status === 'pending').length > 0 && ['admin', 'supervisor'].includes(capability) && (
                  <span className="soon" style={{ color: '#9ec5ff' }}>
                    {state.expenses.filter((expense) => expense.status === 'pending').length}
                  </span>
                )}
                {item.to === '/advances' && ['admin', 'supervisor'].includes(capability) && state.advances.some((advance) => advance.status === 'pending') && (
                  <span className="soon" style={{ color: '#9ec5ff' }}>
                    {state.advances.filter((advance) => advance.status === 'pending').length}
                  </span>
                )}
                {item.to === '/alerts' && openAlerts > 0 && (
                  <span className="soon" style={{ color: '#9ec5ff' }}>
                    {openAlerts}
                  </span>
                )}
              </NavLink>
            ))}
          </div>
          )
        })}
      </nav>
    </aside>
  )
}

