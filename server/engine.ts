import { DatabaseSync } from 'node:sqlite';
import {
  DEFAULT_WORK_HOURS_PER_DAY,
  addWorkingDays,
  countWorkingDays,
  formatDateISO,
  nextWorkday,
  parseAmtToHours,
  parseDateISO,
  todayISO,
} from './utils';

export interface SaWorkload {
  emp_code: string;
  account_id: string;
  full_name: string;
  team: string;
  active_reqs: number;
  waiting_tasks: number;
  in_progress_tasks: number;
  pending_review_tasks: number;
  overdue_tasks: number;
  remaining_hours: number;
  projected_free_date: string;
  utilization_pct: number;
}

export function getSaWorkloads(
  db: DatabaseSync,
  hoursPerDay = DEFAULT_WORK_HOURS_PER_DAY,
  baseDateIso = todayISO()
): SaWorkload[] {
  const sas = db
    .prepare(
      `SELECT emp_code, account_id, full_name, COALESCE(team, 'SA') as team
       FROM M_EMPLOYEE
       WHERE role = 'SA' AND is_active = 1
       ORDER BY emp_code ASC`
    )
    .all() as Array<{ emp_code: string; account_id: string; full_name: string; team: string }>;

  const activeTasks = db
    .prepare(
      `SELECT a.responsible_emp_code, a.req_id, a.status, a.amt, a.due_date
       FROM T_ACTIVITY a
       WHERE a.status NOT IN ('DONE', 'CANCELLED')`
    )
    .all() as Array<{
    responsible_emp_code: string;
    req_id: number;
    status: string;
    amt: string | null;
    due_date: string | null;
  }>;

  const assignedReqs = db
    .prepare(
      `SELECT r.req_id, r.assigned_sa
       FROM T_REQUIREMENT r
       WHERE r.assigned_sa IS NOT NULL
         AND EXISTS (
           SELECT 1 FROM T_ACTIVITY a
           WHERE a.req_id = r.req_id AND a.status NOT IN ('DONE', 'CANCELLED')
         )`
    )
    .all() as Array<{ req_id: number; assigned_sa: string }>;

  const reqCountBySa = new Map<string, number>();
  for (const r of assignedReqs) {
    reqCountBySa.set(r.assigned_sa, (reqCountBySa.get(r.assigned_sa) || 0) + 1);
  }

  const baseDate = nextWorkday(parseDateISO(baseDateIso));

  return sas.map((sa) => {
    const tasks = activeTasks.filter((t) => t.responsible_emp_code === sa.emp_code);
    let waiting = 0;
    let inProgress = 0;
    let pendingReview = 0;
    let overdue = 0;
    let remainingHours = 0;

    for (const t of tasks) {
      if (t.status === 'WAITING') waiting++;
      else if (t.status === 'IN_PROGRESS') inProgress++;
      else if (t.status === 'PENDING_REVIEW') pendingReview++;
      if (t.due_date && t.due_date < baseDateIso) overdue++;
      remainingHours += parseAmtToHours(t.amt, hoursPerDay);
    }

    const workdaysNeeded = Math.ceil(remainingHours / hoursPerDay);
    const projectedFreeDate = formatDateISO(addWorkingDays(baseDate, workdaysNeeded));
    const monthlyCapacity = 22 * hoursPerDay;
    const utilizationPct = Math.min(200, Math.round((remainingHours / monthlyCapacity) * 100));

    return {
      emp_code: sa.emp_code,
      account_id: sa.account_id,
      full_name: sa.full_name,
      team: sa.team,
      active_reqs: reqCountBySa.get(sa.emp_code) || 0,
      waiting_tasks: waiting,
      in_progress_tasks: inProgress,
      pending_review_tasks: pendingReview,
      overdue_tasks: overdue,
      remaining_hours: Math.round(remainingHours * 10) / 10,
      projected_free_date: projectedFreeDate,
      utilization_pct: utilizationPct,
    };
  });
}

