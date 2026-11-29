import { NavLink } from 'react-router-dom'
import {
  LayoutDashboard,
  Package,
  ListTodo,
  Users,
  UserCog,
  Bell,
  ScrollText,
  Settings,
  Factory,
  ShoppingCart,
  BadgeDollarSign,
  ClipboardCheck,
  QrCode,
  BarChart3,
  Zap,
} from 'lucide-react'
import { useApp } from '../store/AppContext'

const phase1 = [
  { to: '/', label: 'Dashboard', icon: LayoutDashboard, end: true },
  { to: '/inventory', label: 'Inventory', icon: Package },
  { to: '/tasks', label: 'Tasks', icon: ListTodo },
  { to: '/workers', label: 'Workers', icon: Users },
  { to: '/users', label: 'Users & Roles', icon: UserCog },
  { to: '/alerts', label: 'Alerts', icon: Bell },
  { to: '/audit', label: 'Audit Log', icon: ScrollText },
  { to: '/settings', label: 'Settings', icon: Settings },
]

const phase2 = [
  { label: 'BOM & Recipes', icon: Factory },
  { label: 'Production Orders', icon: ClipboardCheck },
  { label: 'Material Reservations', icon: Package },
  { label: 'QC & Rework', icon: ClipboardCheck },
  { label: 'Purchasing', icon: ShoppingCart },
]

const phase3 = [
  { label: 'Sales & Quotations', icon: BadgeDollarSign },
  { label: 'Finance & Receivables', icon: BadgeDollarSign },
  { label: 'Attendance & Payroll', icon: Users },
  { label: 'Serial / QR Traceability', icon: QrCode },
  { label: 'Advanced Reporting', icon: BarChart3 },
]

export function Sidebar() {
  const { state } = useApp()
  const openAlerts = state.alerts.filter((a) => !a.resolved).length

  return (
    <aside className="sidebar">
      <div className="brand">
        <div className="brand-mark">
          <Zap size={22} />
        </div>
        <div className="brand-text">
          <strong>WattOps Next</strong>
          <span>Manufacturing ERP · Phase 1</span>
        </div>
      </div>

      <nav>
        <div className="nav-section-label">Phase 1 · Live</div>
        {phase1.map((item) => (
          <NavLink
            key={item.to}
            to={item.to}
            end={item.end}
            className={({ isActive }) => `nav-link${isActive ? ' active' : ''}`}
          >
            <item.icon size={18} />
            <span>{item.label}</span>
            {item.to === '/alerts' && openAlerts > 0 && (
              <span className="soon" style={{ color: '#c4f04d' }}>
                {openAlerts}
              </span>
            )}
          </NavLink>
        ))}

        <div className="nav-section-label">Phase 2 · Manufacturing</div>
        {phase2.map((item) => (
          <div key={item.label} className="nav-link disabled" title="Coming in Phase 2">
            <item.icon size={18} />
            <span>{item.label}</span>
            <span className="soon">Soon</span>
          </div>
        ))}

        <div className="nav-section-label">Phase 3 · Full ERP</div>
        {phase3.map((item) => (
          <div key={item.label} className="nav-link disabled" title="Coming in Phase 3">
            <item.icon size={18} />
            <span>{item.label}</span>
            <span className="soon">Soon</span>
          </div>
        ))}
      </nav>
    </aside>
  )
}
