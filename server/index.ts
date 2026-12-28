import cors from 'cors';
import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { getDb } from './db';
import { getSaWorkloads, pickBestSaForAutoAssign, simulateDraftAssign } from './engine';
import { SeedMode, generateTasksForRequirement, seedDatabase } from './seed';
import {
  DEFAULT_WORK_HOURS_PER_DAY,
  KpiActivitySample,
  addWorkingDays,
  computeReqKpiFromActivities,
  formatDateISO,
  nowTimeISO,
  parseAmtToHours,
  parseDateISO,
  todayISO,
} from './utils';

const app = express();
const PORT = Number(process.env.PORT) || 3005;

app.use(cors());
app.use(express.json({ limit: '5mb' }));

// Initialize SQLite database & seed default demo dataset if empty
const db = getDb();
seedDatabase(db, 'demo', false);

// Helper: compute next req_no AR-YY-NNNN
function getNextReqNo(): string {
  const yearShort = String(new Date().getFullYear()).slice(-2);
  const prefix = `AR-${yearShort}-`;
  const row = db
    .prepare(`SELECT req_no FROM T_REQUIREMENT WHERE req_no LIKE ? ORDER BY req_no DESC LIMIT 1`)
    .get(`${prefix}%`) as { req_no: string } | undefined;

  if (!row) return `${prefix}0001`;
  const lastSeq = parseInt(row.req_no.slice(-4), 10) || 0;
  return `${prefix}${String(lastSeq + 1).padStart(4, '0')}`;
}

// Helper: update SA-role tasks when requirement's assigned_sa changes
function syncRequirementSaTasks(reqId: number, assignedSa: string | null): void {
  const fallbackSa = 'EMP-002';
  const targetSa = assignedSa || fallbackSa;
  db.prepare(
    `UPDATE T_ACTIVITY
     SET responsible_emp_code = ?
     WHERE req_id = ? AND resp_role = 'SA' AND status NOT IN ('DONE', 'CANCELLED')`
  ).run(targetSa, reqId);

  if (assignedSa) {
    const saEmp = db.prepare('SELECT team FROM M_EMPLOYEE WHERE emp_code = ?').get(assignedSa) as
      | { team: string | null }
      | undefined;
    const supSa = saEmp?.team === 'Team B' ? 'EMP-015' : 'EMP-002';
    db.prepare(
      `UPDATE T_ACTIVITY
       SET responsible_emp_code = ?, approve_by_emp_code = ?
       WHERE req_id = ? AND resp_role = 'supSA' AND status NOT IN ('DONE', 'CANCELLED')`
    ).run(supSa, supSa, reqId);
  }
}

const VALID_REQ_STATUSES = new Set(['open', 'assigned', 'in-progress', 'done', 'cancel']);

// Helper: keep T_REQUIREMENT.status in sync with assigned_sa & tasks (unless explicitly 'cancel')
function syncRequirementStatus(reqId: number): void {
  const row = db.prepare('SELECT assigned_sa, status FROM T_REQUIREMENT WHERE req_id = ?').get(reqId) as
    | { assigned_sa: string | null; status: string }
    | undefined;
  if (!row || row.status === 'cancel') return;

  const agg = db
    .prepare(
      `SELECT
        COUNT(*) as total,
        SUM(CASE WHEN status = 'DONE' THEN 1 ELSE 0 END) as done,
        SUM(CASE WHEN status IN ('IN_PROGRESS', 'PENDING_REVIEW', 'DONE') THEN 1 ELSE 0 END) as started
       FROM T_ACTIVITY WHERE req_id = ?`
    )
    .get(reqId) as { total: number; done: number; started: number };

  let nextStatus = 'open';
  if (agg.total > 0 && agg.done === agg.total) nextStatus = 'done';
  else if (!row.assigned_sa) nextStatus = 'open';
  else if (agg.started > 0) nextStatus = 'in-progress';
  else nextStatus = 'assigned';

  if (nextStatus !== row.status) {
    db.prepare('UPDATE T_REQUIREMENT SET status = ? WHERE req_id = ?').run(nextStatus, reqId);
  }
}

// Helper: group minimal activity fields by req_id for accurate 30-day KPI calculation
function getActivitiesByReqId(): Map<number, KpiActivitySample[]> {
  const rows = db
    .prepare('SELECT activity_id, req_id, task, status, start_date, act_date FROM T_ACTIVITY ORDER BY activity_id ASC')
    .all() as unknown as Array<KpiActivitySample & { req_id: number }>;
  const map = new Map<number, KpiActivitySample[]>();
  for (const r of rows) {
    const list = map.get(r.req_id);
    if (list) list.push(r);
    else map.set(r.req_id, [r]);
  }
  return map;
}

