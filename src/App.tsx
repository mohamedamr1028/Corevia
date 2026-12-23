import { BrowserRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom'
import { AppProvider, useApp } from './store/AppContext'
import { Layout } from './components/Layout'
import { Login } from './pages/Login'
import { Dashboard } from './pages/Dashboard'
import { Inventory } from './pages/Inventory'
import { Tasks } from './pages/Tasks'
import { Supplies } from './pages/Supplies'
import { Workers } from './pages/Workers'
import { Alerts } from './pages/Alerts'
import { Audit } from './pages/Audit'
import { Settings } from './pages/Settings'
import { Recipes } from './pages/Recipes'
import { Production } from './pages/Production'
import { Reservations } from './pages/Reservations'
import { Quality } from './pages/Quality'
import { Purchasing } from './pages/Purchasing'
import { Sales } from './pages/Sales'
import { Finance } from './pages/Finance'
import { Payroll } from './pages/Payroll'
import { Expenses } from './pages/Expenses'
import { Advances } from './pages/Advances'
import { Bonuses } from './pages/Bonuses'
import { Todo } from './pages/Todo'
import { Trace } from './pages/Trace'
import { Reports } from './pages/Reports'
import { Leads } from './pages/Leads'
import { CalendarPage } from './pages/CalendarPage'
import { Permissions } from './pages/Permissions'
import { canOpen, pathsFor } from './lib/permissions'
import type { ReactNode } from 'react'

function Protected({ children }: { children: ReactNode }) {
  const { currentUser, state } = useApp()
  const location = useLocation()
  if (!currentUser) return <Navigate to="/login" replace />
  const path = location.pathname === '/' ? '/' : location.pathname.replace(/\/$/, '')
  if (!canOpen(state.settings, currentUser.role, path)) {
    const next = pathsFor(state.settings, currentUser.role)[0] ?? '/'
    return <Navigate to={next} replace />
  }
  return children
}

function AppRoutes() {
  return (
    <Routes>
      <Route path="/login" element={<Login />} />
      <Route
        path="/"
        element={
          <Protected>
            <Layout />
          </Protected>
        }
      >
        <Route index element={<Dashboard />} />
        <Route path="inventory" element={<Inventory />} />
        <Route path="tasks" element={<Tasks />} />
        <Route path="supplies" element={<Supplies />} />
        <Route path="workers" element={<Workers />} />
        <Route path="users" element={<Navigate to="/workers" replace />} />
        <Route path="permissions" element={<Permissions />} />
        <Route path="alerts" element={<Alerts />} />
        <Route path="audit" element={<Audit />} />
        <Route path="settings" element={<Settings />} />
        <Route path="recipes" element={<Recipes />} />
        <Route path="production" element={<Production />} />
        <Route path="reservations" element={<Reservations />} />
        <Route path="quality" element={<Quality />} />
        <Route path="purchasing" element={<Purchasing />} />
        <Route path="sales" element={<Sales />} />
        <Route path="finance" element={<Finance />} />
        <Route path="payroll" element={<Payroll />} />
        <Route path="expenses" element={<Expenses />} />
        <Route path="advances" element={<Advances />} />
        <Route path="bonuses" element={<Bonuses />} />
        <Route path="todo" element={<Todo />} />
        <Route path="trace" element={<Trace />} />
        <Route path="reports" element={<Reports />} />
        <Route path="leads" element={<Leads />} />
        <Route path="calendar" element={<CalendarPage />} />
      </Route>
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  )
}

export default function App() {
  return (
    <AppProvider>
      <BrowserRouter>
        <AppRoutes />
      </BrowserRouter>
    </AppProvider>
  )
}
