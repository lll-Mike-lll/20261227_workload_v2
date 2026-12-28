# SA Workload & Requirement Management System

A full-stack web application built to manage **500+ requirements/year** for a System Analyst (SA) team, featuring automated workflow task generation, manual/auto SA assignment, interactive SA workload timelines, 30-day KPI tracking, predictive backlog-clearing forecasts, and a built-in SQLite database inspector.

---

## Architecture & Tech Stack

- **Frontend (`src/`)**: React 18, TypeScript, Vite, Tailwind CSS, Lucide Icons, Recharts.
- **Backend (`server/`)**: Node.js (v24+), Express, TypeScript, built-in `node:sqlite` (`DatabaseSync`, zero native compilation).
- **Database (`data/workload.db`)**: Local SQLite database (WAL mode, foreign keys enforced) modeled directly after `mock_data/*.sql`.
- **Single-Port Production Build**: Express serves both the `/api/*` REST API and the compiled frontend (`dist/client`) on `http://localhost:3005`.

---

## How the Program Works

### 1. Database Schema (`server/db.ts`)
- **`M_EMPLOYEE`**: 32 staff records across roles (`SA`, `supSA`, `viceSA`, `mgr`, `programer`, `supProgramer`, `viceProgramer`, `user`) and teams (`Team A`, `Team B`, `SA`, `Management`, `Business`, `PGM`), with account ID prefixes (`ITA-*`, `ITS-*`, `USR-*`).
- **`T_REQUIREMENT`**: Stores each requirement (`AR-YY-NNNN`), requester (`created_by`), `assigned_sa`, `create_date`, `due_date`, `detail`, `software` (`D365`, `EXCEL`, `AX4.0`, `OTHERS` + `software_other`), and `status` enum (`open`, `assigned`, `in-progress`, `done`, `cancel`).
- **`T_ACTIVITY`**: Stores workflow tasks per requirement (`activity_id`, `req_id`, `task`, `status`, `responsible_emp_code`, `resp_role`, `amt`, `start_date`, `start_time`, `due_date`, `due_time`, `act_date`, `act_time`, `approve_by_emp_code`).
- **`M_TASK_TEMPLATE`**: Editable common 11-step workflow template (`Collect Req.` → `Upgrade Program`) used to auto-generate tasks whenever a new requirement is created.

### 2. Working Hours, Effort & Holiday Calendar (`server/utils.ts`)
- **Working Schedule**:
  - **1st Half**: `08:00 – 12:00` (`4h`)
  - **Break**: `12:00 – 13:00` (`1h`, excluded from all working-time counts & split visually on the hourly timeline)
  - **2nd Half**: `13:00 – 18:00` (`5h`)
  - **Standard Workday**: **`9 hours / day`** (`1 วัน = 9h`, `22 workdays / month`).
- **Non-Working Days**: Weekends (`Sat/Sun`) and Thailand Public Holidays (`2026–2027`) are excluded from working-day scheduling, forecasting, and free-time calculations.
- **Task Effort Parser (`amt`)**: Supports Thai and English units (`2 ชม.` → `2h`, `1 วัน` → `9h`, `30 นาที` → `0.5h`).

### 3. 30-Day Team KPI Calculation (`computeReqKpiFromActivities`)
- **Clock Start**: Begins when the SA actually starts **`Collect Req.`** (`status` transitions from `WAITING` or `act_date` is recorded). Requirements whose `Collect Req.` hasn't started show `Not Started (30d)`.
- **Auto Due Date**: When an SA starts `Collect Req.` on a requirement with no `due_date`, `T_REQUIREMENT.due_date` is automatically set to `collect_start_date + 30 days`.
- **Clock Stop**: Stops when the SA sends the **1st `User Test`** (earliest `User Test` activity started/sent).
- **Indicators**: Color-coded live countdown (`>12d` On Track, `6–12d` Warning, `≤5d` Critical, `<0d` Missed KPI) displayed on Overview, Requirements, and SA Tasks.

### 4. SA Assignment & Workflow Task Generation
- When Sup.SA creates a requirement, all active steps from `M_TASK_TEMPLATE` are auto-generated into `T_ACTIVITY` (where `Collect Req.`, `Analyze Req.`, and `SA Test` are owned by `SA`; `User Confirm Analy` and `User Test` are owned by `user`; review/coding/upgrade steps are owned by `supSA`/`programer`/`viceProgramer`/`mgr`).
- **Assignment Modes**: Leave in backlog (`open`), manually select an SA (with live remaining hours & free date), or click **Auto-Assign** to pick the active SA with the lowest remaining workload. Changing `assigned_sa` automatically updates all open `SA`-role tasks and syncs `T_REQUIREMENT.status`.