// ---------- P1 SUMMARY (EXCLUDING DONE REQUIREMENTS) ----------
app.get('/api/p1-summary', (_req, res) => {
  // Fetch all requirements with task completion counts so we can exclude fully DONE or CANCELLED requirements
  const reqRows = db
    .prepare(
      `SELECT
        r.req_id,
        r.assigned_sa,
        r.due_date,
        r.status,
        substr(r.create_date, 1, 10) as create_day,
        COUNT(a.activity_id) as task_count,
        SUM(CASE WHEN a.status = 'DONE' THEN 1 ELSE 0 END) as done_count,
        MIN(a.start_date) as min_start,
        MAX(COALESCE(a.act_date, a.due_date)) as max_end
       FROM T_REQUIREMENT r
       LEFT JOIN T_ACTIVITY a ON a.req_id = r.req_id
       GROUP BY r.req_id`
    )
    .all() as Array<{
    req_id: number;
    assigned_sa: string | null;
    due_date: string | null;
    status: string;
    create_day: string;
    task_count: number;
    done_count: number;
    min_start: string | null;
    max_end: string | null;
  }>;

  // Exclude done and cancelled requirements
  const openReqs = reqRows.filter((r) => r.status !== 'done' && r.status !== 'cancel');
  const excludedDoneReqs = reqRows.length - openReqs.length;
  const openReqIds = new Set(openReqs.map((r) => r.req_id));

  const unassignedReqs = openReqs.filter((r) => !r.assigned_sa).length;
  const assignedOpenReqs = openReqs.length - unassignedReqs;

  const allActivities = db.prepare('SELECT req_id, amt, status FROM T_ACTIVITY').all() as Array<{
    req_id: number;
    amt: string | null;
    status: string;
  }>;

  let totalTasks = 0;
  let doneTasks = 0;
  let remainingTasks = 0;
  let totalEffortHours = 0;
  let remainingEffortHours = 0;

  for (const row of allActivities) {
    if (!openReqIds.has(row.req_id)) continue;
    totalTasks++;
    const h = parseAmtToHours(row.amt);
    totalEffortHours += h;
    if (row.status === 'DONE') {
      doneTasks++;
    } else if (row.status !== 'CANCELLED') {
      remainingTasks++;
      remainingEffortHours += h;
    }
  }

  let openReqsSpanCalendarDays = 0;
  let openReqsSpanWorkdays = 0;

  for (const r of openReqs) {
    const startIso = r.min_start || r.create_day;
    const endIso = r.max_end || startIso;
    if (startIso && endIso && endIso >= startIso) {
      const calDays = Math.max(
        1,
        Math.round((parseDateISO(endIso).getTime() - parseDateISO(startIso).getTime()) / (1000 * 60 * 60 * 24))
      );
      const workDays = Math.max(1, Math.round((calDays * 5) / 7));
      openReqsSpanCalendarDays += calDays;
      openReqsSpanWorkdays += workDays;
    }
  }

  const dueMonthMap = new Map<string, { month: string; total: number; assigned: number; backlog: number }>();
  for (const r of openReqs) {
    const key = r.due_date ? r.due_date.slice(0, 7) : 'No Due Date';
    const entry = dueMonthMap.get(key) || { month: key, total: 0, assigned: 0, backlog: 0 };
    entry.total++;
    if (r.assigned_sa) entry.assigned++;
    else entry.backlog++;
    dueMonthMap.set(key, entry);
  }
  const dueDateByMonth = Array.from(dueMonthMap.values()).sort((a, b) => {
    if (a.month === 'No Due Date') return 1;
    if (b.month === 'No Due Date') return -1;
    return a.month.localeCompare(b.month);
  });

  const activeSaCount = (
    db.prepare("SELECT COUNT(*) as c FROM M_EMPLOYEE WHERE role = 'SA' AND is_active = 1").get() as { c: number }
  ).c;
  const divisor = Math.max(1, activeSaCount);

  res.json({
    activeSaCount,
    totalRequirements: openReqs.length,
    assignedOpenReqs,
    unassignedReqs,
    excludedDoneReqs,
    totalTasks,
    doneTasks,
    remainingTasks,
    avgTasksPerReq: openReqs.length > 0 ? Math.round((totalTasks / openReqs.length) * 10) / 10 : 0,
    dueDateByMonth,
    timeMetrics: {
      totalEffortHours: Math.round(totalEffortHours * 10) / 10,
      totalEffortWorkdays: Math.round((totalEffortHours / DEFAULT_WORK_HOURS_PER_DAY) * 10) / 10,
      avgEffortHoursPerReq: openReqs.length > 0 ? Math.round((totalEffortHours / openReqs.length) * 10) / 10 : 0,
      avgEffortWorkdaysPerReq:
        openReqs.length > 0
          ? Math.round((totalEffortHours / DEFAULT_WORK_HOURS_PER_DAY / openReqs.length) * 10) / 10
          : 0,
      remainingEffortHours: Math.round(remainingEffortHours * 10) / 10,
      remainingEffortWorkdays: Math.round((remainingEffortHours / DEFAULT_WORK_HOURS_PER_DAY) * 10) / 10,
      avgRemainingEffortHoursPerReq:
        openReqs.length > 0 ? Math.round((remainingEffortHours / openReqs.length) * 10) / 10 : 0,
      allReqsSpanCalendarDays: openReqsSpanCalendarDays,
      allReqsSpanWorkdays: openReqsSpanWorkdays,
      avgDaysPerReq: openReqs.length > 0 ? Math.round((openReqsSpanCalendarDays / openReqs.length) * 10) / 10 : 0,
    },
    perActiveSa: {
      requirementsPerSa: Math.round((openReqs.length / divisor) * 10) / 10,
      assignedPerSa: Math.round((assignedOpenReqs / divisor) * 10) / 10,
      unassignedPerSa: Math.round((unassignedReqs / divisor) * 10) / 10,
      tasksPerSa: Math.round((totalTasks / divisor) * 10) / 10,
      doneTasksPerSa: Math.round((doneTasks / divisor) * 10) / 10,
      remainingTasksPerSa: Math.round((remainingTasks / divisor) * 10) / 10,
      spanCalendarDaysPerSa: Math.round((openReqsSpanCalendarDays / divisor) * 10) / 10,
      effortHoursPerSa: Math.round((totalEffortHours / divisor) * 10) / 10,
      remainingEffortHoursPerSa: Math.round((remainingEffortHours / divisor) * 10) / 10,
      remainingWorkdaysPerSa: Math.round((remainingEffortHours / DEFAULT_WORK_HOURS_PER_DAY / divisor) * 10) / 10,
      remainingMonthsPerSa: Math.round((remainingEffortHours / DEFAULT_WORK_HOURS_PER_DAY / 22 / divisor) * 10) / 10,
    },
  });
});

// ---------- HEALTH ----------
app.get('/api/health', (_req, res) => {
  res.json({ status: 'ok', time: new Date().toISOString() });
});

// ---------- EMPLOYEES ----------
app.get('/api/employees', (req, res) => {
  const role = typeof req.query.role === 'string' ? req.query.role : null;
  const rows = role
    ? db
        .prepare('SELECT * FROM M_EMPLOYEE WHERE role = ? AND is_active = 1 ORDER BY emp_code ASC')
        .all(role)
    : db.prepare('SELECT * FROM M_EMPLOYEE WHERE is_active = 1 ORDER BY role, emp_code ASC').all();
  res.json(rows);
});

app.get('/api/sa-workloads', (_req, res) => {
  res.json(getSaWorkloads(db));
});

