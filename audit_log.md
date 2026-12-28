# Project Audit Log — SA Requirement & Workload Management System

> **Project**: Web application to manage 500+ requirements/year for the System Analyst (SA) team  
> **Workspace**: `c:\Users\mike1\Documents\20261227_workload_v2`  
> **Started**: 2026-12-27 13:18 (+07:00)

---

## 1. Initial Analysis & Implementation Plan

### Requirements Reviewed (`task.md` & `mock_data/`)
- **Core Goal**: Manage 500++ requirements/year for the System Analyst (SA) team using SQLite modeled directly after `mock_data/*.sql`.
- **Database Schema (`mock_data/01_create_tables.sql`)**:
  - `M_EMPLOYEE`: 32 employees across roles (`SA`, `supSA`, `viceSA`, `mgr`, `programer`, `supProgramer`, `viceProgramer`, `user`), teams (`Team A`, `Team B`, `SA`, `Management`, `Business`, `PGM`), and account ID prefixes (`ITA-*`, `ITS-*`, `USR-*`).
  - `T_REQUIREMENT`: Requirements with `req_no` (`AR-YY-NNNN`), `created_by`, `assigned_sa`, `create_date`, `due_date`, `detail`, `software` (`EXCEL`, `AX4.0`, `D365`, `OTHERS`), `software_other`.
  - `T_ACTIVITY`: Granular tasks per requirement with `task`, `status` (`WAITING`, `IN_PROGRESS`, `PENDING_REVIEW`, `DONE`, `ON_HOLD`, `CANCELLED`), `responsible_emp_code`, `resp_role`, `amt` (e.g. `2 ชม.`, `1 วัน`), `start_date`/`start_time`, `due_date`/`due_time`, `act_date`/`act_time`, `approve_by_emp_code`.
  - Additional supporting table: `M_TASK_TEMPLATE` to persist the editable common task template used for auto-generating activities when a new requirement is created.
- **Key Features Planned**:
  1. **Overview Page**: KPI cards (Total Requirements, Backlog, In Progress, Done, Overdue/At-Risk, Team Utilization), status & software breakdowns, SA team workload distribution chart, upcoming deadlines, and quick dataset scaling controls (Base `mock_data`, Realistic Demo ~45 reqs, or 520-req Annual Stress Test).
  2. **Requirements & Auto-Generated Tasks (Sup.SA)**: Full requirement directory with search/filtering/pagination (optimized for 500+ rows), Create Requirement modal with auto-generated `AR-YY-NNNN` code, automatic generation of tasks from the common template, and full inline editing/adding/deleting of tasks on any requirement detail drawer/page + editable template settings.
  3. **Manual & Auto-Assign SA**: Support leaving requirements in backlog, manual assignment with live SA workload preview, or one-click Auto-Assign using earliest-available-capacity balancing. Assigning an SA automatically updates `SA`-role tasks on that requirement.
  4. **SA Tasks On-Hand ("My Tasks")**: Role/SA selector so any SA (e.g., Po `ITA-01`, Korn `ITA-02`, Fluk `ITA-05`) can view their active tasks on-hand, filter by status/priority, and update task status (`WAITING` → `IN_PROGRESS` → `PENDING_REVIEW` → `DONE` / `ON_HOLD`) with automatic `act_date`/`act_time` logging.
  5. **Draft Assign & Predictive Forecasting Page**: Interactive simulation workspace that takes all unassigned backlog requirements (plus optional what-if future requirements) and simulates auto-assignment across available SAs until the backlog is cleared. Supports tuning strategy (Balanced Load, Earliest Due Date, Team Affinity), SA daily hours, SA availability toggles, and what-if extra volume. Displays predicted backlog-clear date, total working days, on-time vs. at-risk/late counts, backlog burndown chart, per-SA timeline/swimlane, and a one-click **Commit Draft to Live DB** action.
  6. **SQLite Persistence**: Built-in Node 24 `node:sqlite` (`DatabaseSync`) storing data in `data/workload.db`, seeded directly from the `mock_data` schema and records.