export function pickBestSaForAutoAssign(
  db: DatabaseSync,
  options?: { team?: string; hoursPerDay?: number }
): SaWorkload | null {
  let workloads = getSaWorkloads(db, options?.hoursPerDay ?? DEFAULT_WORK_HOURS_PER_DAY);
  if (options?.team && options.team !== 'ALL') {
    const filtered = workloads.filter((w) => w.team === options.team);
    if (filtered.length > 0) workloads = filtered;
  }
  if (workloads.length === 0) return null;

  workloads.sort((a, b) => {
    if (a.remaining_hours !== b.remaining_hours) return a.remaining_hours - b.remaining_hours;
    if (a.active_reqs !== b.active_reqs) return a.active_reqs - b.active_reqs;
    return a.emp_code.localeCompare(b.emp_code);
  });

  return workloads[0];
}

export interface SimulationParams {
  strategy?: 'balanced' | 'due_date' | 'fifo';
  hoursPerDay?: number;
  startDate?: string;
  includedSaCodes?: string[];
  extraHypotheticalReqs?: number;
  overrides?: Record<string, string>;
}

export interface SimulatedTaskStep {
  activity_id: number | null;
  task: string;
  resp_role: string;
  status: string;
  amt: string;
  hours: number;
  start_date: string;
  finish_date: string;
}

export interface SimulatedAssignment {
  req_id: number | null;
  req_no: string;
  detail: string;
  software: string;
  due_date: string | null;
  source: 'ON_HAND' | 'BACKLOG' | 'HYPOTHETICAL';
  is_hypothetical: boolean;
  assigned_sa: string;
  sa_name: string;
  sa_team: string;
  sa_hours: number;
  total_hours: number;
  remaining_task_count: number;
  total_task_count: number;
  start_date: string;
  sa_finish_date: string;
  predicted_finish_date: string;
  status_flag: 'ON_TIME' | 'AT_RISK' | 'LATE' | 'NO_DUE';
  is_overridden: boolean;
  tasks: SimulatedTaskStep[];
}