### 5. Timeline Projection Engine (`src/components/TaskTimeline.tsx`)
- Every task is projected strictly from **`(start_date + start_time) + effort (amt)`**, automatically carrying hours across the `12:00–13:00` break, weekends, and public holidays.
- **Two Views**:
  - **All Team**: Expands all 8 SA members (`Team A` & `Team B`) showing each member's **Free Time (`Xh`)** per working day/hour (`date >= today`) plus total **Team Free Time / Day** in the header.
  - **Individual SA**: Groups by requirement (`status NOT IN ('cancel','open','done')`) with 30-day KPI & task progress on the left, separating **SA Response** tasks (top solid band) from **Other Role (SA Free)** tasks (bottom dashed band).
- **Timeframes**: **Monthly** (click any date header to jump directly to that day's hourly plan) and **Daily (hourly)** (`08:01-09:00` .. `17:01-18:00`). Hover any bar or cell for `0.5s` for full details; click to open the Requirement Drawer.

### 6. Draft Assign & Predictive Capacity Forecasting (`server/engine.ts`)
- Simulates assigning all **On-Hand / In-Progress** requirements + **Unassigned Backlog** + optional **What-If Future Intake** (`+0` to `+500 reqs`) across available SAs through every remaining task until the queue is cleared.
- Advances each SA's availability strictly by SA-role hours (so SAs are scheduled onto new requirements during Other-role handoff windows).
- Outputs **Predicted Clear Date**, total working days, SLA health (`On Time` / `At Risk` / `Late`), annualized capacity, Backlog Burndown chart, per-SA Swimlane timeline, expandable per-task schedules, manual SA overrides, and a 1-click **Commit** to write the plan into SQLite.

---

## Pages Overview

| Page | Purpose |
| :--- | :--- |
| **Overview** | Executive KPIs, 30-Day KPI Watch banner & urgent watch list, SA workload chart, status/software mix, SA capacity table, and monthly intake trend. |
| **Requirements** | Paginated directory (10 rows/page) with search, Status/Software/30d KPI/SA filters, Clear button, manual/auto SA assignment, Create Requirement modal, and full `T_ACTIVITY` inline editing drawer. |
| **SA tasks** | Team A / Team B SA selector, **Timeline** (`Monthly` & `Daily (hourly)`) with SA Free Time header, and **List** view with 1-click status updates. |
| **Draft Assign & Forecast** | What-if auto-assignment sandbox, capacity burndown chart, SA swimlane timeline, expandable task schedule, and 1-click Commit to live DB. |
| **Task Template** | Customize, reorder, add, or remove steps in `M_TASK_TEMPLATE`. |
| **p1** | Open-requirement summary cards (Team Totals + Balanced per Active SA, excluding done/cancelled reqs) + Requirements Due Date by Month chart. |
| **DB Trace** | Direct read-only SQLite raw table browser (`M_EMPLOYEE`, `T_REQUIREMENT`, `T_ACTIVITY`, `M_TASK_TEMPLATE`), preset trace queries, custom `SELECT` runner, and CSV export. |

---

## Getting Started

### Prerequisites
- **Node.js v24+** (uses built-in `node:sqlite`)

### Install & Run
```bash
# 1. Install dependencies
npm install

# 2. Build frontend & backend
npm run build

# 3. Start production server (http://localhost:3005)
npm start
```

For hot-reload development (Vite on `:5173` proxying `/api` to Express on `:3005`):
```bash
npm run dev
```

### Built-in SQLite Mock Datasets (Sidebar Switcher)
Switch datasets anytime from the bottom of the sidebar (`POST /api/seed`):
- **`Base (4)`**: Exact 4 requirements & 19 activities from `mock_data/*.sql`.
- **`Demo (48)`**: 48 realistic requirements with backlog.
- **`200 (Q1-Q2)`**: 200 requirements (`AR-26-0001..0080` + `AR-27-0001..0120`), 30/70 due-date ratio in Q1–Q2, auto `collect_start + 30d` due dates, realistic `act_date <= 2026-12-27`.
- **`520/yr`**: Full-year 520-requirement / 5,700+ activity scale test.