### Planned Architecture
- **Backend (`server/`)**: Node.js + Express + TypeScript (`tsx`), `node:sqlite` database layer, deterministic effort parser (`ชม.`/`วัน` -> hours), auto-assign & discrete-event forecasting engine, REST API.
- **Frontend (`client/` -> built to `dist/client`)**: React 18 + Vite + TypeScript + Tailwind CSS + Lucide Icons + Recharts.
- **Single-Command Run**: `npm run dev` for development, `npm run build` + `npm start` for production.

---

## 2. Execution Log

- **[13:19]** Inspected workspace, read `task.md` and all 4 SQL files in `mock_data/`. Verified Node `v24.23.0`, npm `11.21.3`, Python `3.12.10`.
- **[13:20]** Verified built-in `node:sqlite` (`DatabaseSync`) works in Node v24.23.0 without native C++ build dependencies.
- **[13:20]** Created project configuration files: `package.json`, `tsconfig.json`, `tsconfig.server.json`, `vite.config.ts`, `tailwind.config.js`, `postcss.config.js`, `index.html`. Installing npm packages...
- **[13:21]** Completed `npm install` (283 packages, 0 vulnerabilities).
- **[13:22]** Created SQLite database schema (`server/db.ts`) faithfully matching `mock_data/01_create_tables.sql` (`M_EMPLOYEE`, `T_REQUIREMENT`, `T_ACTIVITY`, plus `M_TASK_TEMPLATE` for editable common templates).
- **[13:22]** Created effort/calendar utilities (`server/utils.ts`) and database seeder (`server/seed.ts`) supporting `base` (exact 4 reqs & 19 activities from `mock_data`), `demo` (48 reqs), and `annual500` (520 reqs/year stress test).
- **[13:23]** Created SA workload calculator, auto-assign balancer, and discrete-event Draft Assign forecasting engine (`server/engine.ts`), plus full Express REST API (`server/index.ts`).
- **[13:26]** Built complete React + TypeScript + Tailwind frontend:
  - `src/components/StatusBadge.tsx`, `src/components/CreateRequirementModal.tsx`, `src/components/RequirementDrawer.tsx`
  - `src/pages/OverviewPage.tsx` (KPIs, SA workload chart, status & software mix, capacity table, deadlines, monthly intake trend)
  - `src/pages/RequirementsPage.tsx` (Search/filter/pagination for 500+ rows, manual & 1-click auto-assign, task management drawer)
  - `src/pages/SaTasksPage.tsx` (SA tasks on-hand per member with 1-click Start / Review / Done / Hold status transitions)
  - `src/pages/DraftAssignPage.tsx` (Interactive scenario mocking, what-if future intake up to +500 reqs, SA availability toggles, burndown chart, SA swimlane timeline, inline SA overrides, and 1-click Commit to Live DB)
  - `src/pages/TemplatePage.tsx` (Editable common task template for Sup.SA)
  - `src/App.tsx` (Navigation, persona switcher, SQLite dataset scaler: Base 4 / Demo 48 / 520-yr)
