import { useState } from 'react'
import { Outlet, useLocation } from 'react-router-dom'
import { LogOut, Menu } from 'lucide-react'
import { Sidebar } from './Sidebar'
import { useApp } from '../store/AppContext'
import { initials } from '../lib/utils'
import { roleName } from '../lib/permissions'

const titles: Record<string, { en: { title: string; subtitle: string }; ar: { title: string; subtitle: string } }> = {
  '/': {
    en: { title: 'Operations dashboard', subtitle: 'Tasks, stock health, and activity at a glance' },
    ar: { title: 'لوحة التشغيل', subtitle: 'المهام والمخزون والحركة في نظرة واحدة' },
  },
  '/inventory': {
    en: { title: 'Inventory', subtitle: 'Item master, balances, and auditable stock movements' },
    ar: { title: 'المخزون', subtitle: 'الأصناف والأرصدة وحركات المخزون' },
  },
  '/tasks': {
    en: { title: 'Task management', subtitle: 'Assign, track, and complete production & general work' },
    ar: { title: 'إدارة المهام', subtitle: 'عيّن المهام وتابعها وأنجزها' },
  },
  '/todo': {
    en: { title: 'My to-do list', subtitle: 'Your own notes. Tick each one when it is done' },
    ar: { title: 'قائمتي', subtitle: 'ملاحظاتك الخاصة. علّم كل واحدة عند إنجازها' },
  },
  '/supplies': {
    en: { title: 'Missing supplies', subtitle: 'Approve a missing item and assign it. It becomes that person’s task.' },
    ar: { title: 'الخامات الناقصة', subtitle: 'وافق على الخامة الناقصة وعيّنها. تصبح مهمة لذلك الشخص.' },
  },
  '/workers': {
    en: { title: 'Workers', subtitle: 'One record for login, role, team, and monthly salary' },
    ar: { title: 'العمال', subtitle: 'سجل واحد للدخول والدور والفريق والراتب الشهري' },
  },
  '/permissions': {
    en: { title: 'Permissions', subtitle: 'Choose which screens each role can open' },
    ar: { title: 'الصلاحيات', subtitle: 'اختر الشاشات التي يفتحها كل دور' },
  },
  '/alerts': {
    en: { title: 'Alerts', subtitle: 'Low stock, overdue, and blocked work signals' },
    ar: { title: 'التنبيهات', subtitle: 'نقص المخزون والتأخير والعمل المتوقف' },
  },
  '/audit': {
    en: { title: 'Audit log', subtitle: 'Who changed what, and when' },
    ar: { title: 'سجل التدقيق', subtitle: 'من غيّر ماذا، ومتى' },
  },
  '/settings': {
    en: { title: 'Settings', subtitle: 'Company defaults' },
    ar: { title: 'الإعدادات', subtitle: 'إعدادات الشركة' },
  },
  '/recipes': {
    en: { title: 'BOM & recipes', subtitle: 'Parts list for one finished unit, reused by tasks and fixed tasks' },
    ar: { title: 'الوصفات وقوائم المواد', subtitle: 'قائمة أجزاء الوحدة الجاهزة، تستخدمها المهام والمهام الثابتة' },
  },
  '/production': {
    en: { title: 'Production orders', subtitle: 'Plan a quantity, see the full material need, then release a task' },
    ar: { title: 'أوامر الإنتاج', subtitle: 'حدد الكمية، راجع المواد، ثم أطلق المهمة' },
  },
  '/reservations': {
    en: { title: 'Material reservations', subtitle: 'What open recipe tasks are holding against current stock' },
    ar: { title: 'حجز المواد', subtitle: 'ما تحجزه المهام المفتوحة من المخزون الحالي' },
  },
  '/quality': {
    en: { title: 'QC & rework', subtitle: 'Pass or send a task back' },
    ar: { title: 'الجودة وإعادة العمل', subtitle: 'اقبل المهمة أو أعدها' },
  },
  '/purchasing': {
    en: { title: 'Purchasing', subtitle: 'Buy the materials that open recipes are short of' },
    ar: { title: 'المشتريات', subtitle: 'اشترِ المواد التي تنقص الوصفات المفتوحة' },
  },
  '/sales': {
    en: { title: 'Sales & quotations', subtitle: 'Sell a recipe or a stock item, then plan the production that fulfills it' },
    ar: { title: 'المبيعات وعروض الأسعار', subtitle: 'بِع وصفة أو صنفاً، ثم خطط الإنتاج الذي ينفّذها' },
  },
  '/finance': {
    en: { title: 'Finance & receivables', subtitle: 'Invoices created when a quote is delivered, and the payments against them' },
    ar: { title: 'المالية والمستحقات', subtitle: 'الفواتير بعد تسليم العرض، والمدفوعات عليها' },
  },
  '/payroll': {
    en: { title: 'Payroll', subtitle: 'Monthly salary, advances, expenses, and approved task bonuses and penalties' },
    ar: { title: 'الرواتب', subtitle: 'الراتب الشهري والسلف والمصروفات والمكافآت والخصومات المقبولة' },
  },
  '/expenses': {
    en: { title: 'Expenses', subtitle: 'Money workers paid for the factory. Approve, reject, or pay it back at any time' },
    ar: { title: 'المصروفات', subtitle: 'ما دفعه العمال للمصنع. وافق أو ارفض أو ردّه في أي وقت' },
  },
  '/trace': {
    en: { title: 'Serial traceability', subtitle: 'One code per finished unit, after the order is done and QC has passed' },
    ar: { title: 'التتبع بالأرقام التسلسلية', subtitle: 'رمز لكل وحدة جاهزة بعد إنجاز الأمر ونجاح الجودة' },
  },
  '/reports': {
    en: { title: 'Reporting', subtitle: 'Stock, tasks, production, purchasing, and unpaid invoices together' },
    ar: { title: 'التقارير', subtitle: 'المخزون والمهام والإنتاج والمشتريات والفواتير غير المدفوعة' },
  },
  '/leads': {
    en: { title: 'Leads', subtitle: 'Battery changes and service visits, with the address and appointment' },
    ar: { title: 'العملاء', subtitle: 'تغيير البطاريات وزيارات الخدمة، مع العنوان والموعد' },
  },
  '/calendar': {
    en: { title: 'Calendar', subtitle: 'When the team is on site' },
    ar: { title: 'التقويم', subtitle: 'مواعيد وجود الفريق في الموقع' },
  },
}

export function Layout() {
  const { state, currentUser, language, setLanguage, logout } = useApp()
  const location = useLocation()
  const [menu, setMenu] = useState(false)
  const page = titles[location.pathname]
  const meta = page?.[language] ?? page?.en ?? {
    title: 'Corevia-Factory',
    subtitle: language === 'ar' ? 'التشغيل' : 'Operations',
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
                    {roleName(state.customRoles, currentUser.role, language)}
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
