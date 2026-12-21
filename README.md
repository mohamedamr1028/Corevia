# Corevia-Factory

Manufacturing ERP — Phase 1 for WattWorks lithium battery assembly.

## Phase 1 (live)

- Login with role-based access (Admin, Supervisor, Storekeeper, Worker, Viewer)
- Inventory item master, stock receive/issue/return/adjustment, balances, low-stock alerts, auditable timeline
- Task management (production / inventory / general) with board + list, comments, history
- Workers with team/department and optional linked login
- Users & roles, alerts center, audit log, settings
- Expenses: workers log what they paid and the CEO gets a WhatsApp message; the admin approves, rejects, or pays it any time, and unpaid decided ones are collected in payroll
- Sidebar roadmap: Phase 2 Manufacturing and Phase 3 Full ERP shown greyed out

- Salary advances: a worker asks, the CEO gets a WhatsApp message (number set under Settings), and the admin approves or rejects. Approved ones are deducted in payroll
- Missing supplies: workers add what is missing or needed, with or without blocking a task. The CEO gets a WhatsApp message and the admin approves or rejects

- Bonuses and penalties: the admin can give either one without a task, with a reason. It is counted in payroll

- Supervisors can approve or reject waiting advances, expenses and supply requests, except their own

## Run

```bash
npm install
npm run dev
```

Admin login: `admin@corevia.energy` / `admin123`

## Client preview pack

Open these in Chrome (presentation: press `F` for fullscreen; document: Ctrl+P → Save as PDF):

- `docs/Corevia-Phase1-Presentation.html` — slides for the meeting
- `docs/Corevia-Phase1-Client-Document.html` — what’s done, Phase 2 bridge, full sequence diagrams
- `docs/Corevia-Meeting-Guide.html` — demo script, talking points, Q&A

## Stack

React · TypeScript · Vite · React Router · Recharts · localStorage persistence

## Sign-in and data privacy

- Sign-in happens on the server. It hands out a signed token that lasts 7 days, and every data request needs it.
- Each person only receives what they may see. A worker gets their own salary, advances, expenses, payroll lines and task bonuses. Nobody receives passwords. Passwords are stored hashed.
- The server also checks what a browser sends back. A worker cannot approve their own expense, change salaries, settings or roles, or overwrite hidden records.
- On Railway nothing extra is needed. The signing secret is created once and kept in the database next to the data. To choose your own, set the `SESSION_SECRET` variable.
- Change the default admin password after the first deploy.

## WhatsApp task messages

When an admin assigns a task, or reassigns it, every worker involved gets an Arabic WhatsApp message. It has the task, the deadline, their own bonus and penalty only, who the manager is, and a request to set the task to "In progress" on the website. Nobody has to reply. Workers need a phone number on the Workers screen. Turn it on or off under Settings.

Messages go out through the sender in `notifier/` (or Corevia-Bot, which accepts the same request). They are saved first and retried for up to 24 hours while the sender is offline. Set these on this Railway service:

- `WHATSAPP_NOTIFY_URL` — the bot's address plus `/api/notify`
- `WHATSAPP_NOTIFY_KEY` — a long random secret, the same value as `NOTIFY_API_KEY` on the bot
- `PUBLIC_URL` — optional, this app's address, added to the message as a link