- **[13:27]** Fixed minor TypeScript strict typing annotation in `server/index.ts` (`/api/requirements` filter mapping).
- **[13:27]** Verified `npm run typecheck` and `npm run build` (`vite build` + `tsc -p tsconfig.server.json`) — passed with 0 errors.
- **[13:28]** Changed default API/server port from `3001` to `3005` (`server/index.ts` & `vite.config.ts`) after detecting port `3001` was already in use on the host machine. Rebuilt server and started production server on `http://localhost:3005`.
- **[13:29]** Executed automated end-to-end verification against `http://localhost:3005`:
  - `GET /` & `GET /api/health` — OK (serving built React SPA).
  - `GET /api/overview` — OK (48 demo requirements, 8 active SAs, KPIs & workloads).
  - `POST /api/requirements` with `auto_assign: true` & `generate_tasks: true` — OK (created `AR-26-0049`, auto-assigned to `EMP-009`, auto-generated 11 workflow tasks).
  - `PATCH /api/activities/:id` (`status: 'DONE'`) — OK (auto-populated `act_date: '2026-12-27'`).
  - `POST /api/draft-assign/simulate` with `+100` what-if reqs — OK (simulated 116 reqs, 3,944 SA hours, predicted clear date `2027-04-05`, 41.4 reqs/mo throughput).
  - `POST /api/seed` (`annual500`) + Overview + Draft Simulation — OK (520 requirements, 5,728 activities processed in **209ms**).
  - Reset database back to clean `demo` dataset (32 employees, 48 requirements, 536 activities).

---

## 3. Summary of Created Files

- **Database & Server (`server/`)**:
  - `server/db.ts` — SQLite (`node:sqlite`) initialization & schema matching `mock_data/01_create_tables.sql` (`M_EMPLOYEE`, `T_REQUIREMENT`, `T_ACTIVITY`, `M_TASK_TEMPLATE`).
  - `server/seed.ts` — Seeder implementing exact `mock_data` records plus `demo` (48 reqs) and `annual500` (520 reqs) modes.
  - `server/utils.ts` — Thai/English effort parser (`ชม.`/`วัน` → hours) and working-day calendar calculator.
  - `server/engine.ts` — SA workload calculator, auto-assign load balancer, and Draft Assign discrete-event forecasting engine.
  - `server/index.ts` — Express REST API & production static frontend server (`http://localhost:3005`).
- **Frontend (`src/`)**:
  - `src/App.tsx`, `src/api.ts`, `src/types.ts`, `src/index.css`, `src/main.tsx`
  - `src/components/StatusBadge.tsx`, `src/components/CreateRequirementModal.tsx`, `src/components/RequirementDrawer.tsx`
  - `src/pages/OverviewPage.tsx`, `src/pages/RequirementsPage.tsx`, `src/pages/SaTasksPage.tsx`, `src/pages/DraftAssignPage.tsx`, `src/pages/TemplatePage.tsx`
- **Database File**: `data/workload.db` (SQLite)

---

## 4. How to Run

