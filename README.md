# Corevia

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

Admin login: `admin@corevia.energy` / `admin123`

## Client preview pack

Open these in Chrome (presentation: press `F` for fullscreen; document: Ctrl+P → Save as PDF):

- `docs/Corevia-Phase1-Presentation.html` — slides for the meeting
- `docs/Corevia-Phase1-Client-Document.html` — what’s done, Phase 2 bridge, full sequence diagrams
- `docs/Corevia-Meeting-Guide.html` — demo script, talking points, Q&A

## Stack

React · TypeScript · Vite · React Router · Recharts · localStorage persistence