// ---------- OVERVIEW ----------
app.get('/api/overview', (_req, res) => {
  const today = todayISO();

  const reqSummaries = db
    .prepare(
      `SELECT
        r.req_id, r.req_no, r.assigned_sa, r.create_date, r.due_date, r.detail, r.software, r.software_other,
        sa.full_name as assigned_sa_name, sa.account_id as assigned_sa_account,
        COUNT(a.activity_id) as total_tasks,
        SUM(CASE WHEN a.status = 'DONE' THEN 1 ELSE 0 END) as done_tasks,
        SUM(CASE WHEN a.status = 'IN_PROGRESS' THEN 1 ELSE 0 END) as in_progress_tasks,
        SUM(CASE WHEN a.status = 'PENDING_REVIEW' THEN 1 ELSE 0 END) as review_tasks,
        SUM(CASE WHEN a.status = 'ON_HOLD' THEN 1 ELSE 0 END) as hold_tasks,
        MAX(a.act_date) as max_act_date
       FROM T_REQUIREMENT r
       LEFT JOIN M_EMPLOYEE sa ON sa.emp_code = r.assigned_sa
       LEFT JOIN T_ACTIVITY a ON a.req_id = r.req_id
       GROUP BY r.req_id`
    )
    .all() as Array<{
    req_id: number;
    req_no: string;
    assigned_sa: string | null;
    create_date: string;
    due_date: string | null;
    detail: string;
    software: string;
    software_other: string | null;
    assigned_sa_name: string | null;
    assigned_sa_account: string | null;
    total_tasks: number;
    done_tasks: number;
    in_progress_tasks: number;
    review_tasks: number;
    hold_tasks: number;
    max_act_date: string | null;
  }>;

  let totalReqs = reqSummaries.length;
  let unassignedCount = 0;
  let doneCount = 0;
  let inProgressCount = 0;
  let waitingAssignedCount = 0;
  let overdueCount = 0;
  let kpiBreachedCount = 0;
  let kpiCriticalCount = 0;
  let kpiWarningCount = 0;
  let kpiOnTrackCount = 0;
  let kpiNotStartedCount = 0;
  let kpiStoppedTotal = 0;
  let kpiStoppedMetCount = 0;

  const activitiesByReq = getActivitiesByReqId();
  const softwareCounts: Record<string, number> = { D365: 0, EXCEL: 0, 'AX4.0': 0, OTHERS: 0 };
  const monthlyMap = new Map<string, { month: string; created: number; done: number }>();

  const upcomingDeadlines: Array<{
    req_id: number;
    req_no: string;
    detail: string;
    software: string;
    due_date: string;
    assigned_sa_name: string | null;
    progress_pct: number;
    is_overdue: boolean;
    kpi_days_remaining: number;
    kpi_days_elapsed: number;
    kpi_deadline: string | null;
    kpi_start_date: string | null;
    kpi_status: string;
  }> = [];

  for (const r of reqSummaries) {
    softwareCounts[r.software] = (softwareCounts[r.software] || 0) + 1;

    const isDone = r.total_tasks > 0 && r.done_tasks === r.total_tasks;
    const isUnassigned = !r.assigned_sa;
    const kpi = computeReqKpiFromActivities(activitiesByReq.get(r.req_id) || [], isDone, today);

    if (kpi.kpi_status === 'MET' || kpi.kpi_status === 'MISSED') {
      kpiStoppedTotal++;
      if (kpi.kpi_status === 'MET') kpiStoppedMetCount++;
    } else if (kpi.kpi_status === 'NOT_STARTED') {
      kpiNotStartedCount++;
    } else if (kpi.kpi_status === 'BREACHED') {
      kpiBreachedCount++;
    } else if (kpi.kpi_status === 'CRITICAL') {
      kpiCriticalCount++;
    } else if (kpi.kpi_status === 'WARNING') {
      kpiWarningCount++;
    } else {
      kpiOnTrackCount++;
    }

    if (isDone) {
      doneCount++;
    } else if (isUnassigned) {
      unassignedCount++;
    } else if (r.in_progress_tasks > 0 || r.review_tasks > 0 || r.done_tasks > 0) {
      inProgressCount++;
    } else {
      waitingAssignedCount++;
    }

    const isOverdue = !isDone && !!r.due_date && r.due_date < today;
    if (isOverdue) overdueCount++;

    const monthKey = (r.create_date || today).slice(0, 7);
    const mEntry = monthlyMap.get(monthKey) || { month: monthKey, created: 0, done: 0 };
    mEntry.created++;
    if (isDone) mEntry.done++;
    monthlyMap.set(monthKey, mEntry);

    // Watch list focuses on requirements whose 30d KPI clock is actively ticking
    if (['BREACHED', 'CRITICAL', 'WARNING', 'ON_TRACK'].includes(kpi.kpi_status)) {
      upcomingDeadlines.push({
        req_id: r.req_id,
        req_no: r.req_no,
        detail: r.detail,
        software: r.software,
        due_date: r.due_date || kpi.kpi_deadline || '',
        assigned_sa_name: r.assigned_sa_name,
        progress_pct: r.total_tasks > 0 ? Math.round((r.done_tasks / r.total_tasks) * 100) : 0,
        is_overdue: isOverdue,
        kpi_days_remaining: kpi.kpi_days_remaining,
        kpi_days_elapsed: kpi.kpi_days_elapsed,
        kpi_deadline: kpi.kpi_deadline,
        kpi_start_date: kpi.kpi_start_date,
        kpi_status: kpi.kpi_status,
      });
    }
  }

  // Sort watch list by fewest KPI days remaining first (most urgent before missing 30d KPI)
  upcomingDeadlines.sort((a, b) => a.kpi_days_remaining - b.kpi_days_remaining || a.due_date.localeCompare(b.due_date));

  const saWorkloads = getSaWorkloads(db);
  const avgUtilization =
    saWorkloads.length > 0
      ? Math.round(saWorkloads.reduce((acc, s) => acc + s.utilization_pct, 0) / saWorkloads.length)
      : 0;

  const monthlyTrend = Array.from(monthlyMap.values()).sort((a, b) => a.month.localeCompare(b.month));

  res.json({
    kpis: {
      totalReqs,
      unassignedCount,
      inProgressCount,
      waitingAssignedCount,
      doneCount,
      overdueCount,
      avgUtilization,
      activeSaCount: saWorkloads.length,
      kpiTargetDays: 30,
      kpiBreachedCount,
      kpiCriticalCount,
      kpiWarningCount,
      kpiOnTrackCount,
      kpiNotStartedCount,
      kpiDoneMetPct: kpiStoppedTotal > 0 ? Math.round((kpiStoppedMetCount / kpiStoppedTotal) * 100) : 100,
    },
    statusBreakdown: [
      { name: 'Completed', value: doneCount, color: '#10b981' },
      { name: 'In Progress', value: inProgressCount, color: '#3b82f6' },
      { name: 'Assigned (Waiting)', value: waitingAssignedCount, color: '#8b5cf6' },
      { name: 'Unassigned Backlog', value: unassignedCount, color: '#f59e0b' },
    ],
    softwareBreakdown: Object.entries(softwareCounts).map(([name, value]) => ({ name, value })),
    monthlyTrend,
    saWorkloads,
    upcomingDeadlines: upcomingDeadlines.slice(0, 10),
  });
});