- **Production (currently running)**: `npm start` → open `http://localhost:3005`
- **Development (hot reload)**: `npm run dev` → open `http://localhost:5173` (proxies `/api` to `:3005`)
- **Rebuild**: `npm run build`
- **[14:35]** Appended 100 additional mock requirements (`AR-26-0049` .. `AR-26-0148`: 30 Done, 25 In Progress, 45 Unassigned Backlog) with auto-generated tasks into `data/workload.db`. Total now: **148 requirements** and **1,636 activities**.
- **[14:36]** Started `ngrok` public tunnel forwarding to `http://localhost:3005` → `https://59b9-27-130-55-222.ngrok-free.app` (inspector at `http://127.0.0.1:4041`).
- **[14:38]** Added blank page `p1` (`src/pages/P1Page.tsx`) and wired it into sidebar navigation in `src/App.tsx`.
- **[14:39]** Updated layout in `src/App.tsx` so the sidebar (`nav`) and main page body (`main`) scroll independently (`lg:h-screen lg:overflow-hidden` + separate `overflow-y-auto` containers).
- **[14:43]** Added `GET /api/p1-summary` endpoint (`server/index.ts`) and 3 summary cards to `p1` (`src/pages/P1Page.tsx`): All Requirements count, Total Tasks across all requirements, and Total Time (Start → Done) with completed avg days/req and total task effort hours.
- **[14:47]** Added second row of cards to `p1` (`src/pages/P1Page.tsx` & `/api/p1-summary`) showing the same 3 metrics balanced equally across all active SAs (`activeSaCount`).
- **[14:51]** Updated `p1` (`/api/p1-summary` & `src/pages/P1Page.tsx`) to exclude completed (`DONE`) requirements from all Row 1 and Row 2 metrics.
- **[14:55]** Added `avgEffortHoursPerReq` / `avgEffortWorkdaysPerReq` (`avg sum effort / req`) to the Task cards on `p1` (`server/index.ts`, `src/pages/P1Page.tsx`).
- **[14:58]** Added interactive Gantt-style **Timeline View** (`src/components/TaskTimeline.tsx`) with `List | Timeline` toggle to the **SA Tasks On-Hand** page (`src/pages/SaTasksPage.tsx`), supporting SA/Requirement swimlanes, zoom levels, weekend shading, Today line, overlap stacking, and click-to-open Requirement Drawer.
- **[15:12]** Added **30-Day Team KPI Watch** indicator (`computeReqKpi` in `server/utils.ts` & `<KpiIndicator />` in `src/components/StatusBadge.tsx`) across Overview (KPI Watch banner + urgent watch list), Requirements (30d KPI Watch column with progress bar + KPI filter), and SA Tasks On-Hand (KPI countdown badge on every task).
- **[15:18]** Updated 30-day KPI calculation (`computeReqKpiFromActivities` in `server/utils.ts`) to match the team's exact rule: clock starts when SA actually starts `Collect Req.` (status != `WAITING` or has `act_date`), stops when SA sends the 1st `User Test`, and shows `Not Started (30d)` while `Collect Req.` hasn't started yet.
- **[15:20]** Capped the Requirements page table to **10 rows per page** (`limit: 10`) with compact row padding (`py-2`) so the full list fits on screen without vertical scrolling (`src/pages/RequirementsPage.tsx`).
- **[15:23]** Added `whitespace-nowrap` to `Req No.` and `Due Date` (and table headers/badges) in `src/pages/RequirementsPage.tsx` so they always stay on a single line without wrapping.
- **[15:27]** Added **DB Trace** page (`src/pages/DbTracePage.tsx`) and read-only SQLite inspection endpoints (`GET /api/db/tables`, `GET /api/db/table/:name`, `POST /api/db/query` in `server/index.ts`) with raw table browser, live search, preset trace queries, read-only SQL runner, and CSV export.
- **[15:28]** Updated Software column in `src/pages/RequirementsPage.tsx` to display `OTHERS` only (without concatenating `software_other`; `software_other` remains available on hover tooltip).
- **[15:39]** Enhanced **Draft Assign & Forecast** (`server/engine.ts` & `src/pages/DraftAssignPage.tsx`) to explicitly include all **On-Hand / In-Progress requirements** alongside Backlog requirements, walking through **all remaining tasks** of each requirement (with expandable per-task schedule breakdown, `All | On-Hand | Backlog` filter, and total open task counts in KPIs & burndown).
- **[15:56]** Added monthly **Requirements Due Date by Month** stacked bar chart (Assigned vs. Backlog, excluding Done reqs) to `p1` (`server/index.ts` & `src/pages/P1Page.tsx`).
- **[16:01]** Generated new 200-requirement mock dataset in `data/workload.db` (`2,208` activities):
  - `AR-26-0001..0080` (80 reqs from 2026) + `AR-27-0001..0120` (120 reqs from 2027).
  - Due date ratio: **29% with due date** (58 reqs) / **71% without due date** (142 reqs).
  - Random due dates distributed across **Q1–Q2 2027** (`2027-01` through `2027-06`).