export function simulateDraftAssign(db: DatabaseSync, params: SimulationParams = {}) {
  const strategy = params.strategy || 'balanced';
  const hoursPerDay = Math.max(4, Math.min(12, Number(params.hoursPerDay) || DEFAULT_WORK_HOURS_PER_DAY));
  const startDateIso = params.startDate || todayISO();
  const baseDate = nextWorkday(parseDateISO(startDateIso));
  const overrides = params.overrides || {};
  const extraHypothetical = Math.max(0, Math.min(600, Number(params.extraHypotheticalReqs) || 0));

  // 1. Load SA list
  let allSas = getSaWorkloads(db, hoursPerDay, startDateIso);
  if (params.includedSaCodes && params.includedSaCodes.length > 0) {
    const allowed = new Set(params.includedSaCodes);
    const filtered = allSas.filter((s) => allowed.has(s.emp_code));
    if (filtered.length > 0) allSas = filtered;
  }

  // Load default templates for hypothetical reqs or reqs with no tasks
  const templates = db
    .prepare('SELECT step_order, task, resp_role, default_amt FROM M_TASK_TEMPLATE WHERE is_active = 1 ORDER BY step_order ASC')
    .all() as Array<{ step_order: number; task: string; resp_role: string; default_amt: string }>;

  let defaultSaHours = 0;
  let defaultTotalHours = 0;
  for (const t of templates) {
    const h = parseAmtToHours(t.default_amt, hoursPerDay);
    defaultTotalHours += h;
    if (t.resp_role === 'SA') defaultSaHours += h;
  }
  if (defaultSaHours <= 0) defaultSaHours = 24;
  if (defaultTotalHours <= 0) defaultTotalHours = 48;

  // 2. Load ALL non-completed requirements (both ON_HAND/IN_PROGRESS and UNASSIGNED BACKLOG)
  const reqRows = db
    .prepare(
      `SELECT r.req_id, r.req_no, r.assigned_sa, r.detail, r.software, r.software_other, r.due_date, r.create_date
       FROM T_REQUIREMENT r
       WHERE r.assigned_sa IS NULL
          OR EXISTS (
            SELECT 1 FROM T_ACTIVITY a
            WHERE a.req_id = r.req_id AND a.status NOT IN ('DONE', 'CANCELLED')
          )
       ORDER BY r.req_id ASC`
    )
    .all() as Array<{
    req_id: number;
    req_no: string;
    assigned_sa: string | null;
    detail: string;
    software: string;
    software_other: string | null;
    due_date: string | null;
    create_date: string;
  }>;

  const allActRows = db
    .prepare(
      `SELECT activity_id, req_id, task, status, resp_role, amt
       FROM T_ACTIVITY
       ORDER BY activity_id ASC`
    )
    .all() as Array<{
    activity_id: number;
    req_id: number;
    task: string;
    status: string;
    resp_role: string;
    amt: string | null;
  }>;

  const actsByReq = new Map<number, typeof allActRows>();
  for (const a of allActRows) {
    const list = actsByReq.get(a.req_id);
    if (list) list.push(a);
    else actsByReq.set(a.req_id, [a]);
  }

  interface RawTask {
    activity_id: number | null;
    task: string;
    resp_role: string;
    status: string;
    amt: string;
    hours: number;
  }

  interface QueueItem {
    req_id: number | null;
    req_no: string;
    detail: string;
    software: string;
    due_date: string | null;
    create_date: string;
    current_sa: string | null;
    source: 'ON_HAND' | 'BACKLOG' | 'HYPOTHETICAL';
    sa_hours: number;
    total_hours: number;
    total_task_count: number;
    open_tasks: RawTask[];
  }

  const onHandQueue: QueueItem[] = [];
  const backlogQueue: QueueItem[] = [];

  for (const r of reqRows) {
    const allTasks = actsByReq.get(r.req_id) || [];
    const openRaw = allTasks.filter((t) => t.status !== 'DONE' && t.status !== 'CANCELLED');

    // If assigned and all tasks are DONE, skip
    if (r.assigned_sa && allTasks.length > 0 && openRaw.length === 0) continue;

    let openTasks: RawTask[];
    if (openRaw.length > 0) {
      openTasks = openRaw.map((t) => ({
        activity_id: t.activity_id,
        task: t.task,
        resp_role: t.resp_role,
        status: t.status,
        amt: t.amt || '2 ชม.',
        hours: parseAmtToHours(t.amt, hoursPerDay),
      }));
    } else {
      openTasks = templates.map((tpl) => ({
        activity_id: null,
        task: tpl.task,
        resp_role: tpl.resp_role,
        status: 'WAITING',
        amt: tpl.default_amt,
        hours: parseAmtToHours(tpl.default_amt, hoursPerDay),
      }));
    }

    let saHours = 0;
    let totalHours = 0;
    for (const t of openTasks) {
      totalHours += t.hours;
      if (t.resp_role === 'SA') saHours += t.hours;
    }
    if (saHours === 0) saHours = Math.min(4, totalHours);

    const item: QueueItem = {
      req_id: r.req_id,
      req_no: r.req_no,
      detail: r.detail,
      software: r.software,
      due_date: r.due_date,
      create_date: r.create_date,
      current_sa: r.assigned_sa,
      source: r.assigned_sa ? 'ON_HAND' : 'BACKLOG',
      sa_hours: Math.round(saHours * 10) / 10,
      total_hours: Math.round(totalHours * 10) / 10,
      total_task_count: allTasks.length || openTasks.length,
      open_tasks: openTasks,
    };

    if (item.source === 'ON_HAND') onHandQueue.push(item);
    else backlogQueue.push(item);
  }

  // Add hypothetical future requirements if requested
  for (let i = 1; i <= extraHypothetical; i++) {
    const dueOffsetDays = 10 + Math.floor((i * 220) / Math.max(1, extraHypothetical));
    const openTasks: RawTask[] = templates.map((tpl) => ({
      activity_id: null,
      task: tpl.task,
      resp_role: tpl.resp_role,
      status: 'WAITING',
      amt: tpl.default_amt,
      hours: parseAmtToHours(tpl.default_amt, hoursPerDay),
    }));
    backlogQueue.push({
      req_id: null,
      req_no: `SIM-26-${String(i).padStart(4, '0')}`,
      detail: `Simulated incoming requirement #${i}`,
      software: i % 4 === 0 ? 'EXCEL' : i % 5 === 0 ? 'AX4.0' : 'D365',
      due_date: formatDateISO(addWorkingDays(baseDate, dueOffsetDays)),
      create_date: startDateIso,
      current_sa: null,
      source: 'HYPOTHETICAL',
      sa_hours: Math.round(defaultSaHours * 10) / 10,
      total_hours: Math.round(defaultTotalHours * 10) / 10,
      total_task_count: openTasks.length,
      open_tasks: openTasks,
    });
  }

  const sortQueue = (arr: QueueItem[]) => {
    arr.sort((a, b) => {
      if (strategy === 'fifo') {
        return a.create_date.localeCompare(b.create_date) || a.req_no.localeCompare(b.req_no);
      }
      const dueA = a.due_date || '9999-12-31';
      const dueB = b.due_date || '9999-12-31';
      if (dueA !== dueB) return dueA.localeCompare(dueB);
      if (strategy === 'balanced' && a.sa_hours !== b.sa_hours) {
        return b.sa_hours - a.sa_hours;
      }
      return a.req_no.localeCompare(b.req_no);
    });
  };

  sortQueue(onHandQueue);
  sortQueue(backlogQueue);

  // 3. Initialize SA resource cursors starting at 0 (on-hand reqs will fill existingHours first!)
  interface SaState {
    sa: SaWorkload;
    existingHours: number;
    existingReqCount: number;
    freeAtHour: number;
    draftHours: number;
    draftReqCount: number;
    items: Array<{
      req_no: string;
      detail: string;
      source: 'ON_HAND' | 'BACKLOG' | 'HYPOTHETICAL';
      start_hour: number;
      end_hour: number;
      start_date: string;
      finish_date: string;
      status_flag: 'ON_TIME' | 'AT_RISK' | 'LATE' | 'NO_DUE';
      is_hypothetical: boolean;
    }>;
  }

  const saStates: SaState[] = allSas.map((sa) => ({
    sa,
    existingHours: 0,
    existingReqCount: 0,
    freeAtHour: 0,
    draftHours: 0,
    draftReqCount: 0,
    items: [],
  }));
  const saMap = new Map<string, SaState>(saStates.map((s) => [s.sa.emp_code, s]));

  // 4. Schedule ON_HAND requirements first, then BACKLOG + HYPOTHETICAL requirements, walking through ALL their open tasks
  const assignments: SimulatedAssignment[] = [];
  let totalSaHours = 0;
  let totalAllTaskHours = 0;
  let totalOpenTasks = 0;
  let onTimeCount = 0;
  let atRiskCount = 0;
  let lateCount = 0;
  let maxFinishHour = 0;

  const scheduleItem = (item: QueueItem) => {
    let chosen: SaState | undefined;
    let isOverridden = false;

    if (overrides[item.req_no] && saMap.has(overrides[item.req_no])) {
      chosen = saMap.get(overrides[item.req_no]);
      isOverridden = true;
    } else if (item.source === 'ON_HAND' && item.current_sa && saMap.has(item.current_sa)) {
      chosen = saMap.get(item.current_sa);
    } else {
      // Pick SA with minimum freeAtHour
      chosen = saStates.reduce((best, cur) => {
        if (cur.freeAtHour < best.freeAtHour) return cur;
        if (cur.freeAtHour === best.freeAtHour && cur.draftReqCount < best.draftReqCount) return cur;
        return best;
      }, saStates[0]);
    }

    if (!chosen) return;

    const reqStartHour = chosen.freeAtHour;
    let taskCursorHour = reqStartHour;
    let saEndHour = reqStartHour;

    // Walk through ALL open tasks of this requirement sequentially
    const scheduledTasks: SimulatedTaskStep[] = item.open_tasks.map((t) => {
      const tStart = taskCursorHour;
      const tEnd = tStart + t.hours;
      taskCursorHour = tEnd;
      if (t.resp_role === 'SA') {
        saEndHour = Math.max(saEndHour, tEnd);
      }
      return {
        activity_id: t.activity_id,
        task: t.task,
        resp_role: t.resp_role,
        status: t.status,
        amt: t.amt,
        hours: Math.round(t.hours * 10) / 10,
        start_date: formatDateISO(addWorkingDays(baseDate, Math.floor(tStart / hoursPerDay))),
        finish_date: formatDateISO(addWorkingDays(baseDate, Math.ceil(tEnd / hoursPerDay))),
      };
    });

    // Advance SA's personal availability cursor by SA effort hours (non-SA tasks like Coding run with PGM)
    const nextSaFreeHour = reqStartHour + item.sa_hours;
    const predictedEndHour = Math.max(nextSaFreeHour, taskCursorHour);

    chosen.freeAtHour = nextSaFreeHour;
    if (item.source === 'ON_HAND') {
      chosen.existingHours += item.sa_hours;
      chosen.existingReqCount += 1;
    } else {
      chosen.draftHours += item.sa_hours;
      chosen.draftReqCount += 1;
    }

    totalSaHours += item.sa_hours;
    totalAllTaskHours += item.total_hours;
    totalOpenTasks += scheduledTasks.length;

    if (predictedEndHour > maxFinishHour) maxFinishHour = predictedEndHour;

    const startDateStr = formatDateISO(addWorkingDays(baseDate, Math.floor(reqStartHour / hoursPerDay)));
    const saFinishDateStr = formatDateISO(addWorkingDays(baseDate, Math.ceil(nextSaFreeHour / hoursPerDay)));
    const predictedFinishDateStr = formatDateISO(addWorkingDays(baseDate, Math.ceil(predictedEndHour / hoursPerDay)));

    let statusFlag: 'ON_TIME' | 'AT_RISK' | 'LATE' | 'NO_DUE' = 'NO_DUE';
    if (item.due_date) {
      if (predictedFinishDateStr <= item.due_date) {
        const slack = countWorkingDays(predictedFinishDateStr, item.due_date);
        statusFlag = slack <= 2 ? 'AT_RISK' : 'ON_TIME';
      } else {
        statusFlag = 'LATE';
      }
    }

    if (statusFlag === 'ON_TIME' || statusFlag === 'NO_DUE') onTimeCount++;
    else if (statusFlag === 'AT_RISK') atRiskCount++;
    else lateCount++;

    chosen.items.push({
      req_no: item.req_no,
      detail: item.detail,
      source: item.source,
      start_hour: Math.round(reqStartHour * 10) / 10,
      end_hour: Math.round(nextSaFreeHour * 10) / 10,
      start_date: startDateStr,
      finish_date: saFinishDateStr,
      status_flag: statusFlag,
      is_hypothetical: item.source === 'HYPOTHETICAL',
    });

    assignments.push({
      req_id: item.req_id,
      req_no: item.req_no,
      detail: item.detail,
      software: item.software,
      due_date: item.due_date,
      source: item.source,
      is_hypothetical: item.source === 'HYPOTHETICAL',
      assigned_sa: chosen.sa.emp_code,
      sa_name: chosen.sa.full_name,
      sa_team: chosen.sa.team,
      sa_hours: item.sa_hours,
      total_hours: item.total_hours,
      remaining_task_count: scheduledTasks.length,
      total_task_count: item.total_task_count,
      start_date: startDateStr,
      sa_finish_date: saFinishDateStr,
      predicted_finish_date: predictedFinishDateStr,
      status_flag: statusFlag,
      is_overridden: isOverridden,
      tasks: scheduledTasks,
    });
  };

  for (const item of onHandQueue) scheduleItem(item);
  for (const item of backlogQueue) scheduleItem(item);

  const totalWorkdaysToClear = Math.ceil(maxFinishHour / hoursPerDay);
  const predictedClearDate = formatDateISO(addWorkingDays(baseDate, totalWorkdaysToClear));

  // 5. Build burndown series across ALL open requirements (On-Hand + Backlog + Hypothetical)
  const burndown: Array<{ date: string; label: string; remaining: number; completed: number }> = [];
  const totalItems = assignments.length;
  const stepDays = Math.max(1, Math.ceil(Math.max(1, totalWorkdaysToClear) / 14));

  for (let d = 0; d <= totalWorkdaysToClear; d += stepDays) {
    const dt = formatDateISO(addWorkingDays(baseDate, d));
    const completed = assignments.filter((a) => a.predicted_finish_date <= dt).length;
    burndown.push({
      date: dt,
      label: dt.slice(5),
      remaining: totalItems - completed,
      completed,
    });
  }
  if (burndown.length === 0 || burndown[burndown.length - 1].date !== predictedClearDate) {
    burndown.push({
      date: predictedClearDate,
      label: predictedClearDate.slice(5),
      remaining: 0,
      completed: totalItems,
    });
  }

  const avgSaHoursPerReq = totalItems > 0 ? totalSaHours / totalItems : defaultSaHours;
  const teamMonthlyHours = saStates.length * 22 * hoursPerDay;
  const throughputReqsPerMonth = Math.round((teamMonthlyHours / Math.max(1, avgSaHoursPerReq)) * 10) / 10;

  const saTimeline = saStates.map((s) => ({
    emp_code: s.sa.emp_code,
    account_id: s.sa.account_id,
    full_name: s.sa.full_name,
    team: s.sa.team,
    existing_hours: Math.round(s.existingHours * 10) / 10,
    existing_req_count: s.existingReqCount,
    draft_hours: Math.round(s.draftHours * 10) / 10,
    total_hours: Math.round(s.freeAtHour * 10) / 10,
    existing_free_date: formatDateISO(addWorkingDays(baseDate, Math.ceil(s.existingHours / hoursPerDay))),
    final_finish_date: formatDateISO(addWorkingDays(baseDate, Math.ceil(s.freeAtHour / hoursPerDay))),
    draft_req_count: s.draftReqCount,
    items: s.items.slice(0, 40),
  }));

  const realBacklogCount = backlogQueue.filter((b) => b.source === 'BACKLOG').length;

  return {
    params: {
      strategy,
      hoursPerDay,
      startDate: formatDateISO(baseDate),
      extraHypotheticalReqs: extraHypothetical,
    },
    summary: {
      onHandCount: onHandQueue.length,
      backlogCount: realBacklogCount,
      hypotheticalCount: extraHypothetical,
      totalSimulatedReqs: totalItems,
      totalOpenTasks,
      totalSaHours: Math.round(totalSaHours * 10) / 10,
      totalAllTaskHours: Math.round(totalAllTaskHours * 10) / 10,
      totalWorkdaysToClear,
      predictedClearDate,
      onTimeCount,
      atRiskCount,
      lateCount,
      activeSaCount: saStates.length,
      throughputReqsPerMonth,
      annualizedCapacityReqs: Math.round(throughputReqsPerMonth * 12),
    },
    assignments,
    saTimeline,
    burndown,
  };
}
