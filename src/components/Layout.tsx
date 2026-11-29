import { Outlet, useLocation } from 'react-router-dom'
import { LogOut, RefreshCw } from 'lucide-react'
import { Sidebar } from './Sidebar'
import { useApp } from '../store/AppContext'
import { initials, roleLabel } from '../lib/utils'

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
  '/workers': {
    title: 'Workers',
    subtitle: 'Teams, departments, and linked login accounts',
  },
  '/users': {
    title: 'Users & roles',
    subtitle: 'Access control for Phase 1 permissions',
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
    subtitle: 'Company defaults and Phase 1 preferences',
  },
}

export function Layout() {
  const { currentUser, logout, resetDemo } = useApp()
  const location = useLocation()
  const meta = titles[location.pathname] ?? {
    title: 'WattOps Next',
    subtitle: 'Phase 1',
  }

  return (
    <div className="app-shell">
      <Sidebar />
      <div className="main">
        <header className="topbar">
          <div>
            <h1>{meta.title}</h1>
            <p>{meta.subtitle}</p>
          </div>
          <div className="topbar-actions">
            <button className="btn btn-ghost btn-sm" onClick={resetDemo} title="Reset demo data">
              <RefreshCw size={15} /> Reset demo
            </button>
            {currentUser && (
              <div className="user-chip">
                <div className="avatar" style={{ background: currentUser.avatarColor }}>
                  {initials(currentUser.name)}
                </div>
                <div>
                  <div style={{ fontWeight: 700, fontSize: '0.85rem' }}>{currentUser.name}</div>
                  <div className="muted" style={{ fontSize: '0.72rem' }}>
                    {roleLabel(currentUser.role)}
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