// ---------- REQUIREMENTS ----------
app.get('/api/requirements/next-no', (_req, res) => {
  res.json({ req_no: getNextReqNo() });
});

app.get('/api/requirements', (req, res) => {
  const search = typeof req.query.search === 'string' ? req.query.search.trim().toLowerCase() : '';
  const software = typeof req.query.software === 'string' ? req.query.software : 'ALL';
  const assignedSa = typeof req.query.assigned_sa === 'string' ? req.query.assigned_sa : 'ALL';
  const statusFilter = typeof req.query.status === 'string' ? req.query.status : 'ALL';
  const page = Math.max(1, parseInt(String(req.query.page || '1'), 10) || 1);
  const limit = Math.max(1, Math.min(200, parseInt(String(req.query.limit || '50'), 10) || 50));

  const rows = db
    .prepare(
      `SELECT
        r.*,
        u.full_name as created_by_name, u.account_id as created_by_account,
        sa.full_name as assigned_sa_name, sa.account_id as assigned_sa_account, sa.team as assigned_sa_team,
        COUNT(a.activity_id) as total_tasks,
        SUM(CASE WHEN a.status = 'DONE' THEN 1 ELSE 0 END) as done_tasks,
        SUM(CASE WHEN a.status = 'IN_PROGRESS' THEN 1 ELSE 0 END) as in_progress_tasks,
        SUM(CASE WHEN a.status = 'PENDING_REVIEW' THEN 1 ELSE 0 END) as review_tasks,
        MAX(a.act_date) as max_act_date
       FROM T_REQUIREMENT r
       LEFT JOIN M_EMPLOYEE u ON u.emp_code = r.created_by
       LEFT JOIN M_EMPLOYEE sa ON sa.emp_code = r.assigned_sa
       LEFT JOIN T_ACTIVITY a ON a.req_id = r.req_id
       GROUP BY r.req_id
       ORDER BY r.req_id DESC`
    )
    .all() as Array<Record<string, unknown>>;

  const today = todayISO();
  const activitiesByReq = getActivitiesByReqId();
  const enriched: Array<Record<string, unknown>> = rows.map((r) => {
    const total = Number(r.total_tasks) || 0;
    const done = Number(r.done_tasks) || 0;
    const reqStatus = String(r.status || 'open');

    const kpi = computeReqKpiFromActivities(
      activitiesByReq.get(Number(r.req_id)) || [],
      reqStatus === 'done',
      today
    );

    return {
      ...r,
      ...kpi,
      status: reqStatus,
      derived_status: reqStatus,
      progress_pct: total > 0 ? Math.round((done / total) * 100) : 0,
    };
  });

  const kpiFilter = typeof req.query.kpi === 'string' ? req.query.kpi : 'ALL';

  const filtered = enriched.filter((r) => {
    if (software !== 'ALL' && r.software !== software) return false;
    if (assignedSa === 'UNASSIGNED' && r.assigned_sa !== null) return false;
    if (assignedSa !== 'ALL' && assignedSa !== 'UNASSIGNED' && r.assigned_sa !== assignedSa) return false;
    if (statusFilter !== 'ALL' && r.status !== statusFilter) return false;
    if (kpiFilter === 'AT_RISK' && !['BREACHED', 'MISSED', 'CRITICAL', 'WARNING'].includes(String(r.kpi_status))) return false;
    if (kpiFilter === 'BREACHED' && !['BREACHED', 'MISSED'].includes(String(r.kpi_status))) return false;
    if (search) {
      const hay = `${r.req_no} ${r.detail} ${r.software} ${r.software_other || ''} ${r.assigned_sa_name || ''} ${r.created_by_name || ''}`.toLowerCase();
      if (!hay.includes(search)) return false;
    }
    return true;
  });

  const total = filtered.length;
  const start = (page - 1) * limit;
  const items = filtered.slice(start, start + limit);

  res.json({ items, total, page, limit, totalPages: Math.max(1, Math.ceil(total / limit)) });
});

app.get('/api/requirements/:id', (req, res) => {
  const reqId = Number(req.params.id);
  const requirement = db
    .prepare(
      `SELECT r.*,
        u.full_name as created_by_name, u.account_id as created_by_account,
        sa.full_name as assigned_sa_name, sa.account_id as assigned_sa_account, sa.team as assigned_sa_team
       FROM T_REQUIREMENT r
       LEFT JOIN M_EMPLOYEE u ON u.emp_code = r.created_by
       LEFT JOIN M_EMPLOYEE sa ON sa.emp_code = r.assigned_sa
       WHERE r.req_id = ?`
    )
    .get(reqId);

  if (!requirement) {
    res.status(404).json({ error: 'Requirement not found' });
    return;
  }

  const activities = db
    .prepare(
      `SELECT a.*,
        resp.full_name as responsible_name, resp.account_id as responsible_account,
        appr.full_name as approve_by_name, appr.account_id as approve_by_account
       FROM T_ACTIVITY a
       LEFT JOIN M_EMPLOYEE resp ON resp.emp_code = a.responsible_emp_code
       LEFT JOIN M_EMPLOYEE appr ON appr.emp_code = a.approve_by_emp_code
       WHERE a.req_id = ?
       ORDER BY a.activity_id ASC`
    )
    .all(reqId);

  res.json({ requirement, activities });
});

