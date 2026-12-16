import { useState } from 'react'
import { Outlet, useLocation } from 'react-router-dom'
import { LogOut, Menu } from 'lucide-react'
import { Sidebar } from './Sidebar'
import { useApp } from '../store/AppContext'
import { initials } from '../lib/utils'
import { roleName } from '../lib/permissions'

const titles: Record<string, { title: string; subtitle: string }> = {
  '/': {
    title: 'Operations dashboard',
    subtitle: 'Tasks, stock health, and activity at a glance',
  },
  '/inventory': {
    title: 'Inventory',
    subtitle: 'Item master, balances, and auditable stock movements',
  },
  '/tasks': {
    title: 'Task management',
    subtitle: 'Assign, track, and complete production & general work',
  },
  '/supplies': {
    title: 'Missing supplies',
    subtitle: 'Approve a missing item and assign it. It becomes that person’s task.',
  },
  '/workers': {
    title: 'Workers',
    subtitle: 'One record for login, role, team, and monthly salary',
  },
  '/permissions': {
    title: 'Permissions',
    subtitle: 'Choose which screens each role can open',
  },
  '/alerts': {
    title: 'Alerts',
    subtitle: 'Low stock, overdue, and blocked work signals',
  },
  '/audit': {
    title: 'Audit log',
    subtitle: 'Who changed what, and when',
  },
  '/settings': {
    title: 'Settings',
    subtitle: 'Company defaults',
  },
  '/recipes': {
    title: 'BOM & recipes',
    subtitle: 'Parts list for one finished unit, reused by tasks and fixed tasks',
  },
  '/production': {
    title: 'Production orders',
    subtitle: 'Plan a quantity, see the full material need, then release a task',
  },
  '/reservations': {
    title: 'Material reservations',
    subtitle: 'What open recipe tasks are holding against current stock',
  },
  '/quality': {
    title: 'QC & rework',
    subtitle: 'Pass or send a task back',
  },
  '/purchasing': {
    title: 'Purchasing',
    subtitle: 'Buy the materials that open recipes are short of',
  },
  '/sales': {
    title: 'Sales & quotations',
    subtitle: 'Sell a recipe or a stock item, then plan the production that fulfills it',
  },
  '/finance': {
    title: 'Finance & receivables',
    subtitle: 'Invoices created when a quote is delivered, and the payments against them',
  },
  '/payroll': {
    title: 'Attendance & payroll',
    subtitle: 'Monthly salary, attendance, and approved task bonuses and penalties',
  },
  '/trace': {
    title: 'Serial traceability',
    subtitle: 'One code per finished unit, after the order is done and QC has passed',
  },
  '/reports': {
    title: 'Reporting',
    subtitle: 'Stock, tasks, production, purchasing, and unpaid invoices together',
  },
  '/leads': {
    title: 'Leads',
    subtitle: 'Battery changes and service visits, with the address and appointment',
  },
  '/calendar': {
    title: 'Calendar',
    subtitle: 'When the team is on site',
  },
}

export function Layout() {
  const { state, currentUser, language, setLanguage, logout } = useApp()
  const location = useLocation()
  const [menu, setMenu] = useState(false)
  const meta = titles[location.pathname] ?? {
    title: 'Corevia Energy',
    subtitle: 'Operations',
  }

  return (
    <div className="app-shell">
      {menu && <button type="button" className="nav-backdrop" aria-label="Close menu" onClick={() => setMenu(false)} />}
      <Sidebar open={menu} onNavigate={() => setMenu(false)} />
      <div className="main">
        <header className="topbar">
          <button type="button" className="btn btn-ghost btn-sm menu-btn" onClick={() => setMenu(true)} aria-label="Open menu">
            <Menu size={18} />
          </button>
          <div style={{ flex: 1, minWidth: 0 }}>
            <h1>{meta.title}</h1>
            <p>{meta.subtitle}</p>
          </div>
          <div className="topbar-actions">
            <select
              className="select"
              aria-label="Language"
              value={language}
              onChange={(e) => setLanguage(e.target.value as 'en' | 'ar')}
            >
              <option value="en">English</option>
              <option value="ar">العربية</option>
            </select>
            {currentUser && (
              <div className="user-chip">
                <div className="avatar" style={{ background: currentUser.avatarColor }}>
                  {initials(currentUser.name)}
                </div>
                <div>
                  <div style={{ fontWeight: 700, fontSize: '0.85rem' }}>{currentUser.name}</div>
                  <div className="muted" style={{ fontSize: '0.72rem' }}>
                    {roleName(state.customRoles, currentUser.role)}
                  </div>
                </div>
                <button className="btn btn-ghost btn-sm" onClick={logout}>
                  <LogOut size={15} />
                </button>
              </div>
            )}
          </div>
        </header>
        <main className="content">
          <Outlet />
        </main>
      </div>
    </div>
  )
}