- **[16:03]** Added `mock200` seed mode (`server/seed.ts`, `POST /api/seed`) and the **200 (Q1-Q2)** button in the sidebar SQLite Mock Dataset switcher (`src/App.tsx`).
- **[16:08]** Updated `mock200` seeder (`server/seed.ts`) and live `PATCH /api/activities/:activityId` (`server/index.ts`): when SA starts `Collect Req.` on a requirement with no `due_date`, automatically assigns `due_date = collect_start_date + 30 days`.
- **[16:17]** Updated `T_ACTIVITY` generation in `mock200` (`server/seed.ts`) so all `act_date` values are strictly `<= 2026-12-27` (today), with future tasks remaining `IN_PROGRESS` / `WAITING` (`act_date = NULL`).
- **[16:19]** Added total due requirement count labels on top of each bar in the **Requirements Due Date by Month** chart on `p1` (`src/pages/P1Page.tsx`).
- **[16:26]** Added **Clear** filter/search button (plus inline `×` inside the search input) to the Requirements page toolbar (`src/pages/RequirementsPage.tsx`).
- **[16:28]** Fixed `kpi=BREACHED` (`Missed KPI Only`) and `kpi=AT_RISK` filters in `GET /api/requirements` (`server/index.ts`) to include both `BREACHED` (open & past 30d) and `MISSED` (1st User Test sent after >30d, such as `AR-26-0001`).
- **[16:31]** Polished filter `<select>` dropdowns in `src/pages/RequirementsPage.tsx` with `appearance-none`, `pl-3 pr-8`, and custom Lucide `ChevronDown` positioned at `right-2.5` for clean spacing from the button edge.
- **[16:36]** Updated **SA tasks** page (`src/App.tsx`, `src/pages/SaTasksPage.tsx`, `src/components/TaskTimeline.tsx`): renamed nav item to `"SA tasks"`, defaulted view to `timeline`, auto-scrolled horizontal timeline to `today - 5 days`, and fixed sticky column/header z-index (`z-20`/`z-30`/`z-40` vs task bars `z-[1]`) so task bars slide cleanly underneath the requirement name column.
- **[16:39]** Added **Timeframe selector** (`Today (Hourly)`, `7 Days`, `14 Days`, `30 Days`, `All Range`) and an **Hourly Day Plan Timeline** (with day navigation, date picker, adjustable working-hours window `08:00–17:00` / `08:00–18:00` / `07:00–20:00`, and live current-time line) to `src/components/TaskTimeline.tsx` on the **SA tasks** page.
- **[16:44]** Lifted timeline filter state (`timeframe`, `focusDate`, `hourWindow`, `dayWidth`) into `src/pages/SaTasksPage.tsx` and kept `<TaskTimeline />` mounted during SA switching so selecting another SA member preserves the user's exact latest timeline view settings.
- **[16:47]** Updated **All Team Tasks** multi-day timeline (`src/components/TaskTimeline.tsx`) to render compact per-day count badges (`XR` reqs / `YT` tasks) per SA member instead of stacking individual task bars, with intensity/overdue color coding, hover breakdown, and click-to-drill-down into that SA.
- **[16:49]** Applied compact per-hour req & task count summary cells (`X req` / `Y tasks`) to the **Today (Hourly)** timeline when **All Team Tasks** is selected (`src/components/TaskTimeline.tsx`).
- **[16:51]** Restricted **All Team Tasks** on **SA tasks** (`sa_team_only=true` in `server/index.ts` & `src/pages/SaTasksPage.tsx`) to show only `SA` members in `Team A` and `Team B` (excluding `supSA`, `mgr`, `viceSA`, `programer`, `supProgramer`, `viceProgramer`).
- **[16:54]** Separated each requirement row in the SA Timeline (`src/components/TaskTimeline.tsx`, `src/pages/SaTasksPage.tsx`, `server/index.ts`) into two clear horizontal bands: **SA Response** (top, solid status colors) vs. **Other Role Response** (`supSA`, `programer`, `viceProgramer`, `mgr` — bottom, dashed slate bars) so Sup.SA/SA can see exact handoff windows where the SA is free to work on other requirements in parallel.
- **[16:55]** Changed default selection on **SA tasks** (`src/pages/SaTasksPage.tsx`) to **All Team Tasks** (`'ALL'`).
- **[17:04]** Updated working hours across the entire system (`server/utils.ts`, `server/seed.ts`, `server/index.ts`, `src/pages/DraftAssignPage.tsx`, `src/pages/OverviewPage.tsx`, `src/components/TaskTimeline.tsx`):
  - **1st half**: `08:00 – 12:00` (`4h`)
  - **Break**: `12:00 – 13:00` (`1h`, skipped automatically in task end-time calculation & highlighted on hourly timeline)
  - **2nd half**: `13:00 – 18:00` (`5h`)
  - **Standard workday**: `9h/day` (`DEFAULT_WORK_HOURS_PER_DAY = 9`).