app.post('/api/requirements', (req, res) => {
  try {
    const {
      req_no,
      created_by,
      assigned_sa,
      auto_assign,
      auto_assign_team,
      due_date,
      detail,
      software,
      software_other,
      generate_tasks = true,
    } = req.body || {};

    if (!detail || !String(detail).trim()) {
      res.status(400).json({ error: 'Requirement detail is required' });
      return;
    }
    const sw = software || 'D365';
    if (sw === 'OTHERS' && (!software_other || !String(software_other).trim())) {
      res.status(400).json({ error: 'Please specify software_other when software is OTHERS' });
      return;
    }

    const finalReqNo = req_no && String(req_no).trim() ? String(req_no).trim() : getNextReqNo();
    const creator = created_by || 'EMP-017';

    let finalAssignedSa: string | null = assigned_sa || null;
    let autoAssignedInfo = null;

    if (auto_assign) {
      const best = pickBestSaForAutoAssign(db, { team: auto_assign_team });
      if (best) {
        finalAssignedSa = best.emp_code;
        autoAssignedInfo = best;
      }
    }

    const initialStatus = finalAssignedSa ? 'assigned' : 'open';

    const info = db
      .prepare(
        `INSERT INTO T_REQUIREMENT (req_no, created_by, assigned_sa, due_date, detail, software, software_other, status)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        finalReqNo,
        creator,
        finalAssignedSa,
        due_date || null,
        String(detail).trim(),
        sw,
        sw === 'OTHERS' ? String(software_other).trim() : null,
        initialStatus
      );

    const newReqId = Number(info.lastInsertRowid);

    if (generate_tasks) {
      generateTasksForRequirement(db, newReqId, finalAssignedSa, creator, todayISO(), 'waiting');
    }

    const created = db.prepare('SELECT * FROM T_REQUIREMENT WHERE req_id = ?').get(newReqId);
    const activities = db.prepare('SELECT * FROM T_ACTIVITY WHERE req_id = ? ORDER BY activity_id ASC').all(newReqId);

    res.status(201).json({
      requirement: created,
      activities,
      autoAssigned: autoAssignedInfo,
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Failed to create requirement';
    res.status(400).json({ error: message });
  }
});

app.patch('/api/requirements/:id', (req, res) => {
  try {
    const reqId = Number(req.params.id);
    const existing = db.prepare('SELECT * FROM T_REQUIREMENT WHERE req_id = ?').get(reqId) as
      | Record<string, unknown>
      | undefined;
    if (!existing) {
      res.status(404).json({ error: 'Requirement not found' });
      return;
    }

    const { assigned_sa, due_date, detail, software, software_other, status } = req.body || {};
    if (status !== undefined && !VALID_REQ_STATUSES.has(String(status))) {
      res.status(400).json({ error: 'Invalid status. Must be open, assigned, in-progress, done, or cancel.' });
      return;
    }

    const nextSa = assigned_sa === undefined ? existing.assigned_sa : assigned_sa || null;
    const nextDue = due_date === undefined ? existing.due_date : due_date || null;
    const nextDetail = detail === undefined ? existing.detail : String(detail).trim();
    const nextSw = software === undefined ? existing.software : software;
    const nextSwOther =
      nextSw === 'OTHERS'
        ? software_other === undefined
          ? existing.software_other
          : String(software_other || '').trim()
        : null;
    const nextStatus = status === undefined ? existing.status : String(status);

    db.prepare(
      `UPDATE T_REQUIREMENT
       SET assigned_sa = ?, due_date = ?, detail = ?, software = ?, software_other = ?, status = ?
       WHERE req_id = ?`
    ).run(
      nextSa as string | null,
      nextDue as string | null,
      nextDetail as string,
      nextSw as string,
      nextSwOther as string | null,
      nextStatus as string,
      reqId
    );

    if (assigned_sa !== undefined && nextSa !== existing.assigned_sa) {
      syncRequirementSaTasks(reqId, nextSa as string | null);
      if (status === undefined) syncRequirementStatus(reqId);
    }

    const updated = db.prepare('SELECT * FROM T_REQUIREMENT WHERE req_id = ?').get(reqId);
    res.json(updated);
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Failed to update requirement';
    res.status(400).json({ error: message });
  }
});

app.post('/api/requirements/:id/auto-assign', (req, res) => {
  const reqId = Number(req.params.id);
  const existing = db.prepare('SELECT * FROM T_REQUIREMENT WHERE req_id = ?').get(reqId);
  if (!existing) {
    res.status(404).json({ error: 'Requirement not found' });
    return;
  }

  const team = typeof req.body?.team === 'string' ? req.body.team : undefined;
  const best = pickBestSaForAutoAssign(db, { team });
  if (!best) {
    res.status(400).json({ error: 'No active SA available' });
    return;
  }

  db.prepare('UPDATE T_REQUIREMENT SET assigned_sa = ? WHERE req_id = ?').run(best.emp_code, reqId);
  syncRequirementSaTasks(reqId, best.emp_code);
  syncRequirementStatus(reqId);

  res.json({ req_id: reqId, assigned_sa: best });
});

app.delete('/api/requirements/:id', (req, res) => {
  const reqId = Number(req.params.id);
  const info = db.prepare('DELETE FROM T_REQUIREMENT WHERE req_id = ?').run(reqId);
  if (info.changes === 0) {
    res.status(404).json({ error: 'Requirement not found' });
    return;
  }
  res.json({ deleted: true, req_id: reqId });
});

// ---------- ACTIVITIES (SA TASKS ON-HAND & INLINE EDITING) ----------
app.get('/api/activities', (req, res) => {
  const empCode = typeof req.query.emp_code === 'string' ? req.query.emp_code : 'ALL';
  const status = typeof req.query.status === 'string' ? req.query.status : 'ALL';
  const respRole = typeof req.query.resp_role === 'string' ? req.query.resp_role : 'ALL';
  const saTeamOnly = req.query.sa_team_only === 'true';
  const includeReqOtherTasks = req.query.include_req_other_tasks === 'true';
  const assignedOnly = req.query.assigned_only === 'true';
  const activeReqOnly = req.query.active_req_only === 'true';
  const search = typeof req.query.search === 'string' ? req.query.search.trim().toLowerCase() : '';

  const rows = db
    .prepare(
      `SELECT a.*,
        r.req_no, r.detail as req_detail, r.software, r.due_date as req_due_date, r.create_date as req_create_date, r.assigned_sa, r.status as req_status,
        resp.full_name as responsible_name, resp.account_id as responsible_account, resp.team as responsible_team, resp.role as responsible_role,
        appr.full_name as approve_by_name, appr.account_id as approve_by_account
       FROM T_ACTIVITY a
       INNER JOIN T_REQUIREMENT r ON r.req_id = a.req_id
       LEFT JOIN M_EMPLOYEE resp ON resp.emp_code = a.responsible_emp_code
       LEFT JOIN M_EMPLOYEE appr ON appr.emp_code = a.approve_by_emp_code
       ORDER BY
         CASE a.status
           WHEN 'IN_PROGRESS' THEN 1
           WHEN 'PENDING_REVIEW' THEN 2
           WHEN 'WAITING' THEN 3
           WHEN 'ON_HOLD' THEN 4
           WHEN 'DONE' THEN 5
           ELSE 6
         END,
         COALESCE(a.due_date, '9999-12-31') ASC,
         a.activity_id ASC`
    )
    .all() as Array<Record<string, unknown>>;

  const today = todayISO();
  const activitiesByReq = getActivitiesByReqId();
  const kpiCache = new Map<number, ReturnType<typeof computeReqKpiFromActivities>>();
  const withKpi: Array<Record<string, unknown>> = rows.map((a) => {
    const reqId = Number(a.req_id);
    let kpi = kpiCache.get(reqId);
    if (!kpi) {
      const reqActs = activitiesByReq.get(reqId) || [];
      const isReqDone = reqActs.length > 0 && reqActs.every((x) => x.status === 'DONE');
      kpi = computeReqKpiFromActivities(reqActs, isReqDone, today);
      kpiCache.set(reqId, kpi);
    }
    return { ...a, ...kpi };
  });

  const filtered = withKpi.filter((a) => {
    if (assignedOnly && !a.assigned_sa) return false;
    if (activeReqOnly && ['cancel', 'open', 'done'].includes(String(a.req_status || ''))) return false;
    if (empCode !== 'ALL') {
      if (includeReqOtherTasks) {
        // Include all tasks of requirements assigned to this SA (both SA response & Other roles' response)
        if (a.assigned_sa !== empCode && a.responsible_emp_code !== empCode) return false;
      } else if (a.responsible_emp_code !== empCode) {
        return false;
      }
    }
    if (
      saTeamOnly &&
      !(a.responsible_role === 'SA' && (a.responsible_team === 'Team A' || a.responsible_team === 'Team B'))
    ) {
      return false;
    }
    if (status === 'ACTIVE' && (a.status === 'DONE' || a.status === 'CANCELLED')) return false;
    if (status !== 'ALL' && status !== 'ACTIVE' && a.status !== status) return false;
    if (respRole !== 'ALL' && a.resp_role !== respRole) return false;
    if (search) {
      const hay = `${a.req_no} ${a.task} ${a.req_detail} ${a.responsible_name || ''} ${a.software}`.toLowerCase();
      if (!hay.includes(search)) return false;
    }
    return true;
  });

  res.json({ items: filtered, total: filtered.length });
});

app.post('/api/requirements/:id/activities', (req, res) => {
  try {
    const reqId = Number(req.params.id);
    const reqRow = db.prepare('SELECT * FROM T_REQUIREMENT WHERE req_id = ?').get(reqId) as
      | { assigned_sa: string | null }
      | undefined;
    if (!reqRow) {
      res.status(404).json({ error: 'Requirement not found' });
      return;
    }

    const {
      task,
      status = 'WAITING',
      responsible_emp_code,
      resp_role = 'SA',
      amt = '2 ชม.',
      start_date = todayISO(),
      start_time = '08:00:00',
      due_date,
      due_time,
      approve_by_emp_code = null,
    } = req.body || {};

    if (!task || !String(task).trim()) {
      res.status(400).json({ error: 'Task name is required' });
      return;
    }

    const hrs = parseAmtToHours(amt, DEFAULT_WORK_HOURS_PER_DAY);
    const extraDays = Math.max(0, Math.ceil(hrs / DEFAULT_WORK_HOURS_PER_DAY) - 1);
    const computedDueDate =
      due_date ||
      (start_date
        ? extraDays > 0
          ? formatDateISO(addWorkingDays(parseDateISO(start_date), extraDays))
          : start_date
        : null);
    const startH = parseInt(String(start_time || '08:00:00').split(':')[0], 10) || 8;
    const computedDueTime = due_time || `${String(Math.min(18, startH + Math.ceil(hrs))).padStart(2, '0')}:00:00`;

    const respEmp = responsible_emp_code || reqRow.assigned_sa || 'EMP-002';
    const info = db
      .prepare(
        `INSERT INTO T_ACTIVITY (
          req_id, task, status, responsible_emp_code, resp_role, amt,
          start_date, start_time, due_date, due_time, approve_by_emp_code
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        reqId,
        String(task).trim(),
        status,
        respEmp,
        resp_role,
        amt || null,
        start_date || null,
        start_time || null,
        computedDueDate,
        computedDueTime,
        approve_by_emp_code || null
      );

    const created = db
      .prepare(
        `SELECT a.*, resp.full_name as responsible_name, resp.account_id as responsible_account,
                appr.full_name as approve_by_name, appr.account_id as approve_by_account
         FROM T_ACTIVITY a
         LEFT JOIN M_EMPLOYEE resp ON resp.emp_code = a.responsible_emp_code
         LEFT JOIN M_EMPLOYEE appr ON appr.emp_code = a.approve_by_emp_code
         WHERE a.activity_id = ?`
      )
      .get(Number(info.lastInsertRowid));

    res.status(201).json(created);
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Failed to create activity';
    res.status(400).json({ error: message });
  }
});

app.patch('/api/activities/:activityId', (req, res) => {
  try {
    const activityId = Number(req.params.activityId);
    const existing = db.prepare('SELECT * FROM T_ACTIVITY WHERE activity_id = ?').get(activityId) as
      | Record<string, unknown>
      | undefined;
    if (!existing) {
      res.status(404).json({ error: 'Activity not found' });
      return;
    }

    const b = req.body || {};
    const nextStatus = b.status ?? existing.status;
    let nextActDate = b.act_date !== undefined ? b.act_date : existing.act_date;
    let nextActTime = b.act_time !== undefined ? b.act_time : existing.act_time;

    if (nextStatus === 'DONE' && !nextActDate) {
      nextActDate = todayISO();
      nextActTime = nowTimeISO();
    } else if (nextStatus !== 'DONE' && b.status !== undefined && b.act_date === undefined) {
      nextActDate = null;
      nextActTime = null;
    }

    const nextStartDate = (b.start_date !== undefined ? b.start_date : existing.start_date) as string | null;
    let nextDueDate = (b.due_date !== undefined ? b.due_date : existing.due_date) as string | null;
    if (b.start_date !== undefined && b.due_date === undefined && nextStartDate) {
      const amtStr = (b.amt !== undefined ? b.amt : existing.amt) as string | null;
      const hrs = parseAmtToHours(amtStr, DEFAULT_WORK_HOURS_PER_DAY);
      const extraDays = Math.max(0, Math.ceil(hrs / DEFAULT_WORK_HOURS_PER_DAY) - 1);
      nextDueDate = extraDays > 0 ? formatDateISO(addWorkingDays(parseDateISO(nextStartDate), extraDays)) : nextStartDate;
    }

    db.prepare(
      `UPDATE T_ACTIVITY
       SET task = ?, status = ?, responsible_emp_code = ?, resp_role = ?, amt = ?,
           start_date = ?, start_time = ?, due_date = ?, due_time = ?,
           act_date = ?, act_time = ?, approve_by_emp_code = ?
       WHERE activity_id = ?`
    ).run(
      (b.task ?? existing.task) as string,
      nextStatus as string,
      (b.responsible_emp_code ?? existing.responsible_emp_code) as string,
      (b.resp_role ?? existing.resp_role) as string,
      (b.amt !== undefined ? b.amt : existing.amt) as string | null,
      nextStartDate,
      (b.start_time !== undefined ? b.start_time : existing.start_time) as string | null,
      nextDueDate,
      (b.due_time !== undefined ? b.due_time : existing.due_time) as string | null,
      (nextActDate || null) as string | null,
      (nextActTime || null) as string | null,
      (b.approve_by_emp_code !== undefined ? b.approve_by_emp_code || null : existing.approve_by_emp_code) as
        | string
        | null,
      activityId
    );

    // If SA starts a Collect Req. task and the requirement has no due_date yet, auto-assign due_date = collect start + 30 days
    const taskName = String(b.task ?? existing.task).toLowerCase();
    if (
      taskName.includes('collect') &&
      ['IN_PROGRESS', 'PENDING_REVIEW', 'DONE'].includes(String(nextStatus))
    ) {
      const parentReq = db
        .prepare('SELECT req_id, due_date FROM T_REQUIREMENT WHERE req_id = ?')
        .get(existing.req_id as number) as { req_id: number; due_date: string | null } | undefined;
      if (parentReq && !parentReq.due_date) {
        const collectStartIso = String(
          b.start_date ?? existing.start_date ?? nextActDate ?? todayISO()
        ).slice(0, 10);
        const dt = parseDateISO(collectStartIso);
        dt.setDate(dt.getDate() + 30);
        db.prepare('UPDATE T_REQUIREMENT SET due_date = ? WHERE req_id = ?').run(
          formatDateISO(dt),
          parentReq.req_id
        );
      }
    }

    syncRequirementStatus(existing.req_id as number);

    const updated = db
      .prepare(
        `SELECT a.*, resp.full_name as responsible_name, resp.account_id as responsible_account,
                appr.full_name as approve_by_name, appr.account_id as approve_by_account
         FROM T_ACTIVITY a
         LEFT JOIN M_EMPLOYEE resp ON resp.emp_code = a.responsible_emp_code
         LEFT JOIN M_EMPLOYEE appr ON appr.emp_code = a.approve_by_emp_code
         WHERE a.activity_id = ?`
      )
      .get(activityId);

    res.json(updated);
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Failed to update activity';
    res.status(400).json({ error: message });
  }
});

app.delete('/api/activities/:activityId', (req, res) => {
  const activityId = Number(req.params.activityId);
  const info = db.prepare('DELETE FROM T_ACTIVITY WHERE activity_id = ?').run(activityId);
  if (info.changes === 0) {
    res.status(404).json({ error: 'Activity not found' });
    return;
  }
  res.json({ deleted: true, activity_id: activityId });
});

// ---------- TASK TEMPLATES ----------
app.get('/api/templates', (_req, res) => {
  const rows = db.prepare('SELECT * FROM M_TASK_TEMPLATE ORDER BY step_order ASC').all();
  res.json(rows);
});

app.put('/api/templates', (req, res) => {
  const steps = Array.isArray(req.body?.steps) ? req.body.steps : null;
  if (!steps || steps.length === 0) {
    res.status(400).json({ error: 'At least one template step is required' });
    return;
  }

  db.exec('BEGIN TRANSACTION;');
  try {
    db.exec('DELETE FROM M_TASK_TEMPLATE;');
    const stmt = db.prepare(
      `INSERT INTO M_TASK_TEMPLATE (step_order, task, resp_role, default_amt, default_approve_role, is_active)
       VALUES (?, ?, ?, ?, ?, 1)`
    );
    steps.forEach(
      (
        s: { task: string; resp_role: string; default_amt: string; default_approve_role?: string | null },
        index: number
      ) => {
        stmt.run(index + 1, String(s.task).trim(), s.resp_role, s.default_amt || '2 ชม.', s.default_approve_role || null);
      }
    );
    db.exec('COMMIT;');
    const updated = db.prepare('SELECT * FROM M_TASK_TEMPLATE ORDER BY step_order ASC').all();
    res.json(updated);
  } catch (err: unknown) {
    db.exec('ROLLBACK;');
    const message = err instanceof Error ? err.message : 'Failed to save templates';
    res.status(400).json({ error: message });
  }
});

// ---------- DRAFT ASSIGN & PREDICTIVE FORECASTING ----------
app.post('/api/draft-assign/simulate', (req, res) => {
  try {
    const result = simulateDraftAssign(db, req.body || {});
    res.json(result);
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Simulation failed';
    res.status(400).json({ error: message });
  }
});

app.post('/api/draft-assign/commit', (req, res) => {
  const assignments = Array.isArray(req.body?.assignments)
    ? (req.body.assignments as Array<{ req_id: number | null; assigned_sa: string; start_date: string }>)
    : [];

  const realAssignments = assignments.filter((a) => a.req_id !== null && a.assigned_sa);
  if (realAssignments.length === 0) {
    res.status(400).json({ error: 'No real backlog requirements to commit' });
    return;
  }

  db.exec('BEGIN TRANSACTION;');
  try {
    const updateReq = db.prepare('UPDATE T_REQUIREMENT SET assigned_sa = ? WHERE req_id = ?');
    const selectTasks = db.prepare('SELECT activity_id, amt FROM T_ACTIVITY WHERE req_id = ? ORDER BY activity_id ASC');
    const updateTaskDates = db.prepare('UPDATE T_ACTIVITY SET start_date = ?, due_date = ? WHERE activity_id = ?');

    for (const a of realAssignments) {
      const reqId = Number(a.req_id);
      updateReq.run(a.assigned_sa, reqId);
      syncRequirementSaTasks(reqId, a.assigned_sa);
      syncRequirementStatus(reqId);

      // Reschedule task dates sequentially from simulated start_date
      if (a.start_date) {
        let cursor = parseDateISO(a.start_date);
        const tasks = selectTasks.all(reqId) as Array<{ activity_id: number; amt: string | null }>;
        for (const t of tasks) {
          const hrs = parseAmtToHours(t.amt);
          const days = Math.max(0, Math.ceil(hrs / 8) - 1);
          const sDate = formatDateISO(cursor);
          const dCursor = days > 0 ? addWorkingDays(cursor, days) : cursor;
          const dDate = formatDateISO(dCursor);
          updateTaskDates.run(sDate, dDate, t.activity_id);
          cursor = addWorkingDays(dCursor, 1);
        }
      }
    }
    db.exec('COMMIT;');
    res.json({ committed: realAssignments.length });
  } catch (err: unknown) {
    db.exec('ROLLBACK;');
    const message = err instanceof Error ? err.message : 'Commit failed';
    res.status(400).json({ error: message });
  }
});

// ---------- DB TRACE / DIRECT SQLITE INSPECTOR ----------
const ALLOWED_TABLES = new Set(['M_EMPLOYEE', 'T_REQUIREMENT', 'T_ACTIVITY', 'M_TASK_TEMPLATE']);

app.get('/api/db/tables', (_req, res) => {
  const tables = Array.from(ALLOWED_TABLES).map((name) => {
    const count = (db.prepare(`SELECT COUNT(*) as c FROM ${name}`).get() as { c: number }).c;
    const columns = db.prepare(`PRAGMA table_info(${name})`).all() as Array<{
      cid: number;
      name: string;
      type: string;
      notnull: number;
      pk: number;
    }>;
    return { name, count, columns };
  });
  res.json({ dbPath: 'data/workload.db', tables });
});

app.get('/api/db/table/:name', (req, res) => {
  const tableName = String(req.params.name || '').toUpperCase();
  if (!ALLOWED_TABLES.has(tableName)) {
    res.status(400).json({ error: `Unknown table: ${tableName}` });
    return;
  }

  const page = Math.max(1, parseInt(String(req.query.page || '1'), 10) || 1);
  const limit = Math.max(1, Math.min(200, parseInt(String(req.query.limit || '20'), 10) || 20));
  const search = typeof req.query.search === 'string' ? req.query.search.trim().toLowerCase() : '';

  const columns = db.prepare(`PRAGMA table_info(${tableName})`).all() as Array<{
    name: string;
    type: string;
    pk: number;
  }>;

  const t0 = Date.now();
  const allRows = db.prepare(`SELECT * FROM ${tableName}`).all() as Array<Record<string, unknown>>;
  const filtered = search
    ? allRows.filter((row) =>
        Object.values(row).some((v) => v !== null && v !== undefined && String(v).toLowerCase().includes(search))
      )
    : allRows;

  const total = filtered.length;
  const start = (page - 1) * limit;
  const rows = filtered.slice(start, start + limit);

  res.json({
    table: tableName,
    columns,
    rows,
    total,
    page,
    limit,
    totalPages: Math.max(1, Math.ceil(total / limit)),
    elapsedMs: Date.now() - t0,
  });
});

app.post('/api/db/query', (req, res) => {
  const rawSql = typeof req.body?.sql === 'string' ? req.body.sql.trim() : '';
  if (!rawSql) {
    res.status(400).json({ error: 'SQL query is required' });
    return;
  }

  // Strip leading comments and enforce read-only SELECT / WITH / PRAGMA
  const cleaned = rawSql.replace(/^(--[^\n]*\n|\s)+/g, '');
  if (!/^(SELECT|WITH|PRAGMA)\b/i.test(cleaned)) {
    res.status(400).json({ error: 'Only read-only SELECT, WITH, or PRAGMA queries are allowed in DB Trace.' });
    return;
  }
  if (/\b(INSERT|UPDATE|DELETE|DROP|ALTER|CREATE|REPLACE|TRUNCATE|ATTACH|DETACH|VACUUM)\b/i.test(cleaned)) {
    res.status(400).json({ error: 'Write or DDL statements are blocked in read-only DB Trace.' });
    return;
  }

  try {
    const t0 = Date.now();
    const rows = db.prepare(rawSql).all() as Array<Record<string, unknown>>;
    const elapsedMs = Date.now() - t0;
    const columns = rows.length > 0 ? Object.keys(rows[0]) : [];
    res.json({
      columns,
      rows: rows.slice(0, 500),
      totalRows: rows.length,
      truncated: rows.length > 500,
      elapsedMs,
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'SQL execution failed';
    res.status(400).json({ error: message });
  }
});

// ---------- SEED DATASET SWITCHER ----------
app.post('/api/seed', (req, res) => {
  const mode = (req.body?.mode as SeedMode) || 'demo';
  if (!['base', 'demo', 'mock200', 'annual500'].includes(mode)) {
    res.status(400).json({ error: 'Invalid seed mode. Use base, demo, mock200, or annual500.' });
    return;
  }
  const result = seedDatabase(db, mode, true);
  res.json(result);
});

// ---------- SERVE BUILT CLIENT IN PRODUCTION ----------
const clientDist = path.resolve(process.cwd(), 'dist', 'client');
if (fs.existsSync(clientDist)) {
  app.use(express.static(clientDist));
  app.get('*', (_req, res) => {
    res.sendFile(path.join(clientDist, 'index.html'));
  });
}

app.listen(PORT, () => {
  console.log(`SA Workload Manager API running on http://localhost:${PORT}`);
});
