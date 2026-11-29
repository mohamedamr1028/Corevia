# WattOps Next

Manufacturing ERP — Phase 1 for WattWorks lithium battery assembly.

## Phase 1 (live)

- Login with role-based access (Admin, Supervisor, Storekeeper, Worker, Viewer)
- Inventory item master, stock receive/issue/return/adjustment, balances, low-stock alerts, auditable timeline
- Task management (production / inventory / general) with board + list, comments, history
- Workers with team/department and optional linked login
- Users & roles, alerts center, audit log, settings
- Sidebar roadmap: Phase 2 Manufacturing and Phase 3 Full ERP shown greyed out

## Run

```bash
npm install
npm run dev
```

Demo login: `admin@wattworks.com` / `admin123`

## Stack

React · TypeScript · Vite · React Router · Recharts · localStorage persistence