- **[17:06]** Updated hourly timeline column headers in `src/components/TaskTimeline.tsx` from point-in-time (`08:00`) to duration slots (`08:01-09:00`, `09:01-10:00`, ..., `17:01-18:00`).
- **[17:11]** Excluded **12:01–13:00 Break**, **Weekends (Sat/Sun)**, and **Thailand Public Holidays (2026–2027)** from all working-time counts, bar rendering (bars split cleanly across Break & weekends/holidays), and backend scheduling (`server/utils.ts`, `src/components/TaskTimeline.tsx`).
- **[17:15]** Simplified timeline Timeframe selector in `src/components/TaskTimeline.tsx` & `src/pages/SaTasksPage.tsx` to 2 options: **Daily (hourly)** and **Monthly**.
- **[17:18]** Fixed the vertical viewport of the SA Timeline (`src/components/TaskTimeline.tsx`) to display exactly **5 rows** at a time (dynamically calculated from the top 5 rows + sticky header), with remaining rows accessible via internal vertical scrolling.
- **[17:21]** Compacted the **Select SA Member** bar on **SA tasks** (`src/pages/SaTasksPage.tsx`) by ~50% height (single-row compact pills, tighter padding, and inline header).
- **[17:22]** Grouped the **Select SA Member** filter bar on **SA tasks** (`src/pages/SaTasksPage.tsx`) into **Team A** (`Po`, `Korn`, `Ying`, `May`) and **Team B** (`Fluk`, `Vew`, `Phao`, `XXX`) with color-coded team badges and divider.
- **[17:27]** Removed status filter pills from **SA tasks** (`src/pages/SaTasksPage.tsx`) and added `assigned_only=true` (`server/index.ts`) so it always shows all tasks from requirements already assigned to an SA.
- **[17:31]** Added `status` column to `T_REQUIREMENT` (`CHECK (status IN ('open', 'assigned', 'in-progress', 'done', 'cancel'))`) with live SQLite migration & backfill (`server/db.ts`), automatic status sync (`server/index.ts`), seeder support (`server/seed.ts`), and UI filter/editor (`src/pages/RequirementsPage.tsx`, `src/components/RequirementDrawer.tsx`, `src/components/StatusBadge.tsx`).
- **[17:34]** Filtered **SA tasks** (`active_req_only=true` in `server/index.ts` & `src/pages/SaTasksPage.tsx`) to exclude requirements with `T_REQUIREMENT.status IN ('cancel', 'open', 'done')` (keeping only `assigned` and `in-progress` requirements).
- **[17:40]** Replaced `[SA] [Others]` tags in the sticky left Requirement column of `src/components/TaskTimeline.tsx` with the **30-Day KPI Remaining indicator** and **Task Progress** (`done/total` + progress bar).
- **[17:42]** Replaced native `title` tooltips on timeline task bars & summary cells in `src/components/TaskTimeline.tsx` with a custom **1-second delayed hover detail popover** (`1000ms` timer, rich structured detail card, viewport-clamped).
- **[17:43]** Adjusted timeline hover detail popover delay in `src/components/TaskTimeline.tsx` from `1000ms` to `500ms` (`0.5s`).
- **[17:49]** Updated `User Confirm Analy` and `User Test` in `DEFAULT_TASK_TEMPLATES` and `AR_26_0001_ACTIVITIES` (`server/seed.ts`) so `resp_role = 'user'` and `responsible_emp_code` is the requester user (`USR-*`) instead of `SA`. Re-seeded `mock200`.
- **[17:56]** Fixed vertical stretch gap on single-lane timeline rows (`src/components/TaskTimeline.tsx`) by replacing fixed `height` with `minHeight` + `self-stretch` on the right grid track so the yellow Break column and grid lines run continuously across every row.
- **[18:01]** Switched the **Due Date** column in the Workflow Tasks drawer (`src/components/RequirementDrawer.tsx`) to **Start Date**, and updated `PATCH /api/activities/:activityId` (`server/index.ts`) to automatically recalculate `due_date` from `start_date` + task effort when `start_date` is edited.
- **[18:07]** Updated timeline plotting (`projectTaskFromStartAndEffort` in `src/components/TaskTimeline.tsx`) to project every task strictly from `(start_date + start_time) + effort (amt)` across working hours (`08:00–12:00`, `13:00–18:00`, skipping `12:00–13:00` break, weekends, and holidays), and aligned `POST /api/requirements/:id/activities` (`server/index.ts`) to auto-compute `due_date`/`due_time` from `start_date + effort`.
- **[18:09]** Expanded the Workflow Tasks drawer (`src/components/RequirementDrawer.tsx`, `max-w-6xl`) to display and allow inline editing of **all 13 columns of `T_ACTIVITY`**: `activity_id`, `task`, `status`, `responsible_emp_code`, `resp_role`, `amt`, `start_date`, `start_time`, `due_date`, `due_time`, `act_date`, `act_time`, and `approve_by_emp_code` (with sticky `ID` & `Task` columns).
- **[18:12]** Created shared `<SelectDropdown />` component (`src/components/SelectDropdown.tsx`) matching the polished Requirements filter design (`appearance-none`, clean right padding, Lucide `ChevronDown` icon) and applied it to every dropdown across `App.tsx`, `RequirementsPage.tsx`, `TaskTimeline.tsx`, `DraftAssignPage.tsx`, `CreateRequirementModal.tsx`, `RequirementDrawer.tsx`, and `TemplatePage.tsx`.
- **[18:16]** Expanded all column widths in the Workflow Tasks drawer (`src/components/RequirementDrawer.tsx`) using `w-max min-w-full` and full-text `min-w` widths so no dropdown (`Status`, `Responsible`, `Resp. Role`, `Approve By`) or input text is truncated.
- **[18:19]** Added **SA Free Time / Day** (sum of no-workload hours per day out of `9h/day`, or team-wide free hours in **All Team** view) directly in the Monthly timeline header (`src/components/TaskTimeline.tsx`).
- **[18:22]** Made day & free-hours header cells in the Monthly timeline (`src/components/TaskTimeline.tsx`) clickable to jump directly into **Daily (hourly)** view filtered to that exact date.
- **[18:26]** Updated **SA Free Time / Day** header strip in `src/components/TaskTimeline.tsx` to display free hours only for dates `>= today` (past dates show `—`).
- **[18:36]** Updated **All Team** timeline (`src/components/TaskTimeline.tsx`): expanded all 8 SA members in the table (no 5-row vertical cap in All Team view, sorted `ITA-01`..`ITA-08`) and replaced `XR / YT` cells with per-SA **Free Time** (`Xh`) cells for every working day/hour `>= today` (hover shows exact free/busy hours & reqs).
- **[2026-12-28 07:27]** Created `.gitignore` covering `node_modules/`, `dist/`, local SQLite database files (`data/*.db*`), `.env*`, logs, and OS/editor files.
- **[2026-12-28 07:41]** Created comprehensive `README.md` documenting architecture, database schema, working hours/holidays, 30-day KPI rules, timeline projection, Draft Assign forecasting, pages guide, and setup instructions, and pushed to GitHub.
